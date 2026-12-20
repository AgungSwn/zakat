import "server-only";
import { sql } from "./db";
import type { Pengguna } from "./auth";

/** Satu tampilan di menu Chat Amil.
 *  jenis "pengumuman": satu arah ke amil di bawahnya; "chat": percakapan langsung dua akun sejalur.
 *  baca = kunci ruang pesan yang ditampilkan; tulis = tujuan yang boleh dikirimi dari tampilan ini. */
export type Ruang = {
  kunci: string;
  jenis: "pengumuman" | "chat";
  nama: string;
  ket: string;
  baca: string[];
  tulis: { kunci: string; label: string }[];
};

/** Kunci ruang pesan:
 *  siaran-daerah-desa  pengumuman daerah → semua amil desa
 *  siaran-daerah       pengumuman daerah → semua amil desa & kelompok
 *  siaran-desa-<desa>  pengumuman desa → semua amil kelompok di desa itu
 *  dd-<desa>           chat langsung amil daerah ↔ amil desa
 *  dk-<kelompok>       chat langsung amil desa ↔ amil kelompok
 *  Tidak ada chat langsung daerah ↔ kelompok. */
export async function ruangUntuk(u: Pengguna): Promise<Ruang[]> {
  const DARI_DAERAH = ["siaran-daerah-desa", "siaran-daerah"];
  if (u.peran === "admin_daerah") {
    const ds = (await sql`SELECT id, nama FROM desa WHERE aktif ORDER BY urutan, nama`) as { id: number; nama: string }[];
    return [
      { kunci: "p-daerah", jenis: "pengumuman", nama: "Pengumuman", ket: "Pengumuman Amil Daerah", baca: DARI_DAERAH,
        tulis: [{ kunci: "siaran-daerah-desa", label: "Desa saja" }, { kunci: "siaran-daerah", label: "Desa dan Kelompok" }] },
      ...ds.map((d): Ruang => ({ kunci: `dd-${d.id}`, jenis: "chat", nama: `Desa ${d.nama}`, ket: `Chat langsung dengan Amil Desa ${d.nama}`,
        baca: [`dd-${d.id}`], tulis: [{ kunci: `dd-${d.id}`, label: `Amil Desa ${d.nama}` }] })),
    ];
  }
  if (u.desa_id == null) return [];
  const desa = u.nama_desa ?? "";
  if (u.peran === "admin_desa") {
    const ks = (await sql`SELECT id, nama FROM kelompok WHERE desa_id = ${u.desa_id} AND aktif ORDER BY urutan, nama`) as { id: number; nama: string }[];
    const sd = `siaran-desa-${u.desa_id}`;
    return [
      { kunci: "p-dari-daerah", jenis: "pengumuman", nama: "Pengumuman dari Daerah", ket: "Pengumuman dari Amil Daerah", baca: DARI_DAERAH, tulis: [] },
      { kunci: sd, jenis: "pengumuman", nama: "Pengumuman ke Kelompok", ket: `Pengumuman Amil Desa ${desa} untuk semua amil kelompok`,
        baca: [sd], tulis: [{ kunci: sd, label: `Semua kelompok Desa ${desa}` }] },
      { kunci: `dd-${u.desa_id}`, jenis: "chat", nama: "Amil Daerah", ket: "Chat langsung dengan Amil Daerah",
        baca: [`dd-${u.desa_id}`], tulis: [{ kunci: `dd-${u.desa_id}`, label: "Amil Daerah" }] },
      ...ks.map((k): Ruang => ({ kunci: `dk-${k.id}`, jenis: "chat", nama: `Kelompok ${k.nama}`, ket: `Chat langsung dengan Amil Kelompok ${k.nama}`,
        baca: [`dk-${k.id}`], tulis: [{ kunci: `dk-${k.id}`, label: `Amil Kelompok ${k.nama}` }] })),
    ];
  }
  if (u.peran === "kelompok" && u.kelompok_id != null) {
    return [
      { kunci: "p-kelompok", jenis: "pengumuman", nama: "Pengumuman", ket: `Pengumuman dari Amil Desa ${desa} dan Amil Daerah`,
        baca: [`siaran-desa-${u.desa_id}`, "siaran-daerah"], tulis: [] },
      { kunci: `dk-${u.kelompok_id}`, jenis: "chat", nama: `Amil Desa ${desa}`, ket: `Chat langsung dengan Amil Desa ${desa}`,
        baca: [`dk-${u.kelompok_id}`], tulis: [{ kunci: `dk-${u.kelompok_id}`, label: `Amil Desa ${desa}` }] },
    ];
  }
  return [];
}

