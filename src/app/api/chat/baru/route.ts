import { sql } from "@/lib/db";
import { penggunaSaatIni } from "@/lib/auth";
import { ruangUntuk, kolomPesan, type Pesan } from "@/lib/chat";
import { ringkasPerangkat } from "@/lib/akses";

export const dynamic = "force-dynamic";

/** GET ?setelah=<id>: pesan dari akun lain untuk pengguna ini, untuk notifikasi pop-up.
 *  setelah=0 hanya mengembalikan id terakhir (titik awal), supaya pesan lama tidak ikut muncul. */
export async function GET(req: Request) {
  const u = await penggunaSaatIni();
  if (!u) return new Response("", { status: 401 });
  const ruangs = await ruangUntuk(u);
  const kunci = [...new Set(ruangs.flatMap((r) => r.baca))];
  const q = new URL(req.url).searchParams;
  const setelah = Number(q.get("setelah")) || 0;
  // Admin daerah: juga akun lain yang baru masuk / keluar (dari akses_log)
  const akses = u.peran === "admin_daerah" ? await aksesBaru(u.id, Number(q.get("a")) || 0) : null;
  const h = { "Cache-Control": "no-store" };
  if (!kunci.length) return Response.json({ akhir: 0, pesan: [], akses }, { headers: h });
  if (setelah <= 0) {
    const r = await sql`SELECT COALESCE(max(id), 0)::int AS akhir FROM pesan WHERE ruang = ANY(${kunci})`;
    return Response.json({ akhir: r[0].akhir, pesan: [], akses }, { headers: h });
  }
  const pesan = (await sql`SELECT ${kolomPesan} FROM pesan ps JOIN pengguna p ON p.id = ps.pengirim_id LEFT JOIN desa d ON d.id = p.desa_id
    WHERE ps.ruang = ANY(${kunci}) AND ps.id > ${setelah} AND ps.pengirim_id <> ${u.id} AND NOT ps.dihapus
    ORDER BY ps.id LIMIT 20`) as Pesan[];
  const akhir = pesan.length ? pesan[pesan.length - 1].id : setelah;
  // Tampilan tujuan tautan "Buka": tampilan pertama yang memuat ruang pesan itu
  const tampil = (k: string) => ruangs.find((r) => r.baca.includes(k));
  return Response.json({ akhir, pesan: pesan.map((p) => ({ id: p.id, isi: p.isi, nama: p.nama, ke: p.ke,
    r: tampil(p.ruang)?.kunci, jenis: tampil(p.ruang)?.jenis })), akses }, { headers: h });
}

/** Catatan masuk/keluar akun lain setelah id `a`. a=0 → hanya id terakhir (titik awal). */
async function aksesBaru(saya: number, a: number) {
  if (a <= 0) {
    const r = await sql`SELECT COALESCE(max(id), 0)::int AS akhir FROM akses_log`;
    return { akhir: r[0].akhir as number, daftar: [] };
  }
  const daftar = (await sql`
    SELECT a.id::int, a.jenis, a.waktu, a.kota, a.perangkat,
      CASE WHEN p.peran = 'admin_desa' AND d.nama IS NOT NULL THEN 'Amil Desa ' || d.nama
        WHEN p.peran = 'kelompok' THEN COALESCE((SELECT 'Amil Kelompok ' || kx.nama FROM kelompok kx WHERE kx.id = p.kelompok_id), p.nama)
        WHEN p.peran = 'admin_daerah' THEN 'Amil Daerah' ELSE p.nama END AS nama,
      CASE WHEN p.peran = 'kelompok' THEN 'Desa ' || d.nama END AS desa
    FROM akses_log a JOIN pengguna p ON p.id = a.pengguna_id LEFT JOIN desa d ON d.id = p.desa_id
    WHERE a.id > ${a} AND a.jenis IN ('login', 'logout') AND a.pengguna_id <> ${saya}
    ORDER BY a.id LIMIT 20`) as { id: number; jenis: string; waktu: string; kota: string | null; perangkat: string | null; nama: string; desa: string | null }[];
  const akhir = daftar.length ? daftar[daftar.length - 1].id : a;
  return { akhir, daftar: daftar.map((x) => ({ ...x, perangkat: ringkasPerangkat(x.perangkat) })) };
}
