import { sql } from "@/lib/db";
import { penggunaSaatIni } from "@/lib/auth";
import { ruangUntuk } from "@/lib/chat";

export const dynamic = "force-dynamic";

/** GET ?setelah=<id>: pesan dari akun lain di ruang milik pengguna ini, untuk notifikasi pop-up.
 *  setelah=0 hanya mengembalikan id terakhir (titik awal), supaya pesan lama tidak ikut muncul. */
export async function GET(req: Request) {
  const u = await penggunaSaatIni();
  if (!u) return new Response("", { status: 401 });
  const ruangs = await ruangUntuk(u);
  const kunci = ruangs.map((r) => r.kunci);
  const setelah = Number(new URL(req.url).searchParams.get("setelah")) || 0;
  const h = { "Cache-Control": "no-store" };
  if (!kunci.length) return Response.json({ akhir: 0, pesan: [] }, { headers: h });
  if (setelah <= 0) {
    const r = await sql`SELECT COALESCE(max(id), 0)::int AS akhir FROM pesan WHERE ruang = ANY(${kunci})`;
    return Response.json({ akhir: r[0].akhir, pesan: [] }, { headers: h });
  }
  const pesan = (await sql`
    SELECT ps.id::int, ps.ruang, ps.isi, ps.dibuat,
      CASE WHEN p.peran = 'admin_desa' AND d.nama IS NOT NULL THEN 'Amil Desa ' || d.nama
        WHEN p.peran = 'kelompok' THEN COALESCE((SELECT 'Amil Kelompok ' || kx.nama FROM kelompok kx WHERE kx.id = p.kelompok_id), p.nama)
        WHEN p.peran = 'admin_daerah' THEN 'Amil Daerah' ELSE p.nama END AS nama
    FROM pesan ps JOIN pengguna p ON p.id = ps.pengirim_id LEFT JOIN desa d ON d.id = p.desa_id
    WHERE ps.ruang = ANY(${kunci}) AND ps.id > ${setelah} AND ps.pengirim_id <> ${u.id} AND NOT ps.dihapus
    ORDER BY ps.id LIMIT 20`) as { id: number; ruang: string; isi: string; dibuat: string; nama: string }[];
  const namaRuang = Object.fromEntries(ruangs.map((r) => [r.kunci, r.nama]));
  const akhir = pesan.length ? pesan[pesan.length - 1].id : setelah;
  return Response.json({ akhir, pesan: pesan.map((p) => ({ ...p, namaRuang: namaRuang[p.ruang] })) }, { headers: h });
}
