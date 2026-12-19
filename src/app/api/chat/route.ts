import { sql } from "@/lib/db";
import { penggunaSaatIni } from "@/lib/auth";
import { ruangUntuk, ambilPesan, tandaiDibaca, belumDibaca } from "@/lib/chat";

export const dynamic = "force-dynamic";
const tanpaCache = { "Cache-Control": "no-store" };

/** GET ?r=<ruang>&setelah=<id>: pesan baru di ruang itu + jumlah belum dibaca di ruang lain. */
export async function GET(req: Request) {
  const u = await penggunaSaatIni();
  if (!u) return new Response("", { status: 401 });
  const q = new URL(req.url).searchParams;
  const ruang = q.get("r") ?? "";
  const semua = await ruangUntuk(u);
  if (!semua.some((x) => x.kunci === ruang)) return new Response("", { status: 403 });
  const pesan = await ambilPesan(ruang, Number(q.get("setelah")) || 0);
  if (pesan.length) await tandaiDibaca(u, ruang, pesan[pesan.length - 1].id);
  const belum = await belumDibaca(u, semua.map((x) => x.kunci).filter((k) => k !== ruang));
  return Response.json({ pesan, belum }, { headers: tanpaCache });
}

/** POST {r, isi}: kirim pesan. POST {r, hapus: id}: hapus pesan sendiri. */
export async function POST(req: Request) {
  const u = await penggunaSaatIni();
  if (!u) return new Response("", { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { r?: string; isi?: string; hapus?: number };
  const ruang = String(b.r ?? "");
  const rg = (await ruangUntuk(u)).find((x) => x.kunci === ruang);
  if (!rg?.tulis) return new Response("", { status: 403 });
  if (b.hapus) {
    await sql`UPDATE pesan SET dihapus = true WHERE id = ${Number(b.hapus)} AND pengirim_id = ${u.id} AND ruang = ${ruang}`;
    return Response.json({ ok: true });
  }
  const isi = String(b.isi ?? "").trim().slice(0, 2000);
  if (!isi) return new Response("", { status: 400 });
  const r = await sql`INSERT INTO pesan (ruang, pengirim_id, isi) VALUES (${ruang}, ${u.id}, ${isi}) RETURNING id::int`;
  await tandaiDibaca(u, ruang, r[0].id);
  return Response.json({ id: r[0].id });
}
