import "server-only";
import { sql } from "./db";
import type { Pengguna } from "./auth";

/** siaran: ruang pengumuman satu arah; hanya akun dengan tulis=true yang bisa mengirim. */
export type Ruang = { kunci: string; nama: string; ket: string; /** tujuan pesan, untuk label "Ke:" */ ke: string; siaran?: boolean; tulis: boolean };

/** Ruang chat yang boleh dibuka akun ini (amil sejalur):
 *  - kelompok: ruang desanya; baca siaran desa & siaran daerah
 *  - admin desa: ruang desanya + ruang daerah; kirim siaran desa, baca siaran daerah
 *  - admin daerah: siaran daerah (kirim) + ruang daerah + semua ruang desa */
export async function ruangUntuk(u: Pengguna): Promise<Ruang[]> {
  const ruangDaerah: Ruang = { kunci: "daerah", nama: "Amil Daerah & Desa", ket: "Admin daerah dan semua admin desa", ke: "Grup Amil Daerah & Desa", tulis: true };
  const ruangDesa = (d: { id: number; nama: string }): Ruang =>
    ({ kunci: `desa-${d.id}`, nama: `Desa ${d.nama}`, ket: "Amil desa, semua amil kelompok di desa ini, dan admin daerah", ke: `Grup Desa ${d.nama}`, tulis: true });
  const siaranDaerah = (tulis: boolean): Ruang =>
    ({ kunci: "siaran-daerah", nama: "Siaran Daerah", ket: "Pengumuman Amil Daerah untuk semua amil desa dan kelompok", ke: "Semua amil desa & kelompok", siaran: true, tulis });
  const siaranDesa = (d: { id: number; nama: string }, tulis: boolean): Ruang =>
    ({ kunci: `siaran-desa-${d.id}`, nama: `Siaran Desa ${d.nama}`, ket: `Pengumuman Amil Desa ${d.nama} untuk semua amil kelompok di desa ini`, ke: `Semua amil kelompok Desa ${d.nama}`, siaran: true, tulis });
  if (u.peran === "admin_daerah") {
    const ds = (await sql`SELECT id, nama FROM desa WHERE aktif ORDER BY urutan, nama`) as { id: number; nama: string }[];
    return [siaranDaerah(true), ruangDaerah, ...ds.map(ruangDesa)];
  }
  if (u.desa_id == null) return [];
  const desa = { id: u.desa_id, nama: u.nama_desa ?? "" };
  if (u.peran === "admin_desa") return [ruangDesa(desa), siaranDesa(desa, true), ruangDaerah, siaranDaerah(false)];
  if (u.peran === "kelompok") return [ruangDesa(desa), siaranDesa(desa, false), siaranDaerah(false)];
  return [];
}

/** Jumlah pesan belum dibaca per ruang (pesan dari akun lain setelah yang terakhir dibaca). */
export async function belumDibaca(u: Pengguna, kunci: string[]): Promise<Record<string, number>> {
  if (!kunci.length) return {};
  const rows = (await sql`
    SELECT ps.ruang, count(*)::int AS n FROM pesan ps
    LEFT JOIN pesan_dibaca b ON b.pengguna_id = ${u.id} AND b.ruang = ps.ruang
    WHERE ps.ruang = ANY(${kunci}) AND NOT ps.dihapus AND ps.pengirim_id <> ${u.id} AND ps.id > COALESCE(b.terakhir, 0)
    GROUP BY ps.ruang`) as { ruang: string; n: number }[];
  return Object.fromEntries(rows.map((r) => [r.ruang, r.n]));
}

export type Pesan = { id: number; isi: string; dibuat: string; pengirim_id: number; nama: string; dihapus: boolean };

export async function ambilPesan(ruang: string, setelah: number, batas = 200): Promise<Pesan[]> {
  const rows = (setelah > 0
    ? await sql`SELECT ps.id::int, ps.isi, ps.dibuat, ps.pengirim_id, ps.dihapus, ${namaPengirim} FROM pesan ps JOIN pengguna p ON p.id = ps.pengirim_id LEFT JOIN desa d ON d.id = p.desa_id
        WHERE ps.ruang = ${ruang} AND ps.id > ${setelah} ORDER BY ps.id LIMIT ${batas}`
    : await sql`SELECT * FROM (SELECT ps.id::int, ps.isi, ps.dibuat, ps.pengirim_id, ps.dihapus, ${namaPengirim} FROM pesan ps JOIN pengguna p ON p.id = ps.pengirim_id LEFT JOIN desa d ON d.id = p.desa_id
        WHERE ps.ruang = ${ruang} ORDER BY ps.id DESC LIMIT ${batas}) x ORDER BY id`) as Pesan[];
  return rows.map((r) => (r.dihapus ? { ...r, isi: "" } : r));
}

/** Nama pengirim: "Amil Kelompok X" / "Amil Desa X" / nama akun admin daerah. */
const namaPengirim = sql.unsafe(`CASE WHEN p.peran = 'admin_desa' AND d.nama IS NOT NULL THEN 'Amil Desa ' || d.nama
  WHEN p.peran = 'kelompok' THEN COALESCE((SELECT 'Amil Kelompok ' || kx.nama FROM kelompok kx WHERE kx.id = p.kelompok_id), p.nama)
  WHEN p.peran = 'admin_daerah' THEN 'Amil Daerah' ELSE p.nama END AS nama`);

export async function tandaiDibaca(u: Pengguna, ruang: string, id: number) {
  if (id <= 0) return;
  await sql`INSERT INTO pesan_dibaca (pengguna_id, ruang, terakhir) VALUES (${u.id}, ${ruang}, ${id})
    ON CONFLICT (pengguna_id, ruang) DO UPDATE SET terakhir = GREATEST(pesan_dibaca.terakhir, EXCLUDED.terakhir)`;
}
