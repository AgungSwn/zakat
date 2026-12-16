import "server-only";
import { sql } from "./db";
import { hurufJudul } from "./hitung";

/** "1.250.000" -> 1250000, kosong -> null */
const rp = (v: FormDataEntryValue | null) => { const d = String(v ?? "").replace(/\D/g, ""); return d ? Number(d) : null; };
/** "2,5" / "2.5" -> 2.5, kosong -> null */
const des = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim().replace(",", "."); if (!s) return null; const n = Number(s); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };

type Lingkup = { periodeId: number; tingkat: "kelompok" | "daerah"; kelompokId: number | null };

/** Tambah / ubah satu baris amil_bagian dalam lingkup itu. */
export async function simpanAmilBagian(l: Lingkup, f: FormData) {
  const id = f.get("id") ? Number(f.get("id")) : null;
  const nama = hurufJudul(String(f.get("nama") ?? ""));
  if (!nama) return null;
  const porsi = des(f.get("porsi")) || 1;
  const so = l.tingkat === "kelompok" ? des(f.get("so")) : null;
  const uang = rp(f.get("rp"));
  const lunas = f.get("lunas") === "on";
  if (id) await sql`UPDATE amil_bagian SET nama=${nama}, porsi=${porsi}, diserahkan_so=${so}, diserahkan_rp=${uang}, lunas=${lunas}
    WHERE id=${id} AND periode_id=${l.periodeId} AND tingkat=${l.tingkat} AND kelompok_id IS NOT DISTINCT FROM ${l.kelompokId}`;
  else await sql`INSERT INTO amil_bagian (periode_id, tingkat, kelompok_id, nama, porsi) VALUES (${l.periodeId}, ${l.tingkat}, ${l.kelompokId}, ${nama}, ${porsi})`;
  return { id, nama, porsi, so, uang, lunas };
}

export async function hapusAmilBagian(l: Lingkup, id: number) {
  await sql`DELETE FROM amil_bagian WHERE id=${id} AND periode_id=${l.periodeId} AND tingkat=${l.tingkat} AND kelompok_id IS NOT DISTINCT FROM ${l.kelompokId}`;
}

/** Tambahkan amil aktif dari Pengaturan → Amil yang belum ada di daftar (nama sama tidak didobel). */
export async function isiDariPengaturan(l: Lingkup) {
  if (l.tingkat === "daerah")
    await sql`INSERT INTO amil_bagian (periode_id, tingkat, kelompok_id, nama)
      SELECT ${l.periodeId}, 'daerah', NULL, a.nama FROM amil a WHERE a.aktif AND a.tingkat='daerah'
        AND NOT EXISTS (SELECT 1 FROM amil_bagian b WHERE b.periode_id=${l.periodeId} AND b.tingkat='daerah' AND lower(b.nama)=lower(a.nama)) ORDER BY a.id`;
  else
    await sql`INSERT INTO amil_bagian (periode_id, tingkat, kelompok_id, nama)
      SELECT ${l.periodeId}, 'kelompok', ${l.kelompokId}, a.nama FROM amil a WHERE a.aktif AND a.tingkat='kelompok' AND a.kelompok_id=${l.kelompokId}
        AND NOT EXISTS (SELECT 1 FROM amil_bagian b WHERE b.periode_id=${l.periodeId} AND b.tingkat='kelompok' AND b.kelompok_id=${l.kelompokId} AND lower(b.nama)=lower(a.nama)) ORDER BY a.id`;
}

/** Nama amil aktif di Pengaturan yang belum masuk daftar bagian amil. */
export async function belumMasukDaftar(l: Lingkup): Promise<string[]> {
  const r = l.tingkat === "daerah"
    ? await sql`SELECT a.nama FROM amil a WHERE a.aktif AND a.tingkat='daerah'
        AND NOT EXISTS (SELECT 1 FROM amil_bagian b WHERE b.periode_id=${l.periodeId} AND b.tingkat='daerah' AND lower(b.nama)=lower(a.nama)) ORDER BY a.id`
    : await sql`SELECT a.nama FROM amil a WHERE a.aktif AND a.tingkat='kelompok' AND a.kelompok_id=${l.kelompokId}
        AND NOT EXISTS (SELECT 1 FROM amil_bagian b WHERE b.periode_id=${l.periodeId} AND b.tingkat='kelompok' AND b.kelompok_id=${l.kelompokId} AND lower(b.nama)=lower(a.nama)) ORDER BY a.id`;
  return r.map((x) => String(x.nama));
}

/** Tandai semua yang belum lunas: diserahkan = hak (dikirim dari halaman), lunas. */
export async function catatSesuaiHak(l: Lingkup, f: FormData) {
  const ids = f.getAll("id").map(Number).filter((n) => n > 0);
  for (const id of ids) {
    const so = l.tingkat === "kelompok" ? des(f.get(`so_${id}`)) : null;
    const uang = rp(f.get(`rp_${id}`));
    await sql`UPDATE amil_bagian SET diserahkan_so=${so}, diserahkan_rp=${uang}, lunas=true
      WHERE id=${id} AND NOT lunas AND periode_id=${l.periodeId} AND tingkat=${l.tingkat} AND kelompok_id IS NOT DISTINCT FROM ${l.kelompokId}`;
  }
  return ids.length;
}
