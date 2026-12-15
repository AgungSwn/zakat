import { sql } from "@/lib/db";
import { penggunaSaatIni } from "@/lib/auth";
import { periodeAktif } from "@/lib/data";

export const dynamic = "force-dynamic";

/** Sidik jari status laporan kelompok + setoran desa. Berubah setiap ada ajukan / setujui / setor / terima / kembalikan. */
export async function GET() {
  if (!(await penggunaSaatIni())) return new Response("", { status: 401 });
  const p = await periodeAktif();
  const r = await sql`SELECT md5(
      COALESCE((SELECT string_agg(concat_ws('|', id, status, disetor_pada, diterima_pada, nama_penyerah, nama_penerima), ',' ORDER BY id) FROM laporan_kelompok WHERE periode_id = ${p.id}), '') || '#' ||
      COALESCE((SELECT string_agg(concat_ws('|', id, status, disetor_pada, diterima_pada, nama_penyerah, nama_penerima), ',' ORDER BY id) FROM setoran_desa WHERE periode_id = ${p.id}), '')
    ) AS v`;
  return Response.json({ v: r[0].v }, { headers: { "Cache-Control": "no-store" } });
}