/** Jumlah pesan belum dibaca per tampilan (pesan dari akun lain setelah yang terakhir dibaca). */
export async function belumDibaca(u: Pengguna, ruangs: Ruang[]): Promise<Record<string, number>> {
  const kunci = [...new Set(ruangs.flatMap((r) => r.baca))];
  if (!kunci.length) return {};
  const rows = (await sql`
    SELECT ps.ruang, count(*)::int AS n FROM pesan ps
    LEFT JOIN pesan_dibaca b ON b.pengguna_id = ${u.id} AND b.ruang = ps.ruang
    WHERE ps.ruang = ANY(${kunci}) AND NOT ps.dihapus AND ps.pengirim_id <> ${u.id} AND ps.id > COALESCE(b.terakhir, 0)
    GROUP BY ps.ruang`) as { ruang: string; n: number }[];
  const per = Object.fromEntries(rows.map((r) => [r.ruang, r.n]));
  return Object.fromEntries(ruangs.map((r) => [r.kunci, r.baca.reduce((a, k) => a + (per[k] ?? 0), 0)]));
}

export type Pesan = { id: number; ruang: string; isi: string; dibuat: string; pengirim_id: number; nama: string; ke: string; dihapus: boolean };

/** Nama pengirim ("Amil Kelompok X" / "Amil Desa X" / "Amil Daerah") dan tujuan pesan (label "Ke:"). Butuh alias ps, p, d. */
export const kolomPesan = sql.unsafe(`ps.id::int, ps.ruang, ps.isi, ps.dibuat, ps.pengirim_id, ps.dihapus,
  CASE WHEN p.peran = 'admin_desa' AND d.nama IS NOT NULL THEN 'Amil Desa ' || d.nama
    WHEN p.peran = 'kelompok' THEN COALESCE((SELECT 'Amil Kelompok ' || kx.nama FROM kelompok kx WHERE kx.id = p.kelompok_id), p.nama)
    WHEN p.peran = 'admin_daerah' THEN 'Amil Daerah' ELSE p.nama END AS nama,
  CASE WHEN ps.ruang = 'siaran-daerah' THEN 'Semua amil desa & kelompok'
    WHEN ps.ruang = 'siaran-daerah-desa' THEN 'Semua amil desa'
    WHEN ps.ruang LIKE 'siaran-desa-%' THEN 'Semua amil kelompok Desa ' || COALESCE((SELECT dx.nama FROM desa dx WHERE dx.id::text = split_part(ps.ruang, '-', 3)), '')
    WHEN ps.ruang LIKE 'dd-%' THEN CASE WHEN p.peran = 'admin_daerah'
      THEN 'Amil Desa ' || COALESCE((SELECT dx.nama FROM desa dx WHERE dx.id::text = split_part(ps.ruang, '-', 2)), '') ELSE 'Amil Daerah' END
    WHEN ps.ruang LIKE 'dk-%' THEN CASE WHEN p.peran = 'kelompok'
      THEN 'Amil Desa ' || COALESCE((SELECT dx.nama FROM kelompok kx JOIN desa dx ON dx.id = kx.desa_id WHERE kx.id::text = split_part(ps.ruang, '-', 2)), '')
      ELSE 'Amil Kelompok ' || COALESCE((SELECT kx.nama FROM kelompok kx WHERE kx.id::text = split_part(ps.ruang, '-', 2)), '') END
    ELSE ps.ruang END AS ke`);

export async function ambilPesan(baca: string[], setelah: number, batas = 200): Promise<Pesan[]> {
  const rows = (setelah > 0
    ? await sql`SELECT ${kolomPesan} FROM pesan ps JOIN pengguna p ON p.id = ps.pengirim_id LEFT JOIN desa d ON d.id = p.desa_id
        WHERE ps.ruang = ANY(${baca}) AND ps.id > ${setelah} ORDER BY ps.id LIMIT ${batas}`
    : await sql`SELECT * FROM (SELECT ${kolomPesan} FROM pesan ps JOIN pengguna p ON p.id = ps.pengirim_id LEFT JOIN desa d ON d.id = p.desa_id
        WHERE ps.ruang = ANY(${baca}) ORDER BY ps.id DESC LIMIT ${batas}) x ORDER BY id`) as Pesan[];
  return rows.map((r) => (r.dihapus ? { ...r, isi: "" } : r));
}

export async function tandaiDibaca(u: Pengguna, ruang: string[], id: number) {
  if (id <= 0 || !ruang.length) return;
  await sql`INSERT INTO pesan_dibaca (pengguna_id, ruang, terakhir) SELECT ${u.id}, k, ${id} FROM unnest(${ruang}::text[]) AS k
    ON CONFLICT (pengguna_id, ruang) DO UPDATE SET terakhir = GREATEST(pesan_dibaca.terakhir, EXCLUDED.terakhir)`;
}
