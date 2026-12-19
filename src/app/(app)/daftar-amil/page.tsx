import { wajibLogin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Stat } from "@/components/ui";
import { Cetak } from "@/components/Cetak";

type Baris = { id: number; tingkat: "daerah" | "desa" | "kelompok"; desa_id: number | null; nama: string; keterangan: string | null; hp: string | null; nama_desa: string | null; nama_kelompok: string | null };

/** 08xx → 628xx untuk tautan WhatsApp. */
const nomorWa = (hp: string) => hp.replace(/^\+/, "").replace(/^0/, "62");

/** Menu "Daftar Amil": semua amil aktif se-daerah (data dari Pengaturan › Amil). */
export default async function DaftarAmil({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  await wajibLogin("admin_daerah");
  const sp = await searchParams;
  const desa = (await sql`SELECT id, nama FROM desa ORDER BY urutan, id`) as { id: number; nama: string }[];
  const rows = (await sql`SELECT a.id, a.tingkat, a.desa_id, a.nama, a.keterangan, a.hp, d.nama AS nama_desa, k.nama AS nama_kelompok
    FROM amil a LEFT JOIN desa d ON d.id = a.desa_id LEFT JOIN kelompok k ON k.id = a.kelompok_id
    WHERE a.aktif
    ORDER BY d.urutan NULLS FIRST, (a.tingkat = 'kelompok'), k.urutan NULLS FIRST, lower(a.nama), a.id`) as Baris[];

  const pilih = sp.d === "daerah" ? "daerah" : desa.find((x) => String(x.id) === sp.d) ? sp.d! : null;
  const tampil = rows.filter((r) => !pilih || (pilih === "daerah" ? r.tingkat === "daerah" : String(r.desa_id) === pilih));
  const hit = (t: Baris["tingkat"]) => tampil.filter((r) => r.tingkat === t).length;
  const kelompokOf = (r: Baris) => r.tingkat === "daerah" ? "Daerah" : r.tingkat === "desa" ? `Desa ${r.nama_desa}` : r.nama_kelompok;
  const pil = (on: boolean) => `rounded-full px-3 py-1 border ${on ? "bg-hijau-700 text-white border-hijau-700" : "bg-white border-tosca-200 text-tosca-800"}`;
  const url = (d: string | null) => `/daftar-amil${d ? `?d=${d}` : ""}`;
  const namaLingkup = pilih === "daerah" ? "Amil Daerah" : pilih ? `Desa ${desa.find((x) => String(x.id) === pilih)?.nama}` : "Se-daerah";

  // judul kelompok baris: Daerah, lalu tiap desa
  const grup: { judul: string; isi: Baris[] }[] = [];
  for (const r of tampil) {
    const j = r.tingkat === "daerah" ? "Amil Daerah" : `Desa ${r.nama_desa}`;
    if (grup.at(-1)?.judul !== j) grup.push({ judul: j, isi: [] });
    grup.at(-1)!.isi.push(r);
  }
  let no = 0;

  return (
    <>
      <div><div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Daftar Amil</h1><Cetak /></div>
        <p className="text-sm text-slate-500">Seluruh amil aktif se-daerah. Data diisi di Pengaturan › Amil.</p></div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat aksen="hijau" ikon="amil" label="Jumlah amil" nilai={tampil.length} sub={namaLingkup} />
        <Stat aksen="tosca" ikon="amil" label="Amil Daerah" nilai={hit("daerah")} />
        <Stat aksen="emas" ikon="amil" label="Amil Desa" nilai={hit("desa")} />
        <Stat aksen="pink" ikon="amil" label="Amil Kelompok" nilai={hit("kelompok")} />
      </div>
      <section className="kartu space-y-3">
        <div className="flex flex-wrap gap-2 text-sm print:hidden">
          <a href={url(null)} className={pil(!pilih)}>Semua</a>
          <a href={url("daerah")} className={pil(pilih === "daerah")}>Daerah</a>
          {desa.map((x) => <a key={x.id} href={url(String(x.id))} className={pil(pilih === String(x.id))}>{x.nama}</a>)}
        </div>
        <p className="hidden print:block text-sm">{namaLingkup}</p>
        <div className="overflow-x-auto"><table className="tabel tabel-ringkas">
          <thead><tr><th className="w-10">No</th><th>Nama</th><th>Kelompok</th><th>Dapukan</th><th>HP</th></tr></thead>
          <tbody>
            {tampil.length === 0 && <tr><td colSpan={5} className="text-slate-500">Belum ada amil.</td></tr>}
            {grup.map((g) => [
              <tr key={`g-${g.judul}`} className="bg-tosca-50"><td colSpan={5} className="font-semibold text-tosca-800">{g.judul} · {g.isi.length} orang</td></tr>,
              ...g.isi.map((r) => (
                <tr key={r.id}>
                  <td className="text-slate-500">{++no}</td>
                  <td className="font-medium">{r.nama}</td>
                  <td>{kelompokOf(r)}</td>
                  <td>{r.keterangan ?? <span className="text-slate-400">-</span>}</td>
                  <td>{r.hp ? <><a href={`tel:${r.hp}`} className="text-tosca-800 underline underline-offset-2">{r.hp}</a>
                    <a href={`https://wa.me/${nomorWa(r.hp)}`} target="_blank" rel="noopener" className="ml-2 text-xs text-emerald-700 print:hidden">WA</a></> : <span className="text-slate-400">-</span>}</td>
                </tr>
              )),
            ])}
          </tbody>
        </table></div>
        <p className="text-xs text-slate-500 print:hidden">Amil yang centang Aktif-nya dilepas tidak ditampilkan. Ubah nama, dapukan, atau HP di Pengaturan › Amil.</p>
      </section>
    </>
  );
}
