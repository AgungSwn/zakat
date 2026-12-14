import "server-only";
import { sql } from "./db";
import { hitungFitrah, hitungMaal, persenDariPeriode, type MuzakiRingkas, type PengaturanKelompok, type MaalRow } from "./hitung";

export type Periode = Record<string, any> & { id: number; tahun: number; dikunci: boolean };
export type Kelompok = { id: number; kode: string; nama: string };
export type LapKel = PengaturanKelompok & Record<string, any> & { id: number; kelompok_id: number; status: string; uang_per_so: number };

export async function periodeAktif(tahun?: number): Promise<Periode> {
  const rows = tahun
    ? await sql`SELECT * FROM periode WHERE tahun = ${tahun}`
    : await sql`SELECT * FROM periode ORDER BY tahun DESC LIMIT 1`;
  return rows[0] as Periode;
}

export async function daftarKelompok(lingkup: number | null): Promise<Kelompok[]> {
  return (lingkup == null
    ? await sql`SELECT id, kode, nama FROM kelompok WHERE aktif ORDER BY urutan, nama`
    : await sql`SELECT id, kode, nama FROM kelompok WHERE id = ${lingkup}`) as Kelompok[];
}

export async function laporanKelompok(periodeId: number, kelompokId: number): Promise<LapKel> {
  await sql`INSERT INTO laporan_kelompok (periode_id, kelompok_id) VALUES (${periodeId}, ${kelompokId}) ON CONFLICT DO NOTHING`;
  const r = await sql`SELECT * FROM laporan_kelompok WHERE periode_id = ${periodeId} AND kelompok_id = ${kelompokId}`;
  return r[0] as LapKel;
}

export async function ringkasanKelompok(p: Periode, k: Kelompok) {
  const lk = await laporanKelompok(p.id, k.id);
  const muz = (await sql`SELECT kategori, bentuk, jumlah_so, nominal_uang FROM muzaki WHERE periode_id = ${p.id} AND kelompok_id = ${k.id}`) as MuzakiRingkas[];
  const maal = (await sql`SELECT id, nama_muzaki, jenis, jumlah, kelompok_id FROM zakat_maal WHERE periode_id = ${p.id} AND kelompok_id = ${k.id} ORDER BY id`) as MaalRow[];
  const pct = persenDariPeriode(p);
  return { k, lk, fitrah: hitungFitrah(muz, pct, lk), maal: hitungMaal(maal, pct), pct };
}

export async function pilihKelompok(lingkup: number | null, param?: string) {
  const ks = await daftarKelompok(lingkup);
  const dipilih = ks.find((k) => String(k.id) === param) ?? ks[0];
  return { ks, dipilih };
}

/** Boleh mengubah data kelompok? */
export function bolehUbah(u: { peran: string; kelompok_id: number | null }, p: Periode, lk: { status: string; kelompok_id: number }) {
  if (p.dikunci) return false;
  if (u.peran === "admin_desa") return lk.status !== "diterima";
  if (u.peran === "kelompok") return u.kelompok_id === lk.kelompok_id && lk.status === "draft";
  return false;
}

export async function ringkasanDesa(p: Periode) {
  const { hitungMaal, persenDesa } = await import("./hitung");
  const ks = await daftarKelompok(null);
  const kel = await Promise.all(ks.map((k) => ringkasanKelompok(p, k)));
  const maalDesaRows = (await sql`SELECT id, nama_muzaki, jenis, jumlah, kelompok_id FROM zakat_maal WHERE periode_id=${p.id} AND kelompok_id IS NULL ORDER BY id`) as MaalRow[];
  const maalDesa = hitungMaal(maalDesaRows, persenDesa(p));
  const s = (f: (x: (typeof kel)[number]) => number) => kel.reduce((a, x) => a + f(x), 0);
  const fitrah = {
    total: s((x) => x.fitrah.total), jm: s((x) => x.fitrah.jamaah), sp: s((x) => x.fitrah.simpatisan),
    sbSo: s((x) => x.fitrah.konversi.sb), sbRp: s((x) => x.fitrah.rp.sb),
    mustahiqSo: s((x) => x.fitrah.konversi.mustahiq), amilKelSo: s((x) => x.fitrah.konversi.amilKel),
    amilDesaSo: s((x) => x.fitrah.konversi.amilDesa), amilDesaRp: s((x) => x.fitrah.rp.amilDesa),
    amilDaerahSo: s((x) => x.fitrah.konversi.amilDaerah), amilDaerahRp: s((x) => x.fitrah.rp.amilDaerah),
  };
  const maal = {
    total: s((x) => x.maal.total) + maalDesa.total,
    sb: s((x) => x.maal.sum.sb) + maalDesa.sum.sb,
    mustahiq: s((x) => x.maal.sum.mustahiq) + maalDesa.sum.mustahiq,
    amilKel: s((x) => x.maal.sum.amilKel),
    amilDesa: s((x) => x.maal.sum.amilDesa) + maalDesa.sum.amilDesa,
    amilDaerah: s((x) => x.maal.sum.amilDaerah) + maalDesa.sum.amilDaerah,
  };
  const amilDesaPool = fitrah.amilDesaRp + maal.amilDesa;
  return { kel, maalDesa, fitrah, maal, amilDesaPool };
}
