import { sql } from "@/lib/db";
import { penggunaSaatIni } from "@/lib/auth";
import { ruangUntuk, ambilPesan, tandaiDibaca } from "@/lib/chat";

export const dynamic = "force-dynamic";
const tanpaCache = { "Cache-Control": "no-store" };

/** GET ?r=<tampilan>&setelah=<id>: pesan baru di tampilan itu. */
export async function GET(req: Request) {
  const u = await penggunaSaatIni();
  if (!u) return new Response("", { status: 401 });
  const q = new URL(req.url).searchParams;
  const rg = (await ruangUntuk(u)).find((x) => x.kunci === q.get("r"));
  if (!rg) return new Response("", { status: 403 });
  const pesan = await ambilPesan(rg.baca, Number(q.get("setelah")) || 0);
  if (pesan.length) await tandaiDibaca(u, rg.baca, pesan[pesan.length - 1].id);
  return Response.json({ pesan }, { headers: tanpaCache });
}

/** POST {r, ke, isi}: kirim pesan ke tujuan `ke` (harus salah satu tujuan tampilan r). POST {r, hapus: id}: hapus pesan sendiri. */
export async function POST(req: Request) {
  const u = await penggunaSaatIni();
  if (!u) return new Response("", { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { r?: string; ke?: string; isi?: string; hapus?: number };
  const rg = (await ruangUntuk(u)).find((x) => x.kunci === b.r);
  if (!rg) return new Response("", { status: 403 });
  if (b.hapus) {
    await sql`UPDATE pesan SET dihapus = true WHERE id = ${Number(b.hapus)} AND pengirim_id = ${u.id} AND ruang = ANY(${rg.baca})`;
    return Response.json({ ok: true });
  }
  const tujuan = rg.tulis.find((t) => t.kunci === (b.ke ?? rg.tulis[0]?.kunci));
  if (!tujuan) return new Response("", { status: 403 });
  const isi = String(b.isi ?? "").trim().slice(0, 2000);
  if (!isi) return new Response("", { status: 400 });
  const r = await sql`INSERT INTO pesan (ruang, pengirim_id, isi) VALUES (${tujuan.kunci}, ${u.id}, ${isi}) RETURNING id::int`;
  await tandaiDibaca(u, [tujuan.kunci], r[0].id);
  return Response.json({ id: r[0].id });
}
