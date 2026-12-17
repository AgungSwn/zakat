import "server-only";
import { sql } from "./db";
import type { Lingkup } from "./auth";
import { hitungFitrah, hitungMaal, persenDariPeriode, type MuzakiRingkas, type PengaturanKelompok, type MaalRow } from "./hitung";

export type Periode = Record<string, any> & { id: number; tahun: number; dikunci: boolean };
export type Kelompok = { id: number; kode: string; nama: string; desa_id: number; nama_desa: string };
export type Desa = { id: number; kode: string; nama: string; nama_ki_desa: string | null };

export async function daftarDesa(): Promise<Desa[]> {
  return (await sql`SELECT id, kode, nama, nama_ki_desa FROM desa WHERE aktif ORDER BY urutan, nama`) as Desa[];
}
export async function ambilDesa(id: number): Promise<Desa | undefined> {
  return ((await sql`SELECT id, kode, nama, nama_ki_desa FROM desa WHERE id = ${id}`) as Desa[])[0];
}
export type LapKel = PengaturanKelompok & Record<string, any> & { id: number; kelompok_id: number; status: string; uang_per_so: number | null };

export const COOKIE_TAHUN = "tahun_lihat";

/** Periode tahun terbaru (tahun berjalan), tanpa melihat pilihan tahun pengguna. */
export async function periodeTerbaru(): Promise<Periode> {
  return (await sql`SELECT * FROM periode ORDER BY tahun DESC LIMIT 1`)[0] as Periode;
}

export async function daftarTahun(): Promise<number[]> {
  return ((await sql`SELECT tahun FROM periode ORDER BY tahun DESC`) as { tahun: number }[]).map((r) => Number(r.tahun));
}

/**
 * Periode yang sedang dilihat: tahun pilihan pengguna (cookie) bila ada, selain itu tahun terbaru.
 * Tahun lampau selalu hanya-baca (dikunci), apa pun isi kolom dikunci-nya.
 */
export async function periodeAktif(tahun?: number): Promise<Periode> {
  const terbaru = await periodeTerbaru();
  if (tahun == null) {
    const { cookies } = await import("next/headers");
    const c = Number((await cookies()).get(COOKIE_TAHUN)?.value);
    if (Number.isInteger(c) && c > 0) tahun = c;
  }
  if (tahun == null || tahun === Number(terbaru.tahun)) return { ...terbaru, lampau: false };
  const p = (await sql`SELECT * FROM periode WHERE tahun = ${tahun}`)[0] as Periode | undefined;
  return p ? { ...p, dikunci: true, lampau: true } : { ...terbaru, lampau: false };
}

export async function daftarKelompok(l: Lingkup): Promise<Kelompok[]> {
  return (l.kelompok != null
    ? await sql`SELECT k.id, k.kode, k.nama, k.desa_id, d.nama AS nama_desa FROM kelompok k JOIN desa d ON d.id = k.desa_id WHERE k.id = ${l.kelompok}`
    : l.desa != null
      ? await sql`SELECT k.id, k.kode, k.nama, k.desa_id, d.nama AS nama_desa FROM kelompok k JOIN desa d ON d.id = k.desa_id WHERE k.aktif AND k.desa_id = ${l.desa} ORDER BY k.urutan, k.nama`
      : await sql`SELECT k.id, k.kode, k.nama, k.desa_id, d.nama AS nama_desa FROM kelompok k JOIN desa d ON d.id = k.desa_id WHERE k.aktif ORDER BY d.urutan, k.urutan, k.nama`) as Kelompok[];
}

export async function laporanKelompok(periodeId: number, kelompokId: number): Promise<LapKel> {
  await sql`INSERT INTO laporan_kelompok (periode_id, kelompok_id) VALUES (${periodeId}, ${kelompokId}) ON CONFLICT DO NOTHING`;
  const r = await sql`SELECT * FROM laporan_kelompok WHERE periode_id = ${periodeId} AND kelompok_id = ${kelompokId}`;
  return r[0] as LapKel;
}

export async function ringkasanKelompok<K extends { id: number; nama: string }>(p: Periode, k: K) {
  const lk = await laporanKelompok(p.id, k.id);
  // hanya muzaki yang sudah titip / ikror yang dihitung; status "daftar" baru terdaftar
  const muz = (await sql`SELECT kategori, bentuk, jumlah_so, nominal_uang FROM muzaki WHERE periode_id = ${p.id} AND kelompok_id = ${k.id} AND status_bayar <> 'daftar' ORDER BY no_urut, id`) as MuzakiRingkas[];
  const maal = (await sql`SELECT id, nama_muzaki, jenis, jumlah, kelompok_id FROM zakat_maal WHERE periode_id = ${p.id} AND kelompok_id = ${k.id} ORDER BY id`) as MaalRow[];
  const pct = persenDariPeriode(p);
  return { k, lk, fitrah: hitungFitrah(muz, pct, lk), maal: hitungMaal(maal, pct), pct };
}

