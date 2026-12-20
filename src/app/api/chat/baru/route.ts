import { sql } from "@/lib/db";
import { penggunaSaatIni } from "@/lib/auth";
import { ruangUntuk, kolomPesan, type Pesan } from "@/lib/chat";

export const dynamic = "force-dynamic";

/** GET ?setelah=<id>: pesan dari akun lain untuk pengguna ini, untuk notifikasi pop-up.
 *  setelah=0 hanya mengembalikan id terakhir (titik awal), supaya pesan lama tidak ikut muncul. */
export async function GET(req: Request) {
  const u = await penggunaSaatIni();
  if (!u) return new Response("", { status: 401 });
  const ruangs = await ruangUntuk(u);
  const kunci = [...new Set(ruangs.flatMap((r) => r.baca))];
  const setelah = Number(new URL(req.url).searchParams.get("setelah")) || 0;
  const h = { "Cache-Control": "no-store" };
  if (!kunci.length) return Response.json({ akhir: 0, pesan: [] }, { headers: h });
  if (setelah <= 0) {
    const r = await sql`SELECT COALESCE(max(id), 0)::int AS akhir FROM pesan WHERE ruang = ANY(${kunci})`;
    return Response.json({ akhir: r[0].akhir, pesan: [] }, { headers: h });
  }
  const pesan = (await sql`SELECT ${kolomPesan} FROM pesan ps JOIN pengguna p ON p.id = ps.pengirim_id LEFT JOIN desa d ON d.id = p.desa_id
    WHERE ps.ruang = ANY(${kunci}) AND ps.id > ${setelah} AND ps.pengirim_id <> ${u.id} AND NOT ps.dihapus
    ORDER BY ps.id LIMIT 20`) as Pesan[];
  const akhir = pesan.length ? pesan[pesan.length - 1].id : setelah;
  // Tampilan tujuan tautan "Buka": tampilan pertama yang memuat ruang pesan itu
  const tampil = (k: string) => ruangs.find((r) => r.baca.includes(k));
  return Response.json({ akhir, pesan: pesan.map((p) => ({ id: p.id, isi: p.isi, nama: p.nama, ke: p.ke,
    r: tampil(p.ruang)?.kunci, jenis: tampil(p.ruang)?.jenis })) }, { headers: h });
}