/** Pilih kelompok. Untuk tingkat daerah: pilih desa dulu (param d), lalu kelompok di desa itu. */
export async function pilihKelompok(lingkup: Lingkup, param?: string, paramDesa?: string) {
  if (lingkup.desa == null && lingkup.kelompok == null) {
    const desas = await daftarDesa();
    const semua = await daftarKelompok(lingkup);
    const dariK = semua.find((k) => String(k.id) === param)?.desa_id;
    const desaDipilih = desas.find((d) => d.id === dariK) ?? desas.find((d) => String(d.id) === paramDesa)
      ?? desas.find((d) => semua.some((k) => k.desa_id === d.id)) ?? desas[0];
    const ks = semua.filter((k) => k.desa_id === desaDipilih?.id);
    const dipilih = ks.find((k) => String(k.id) === param) ?? ks[0];
    return { ks, dipilih, desas, desaDipilih };
  }
  const ks = await daftarKelompok(lingkup);
  const dipilih = ks.find((k) => String(k.id) === param) ?? ks[0];
  return { ks, dipilih, desas: undefined as Desa[] | undefined, desaDipilih: undefined as Desa | undefined };
}

/** Boleh mengubah data kelompok? */
export function bolehUbah(u: { peran: string; kelompok_id: number | null }, p: Periode, lk: { status: string; kelompok_id: number }) {
  if (p.dikunci) return false;
  if (u.peran === "admin_daerah") return true;
  if (u.peran === "admin_desa") return lk.status !== "diterima";
  if (u.peran === "kelompok") return u.kelompok_id === lk.kelompok_id && lk.status === "draft";
  return false;
}

export async function ringkasanDesa(p: Periode, desaId: number) {
  const { hitungMaal, persenDesa } = await import("./hitung");
  const ks = await daftarKelompok({ desa: desaId, kelompok: null });
  const kel = await Promise.all(ks.map((k) => ringkasanKelompok(p, k)));
  const maalDesaRows = (await sql`SELECT id, nama_muzaki, jenis, jumlah, kelompok_id FROM zakat_maal WHERE periode_id=${p.id} AND kelompok_id IS NULL AND desa_id=${desaId} ORDER BY id`) as MaalRow[];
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

/** Rekap tingkat daerah: satu baris per desa (urut sesuai tabel desa). */
export async function ringkasanDaerah(p: Periode) {
  const desas = await daftarDesa();
  const baris = await Promise.all(desas.map(async (d) => {
    const D = await ringkasanDesa(p, d.id);
    const muzaki = D.kel.reduce((a, x) => a + x.fitrah.jumlahMuzaki, 0);
    const beras = D.kel.reduce((a, x) => a + x.fitrah.beras, 0);
    const uangSo = D.kel.reduce((a, x) => a + x.fitrah.uangSo, 0);
    const sb = D.fitrah.sbRp + D.maal.sb;
    const mustahiq = D.maal.mustahiq;
    const amilDaerah = D.fitrah.amilDaerahRp + D.maal.amilDaerah;
    return {
      desa: d, jmlKelompok: D.kel.length, diterima: D.kel.filter((x) => x.lk.status === "diterima").length,
      kosong: D.kel.length === 0 || (muzaki === 0 && D.maal.total === 0),
      muzaki, so: D.fitrah.total, beras, uangSo, maal: D.maal.total,
      sbSo: D.fitrah.sbSo, amilDaerahSo: D.fitrah.amilDaerahSo,
      sbFitrah: D.fitrah.sbRp, sbMaal: D.maal.sb, sb, mustahiq, amilDaerah, amilDaerahFitrah: D.fitrah.amilDaerahRp, amilDaerahMaal: D.maal.amilDaerah, setor: sb + mustahiq + amilDaerah, amilDesa: D.amilDesaPool,
    };
  }));
  type B = (typeof baris)[number];
  const t = (f: (b: B) => number) => baris.reduce((a, b) => a + f(b), 0);
  const total = {
    muzaki: t((b) => b.muzaki), so: t((b) => b.so), beras: t((b) => b.beras), uangSo: t((b) => b.uangSo), maal: t((b) => b.maal),
    sbSo: t((b) => b.sbSo), amilDaerahSo: t((b) => b.amilDaerahSo), sbFitrah: t((b) => b.sbFitrah), sbMaal: t((b) => b.sbMaal),
    sb: t((b) => b.sb), mustahiq: t((b) => b.mustahiq), amilDaerah: t((b) => b.amilDaerah),
    amilDaerahFitrah: t((b) => b.amilDaerahFitrah), amilDaerahMaal: t((b) => b.amilDaerahMaal), setor: t((b) => b.setor), amilDesa: t((b) => b.amilDesa),
    melapor: baris.filter((b) => !b.kosong).length,
  };
  return { baris, total };
}

/** Bagian fitrah mustahiq satu kelompok: sudah pas dengan haknya? */
export async function cekMustahiqFitrah(p: Periode, kelompokId: number, hakSo: number) {
  const r = (await sql`SELECT COALESCE(SUM(bagian_fitrah_so), 0) AS so, COUNT(*) AS n FROM mustahiq WHERE periode_id = ${p.id} AND kelompok_id = ${kelompokId}`)[0];
  const so = Number(r.so);
  return { so, hak: hakSo, n: Number(r.n), pas: Math.abs(so - hakSo) < 0.001 };
}

export type Setoran = { id: number; desa_id: number; status: "disetor" | "diterima"; jumlah: number; rincian: Record<string, number> | null; disetor_pada: string; diterima_pada: string | null; catatan: string | null; nama_penyerah: string | null; nama_penerima: string | null };

/** Setoran desa ke daerah tahun ini (undefined = belum disetor). */
export async function setoranDesa(p: Periode, desaId: number): Promise<Setoran | undefined> {
  return ((await sql`SELECT * FROM setoran_desa WHERE periode_id = ${p.id} AND desa_id = ${desaId}`) as Setoran[])[0];
}
export async function semuaSetoran(p: Periode): Promise<Setoran[]> {
  return (await sql`SELECT * FROM setoran_desa WHERE periode_id = ${p.id}`) as Setoran[];
}

/** Nama amil aktif (dari Pengaturan → Amil) untuk pilihan PIC serah terima. */
export async function daftarAmil(tingkat: "daerah" | "desa" | "kelompok", id?: number): Promise<string[]> {
  const r = tingkat === "daerah"
    ? await sql`SELECT nama FROM amil WHERE aktif AND tingkat='daerah' ORDER BY id`
    : tingkat === "desa"
      ? await sql`SELECT nama FROM amil WHERE aktif AND tingkat='desa' AND desa_id=${id ?? 0} ORDER BY id`
      : await sql`SELECT nama FROM amil WHERE aktif AND tingkat='kelompok' AND kelompok_id=${id ?? 0} ORDER BY id`;
  return r.map((x) => String(x.nama));
}

/** Dapukan (Pengaturan → Amil) dari amil dengan nama itu, kalau ada. */
export async function dapukanAmil(tingkat: "daerah" | "desa" | "kelompok", id: number | null, nama: string | null | undefined): Promise<string | null> {
  if (!nama) return null;
  const r = tingkat === "daerah"
    ? await sql`SELECT keterangan FROM amil WHERE tingkat='daerah' AND lower(nama)=lower(${nama}) ORDER BY aktif DESC, id LIMIT 1`
    : tingkat === "desa"
      ? await sql`SELECT keterangan FROM amil WHERE tingkat='desa' AND desa_id=${id ?? 0} AND lower(nama)=lower(${nama}) ORDER BY aktif DESC, id LIMIT 1`
      : await sql`SELECT keterangan FROM amil WHERE tingkat='kelompok' AND kelompok_id=${id ?? 0} AND lower(nama)=lower(${nama}) ORDER BY aktif DESC, id LIMIT 1`;
  return (r[0]?.keterangan as string | null) ?? null;
}

export type AmilBagian = { id: number; nama: string; porsi: number | string; diserahkan_so: number | string | null; diserahkan_rp: number | string | null; lunas: boolean };

/** Daftar amil penerima bagian (Bagian Amil) tingkat kelompok (beri kelompokId) atau daerah. */
export async function amilBagian(p: Periode, tingkat: "kelompok" | "daerah", kelompokId?: number): Promise<AmilBagian[]> {
  return (tingkat === "daerah"
    ? await sql`SELECT * FROM amil_bagian WHERE periode_id=${p.id} AND tingkat='daerah' ORDER BY id`
    : await sql`SELECT * FROM amil_bagian WHERE periode_id=${p.id} AND tingkat='kelompok' AND kelompok_id=${kelompokId ?? 0} ORDER BY id`) as AmilBagian[];
}
