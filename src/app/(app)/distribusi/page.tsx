import { Cetak } from "@/components/Cetak";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, catatLog } from "@/lib/auth";
import { periodeAktif, ringkasanDaerah, daftarDesa, semuaSetoran } from "@/lib/data";
import { angka, rupiah, titik, bagiAdil } from "@/lib/hitung";
import { Stat, Peringatan } from "@/components/ui";
import { InputRibuan } from "@/components/InputRibuan";

type M = { id: number; nama: string; kategori: number; kelompok: string; desa_id: number; desa: string; bagian_maal_rp: string; maal_diserahkan_pada: string | null };
const KAT: Record<number, string> = { 1: "Ringan", 2: "Sedang", 3: "Berat" };
const WARNA_KAT: Record<number, string> = { 1: "bg-sky-50 text-sky-700 ring-1 ring-sky-200", 2: "bg-amber-50 text-amber-800 ring-1 ring-amber-200", 3: "bg-rose-50 text-rose-700 ring-1 ring-rose-200" };
const hariIni = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // WIB
const tgl = (d: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "");

/** Semua mustahiq se-daerah dan saran bagian maal: hak mustahiq maal 45% se-daerah dibagi menurut tanggungan (1/2/3), kelipatan Rp 1.000. */
async function dataDistribusi() {
  const p = await periodeAktif();
  const R = await ringkasanDaerah(p);
  const hak = R.total.mustahiq;
  const rows = (await sql`SELECT m.id, m.nama, m.kategori, k.nama AS kelompok, k.desa_id, d.nama AS desa, m.bagian_maal_rp, to_char(m.maal_diserahkan_pada, 'YYYY-MM-DD') AS maal_diserahkan_pada
    FROM mustahiq m JOIN kelompok k ON k.id = m.kelompok_id JOIN desa d ON d.id = k.desa_id
    WHERE m.periode_id = ${p.id} ORDER BY d.urutan, k.urutan, k.id, lower(m.nama), m.id`) as M[];
  const s = bagiAdil(hak, rows.map((m) => m.kategori), 1000);
  const saran = new Map(rows.map((m, i) => [m.id, s[i]]));
  return { p, R, hak, rows, saran };
}

async function izin() {
  const u = await wajibLogin("admin_daerah");
  const p = await periodeAktif();
  if (p.dikunci) throw new Error("Periode dikunci");
  return { u, p };
}

async function simpanMaal(f: FormData) {
  "use server";
  const { u, p } = await izin();
  const id = Number(f.get("id"));
  const rp = Number(String(f.get("rp") ?? "").replace(/\D/g, "") || 0);
  await sql`UPDATE mustahiq SET bagian_maal_rp=${rp} WHERE id=${id} AND periode_id=${p.id}`;
  await catatLog(u, "maal_mustahiq", { id, rp });
  revalidatePath("/distribusi");
}

async function isiSaran() {
  "use server";
  const { u, p } = await izin();
  const { saran } = await dataDistribusi();
  for (const [id, rp] of saran) await sql`UPDATE mustahiq SET bagian_maal_rp=${rp} WHERE id=${id} AND periode_id=${p.id}`;
  await catatLog(u, "maal_mustahiq_saran", { n: saran.size });
  revalidatePath("/distribusi");
}

async function serahkan(f: FormData) {
  "use server";
  const { u, p } = await izin();
  const sudah = f.get("aksi") === "serahkan";
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(f.get("tanggal"))) ? String(f.get("tanggal")) : hariIni();
  await sql`UPDATE mustahiq SET maal_diserahkan_pada=${sudah ? tanggal : null} WHERE id=${Number(f.get("id"))} AND periode_id=${p.id}`;
  await catatLog(u, sudah ? "maal_diserahkan" : "maal_batal_serah", { id: f.get("id"), tanggal });
  revalidatePath("/distribusi");
}

export default async function DistribusiMaal({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  await wajibLogin("admin_daerah");
  const sp = await searchParams;
  const { p, R, hak, rows: semua, saran } = await dataDistribusi();
  const desas = await daftarDesa();
  const desa = desas.find((x) => String(x.id) === sp.d) ?? null;
  const rows = desa ? semua.filter((m) => m.desa_id === desa.id) : semua;
  const dibagi = semua.reduce((a, m) => a + Number(m.bagian_maal_rp), 0);
  const pas = dibagi === hak;
  const sudah = semua.filter((m) => m.maal_diserahkan_pada).length;
  const diserahkanRp = semua.filter((m) => m.maal_diserahkan_pada).reduce((a, m) => a + Number(m.bagian_maal_rp), 0);
  const beda = semua.some((m) => Number(m.bagian_maal_rp) !== saran.get(m.id));
  const edit = !p.dikunci;
  const setoran = await semuaSetoran(p);
  const diterima = R.baris.filter((b) => setoran.some((x) => x.desa_id === b.desa.id && x.status === "diterima")).reduce((a, b) => a + b.mustahiq, 0);
  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Distribusi Zakat Maal ke Mustahiq · {p.tahun}</h1><Cetak /></div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat ikon="koin" aksen="emas" label="Hak mustahiq maal 45% se-daerah" nilai={rupiah(hak)} sub={`setoran diterima ${rupiah(diterima)}`} />
        <Stat ikon="tangan" aksen={pas ? "hijau" : "ungu"} label="Sudah dibagi" nilai={rupiah(dibagi)} sub={pas ? "pas dengan hak" : `sisa ${rupiah(hak - dibagi)}`} />
        <Stat ikon="orang" aksen="biru" label="Mustahiq se-daerah" nilai={`${semua.length} orang`} sub={`${desas.filter((d) => semua.some((m) => m.desa_id === d.id)).length} desa`} />
        <Stat ikon="centang" aksen={sudah === semua.length && semua.length ? "hijau" : "pink"} label="Sudah diserahkan" nilai={`${sudah} / ${semua.length}`} sub={rupiah(diserahkanRp)} />
      </div>
      {!pas && <Peringatan>Jumlah bagian maal mustahiq ({rupiah(dibagi)}) belum sama dengan hak mustahiq maal se-daerah ({rupiah(hak)}).</Peringatan>}
      {edit && semua.length > 0 && (
        <div className="kartu nuansa-biru flex flex-wrap items-center gap-3 text-sm print:hidden">
          <div className="flex-1 min-w-60"><b>Saran pembagian adil berdasarkan tanggungan</b> untuk semua mustahiq se-daerah: ringan 1 bagian, sedang 2 bagian, berat 3 bagian, dibulatkan ke Rp 1.000. Angka per orang tetap bisa diubah.</div>
          <form action={isiSaran}><button className="btn-utama !py-1.5" disabled={!beda}>Isi semua sesuai saran</button></form>
        </div>
      )}
      {desa && <p className="hidden print:block text-sm">Desa {desa.nama}</p>}
      <div className="flex flex-wrap gap-1.5 text-xs print:hidden">
        <a href="/distribusi" className={`lencana ring-1 ${!desa ? "bg-tosca-100 text-tosca-800 ring-tosca-300" : "bg-white text-slate-500 ring-slate-200"}`}>Semua desa</a>
        {desas.map((x) => <a key={x.id} href={`/distribusi?d=${x.id}`} className={`lencana ring-1 ${desa?.id === x.id ? "bg-tosca-100 text-tosca-800 ring-tosca-300" : "bg-white text-slate-500 ring-slate-200"}`}>{x.nama} · {semua.filter((m) => m.desa_id === x.id).length}</a>)}
      </div>
      <div className="kartu !p-0 overflow-x-auto">
        <table className="tabel tabel-isian">
          <thead><tr><th className="w-10">No</th><th>Nama</th><th>Desa</th><th>Kelompok</th><th>Tanggungan</th><th className="num">Maal (Rp)</th><th>Penyerahan</th></tr></thead>
          <tbody>
            {rows.map((m, i) => {
              const s = saran.get(m.id) ?? 0, sama = Number(m.bagian_maal_rp) === s;
              return (
                <tr key={`${m.id}-${m.bagian_maal_rp}-${m.maal_diserahkan_pada}`}>
                  <td className="text-slate-500 text-center">{i + 1}</td>
                  <td className="font-medium whitespace-nowrap">{m.nama}</td>
                  <td className="text-slate-600">{m.desa}</td><td className="text-slate-600">{m.kelompok}</td>
                  <td><span className={`lencana ${WARNA_KAT[m.kategori]}`}>{m.kategori} · {KAT[m.kategori]}</span></td>
                  <td className="num">{edit && !m.maal_diserahkan_pada
                    ? <><span className="hidden print:inline">{rupiah(Number(m.bagian_maal_rp))}</span><form action={simpanMaal} className="inline-flex items-center gap-1 print:hidden"><input type="hidden" name="id" value={m.id} />
                        <InputRibuan name="rp" awal={Number(m.bagian_maal_rp)} className="input input-rapat !w-28 text-right" />
                        <button className="btn-garis !py-1 !px-2 text-xs">Simpan</button></form></>
                    : rupiah(Number(m.bagian_maal_rp))}
                    <div className={`text-[11px] mt-0.5 print:hidden ${sama ? "text-hijau-700" : "text-amber-700"}`}>{sama ? "✓ sesuai saran" : `saran ${titik(s)}`}</div></td>
                  <td className="whitespace-nowrap">
                    {m.maal_diserahkan_pada
                      ? <form action={serahkan} className="flex items-center gap-2"><input type="hidden" name="id" value={m.id} />
                          <span className="lencana bg-hijau-800 text-emas-300">✓ {tgl(m.maal_diserahkan_pada)}</span>
                          {edit && <button name="aksi" value="batal" className="text-xs text-slate-500 underline">batal</button>}</form>
                      : edit
                        ? <><span className="hidden print:inline lencana bg-slate-100 text-slate-500">Belum</span><form action={serahkan} className="flex items-center gap-1 print:hidden"><input type="hidden" name="id" value={m.id} />
                            <input type="date" name="tanggal" defaultValue={hariIni()} className="input input-rapat !w-36" />
                            <button name="aksi" value="serahkan" className="btn-utama !py-1 !px-3" disabled={!Number(m.bagian_maal_rp)}>Diserahkan</button></form></>
                        : <span className="lencana bg-slate-100 text-slate-500">Belum</span>}
                  </td>
                </tr>
              );
            })}
            <tr className="font-semibold bg-tosca-50"><td></td><td colSpan={4}>Jumlah{desa ? ` Desa ${desa.nama}` : " se-daerah"}</td>
              <td className="num">{rupiah(rows.reduce((a, m) => a + Number(m.bagian_maal_rp), 0))}</td>
              <td>{rows.filter((m) => m.maal_diserahkan_pada).length} dari {rows.length} diserahkan</td></tr>
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-6 text-center text-slate-500 text-sm">Belum ada mustahiq{desa ? ` di Desa ${desa.nama}` : ""}. Daftar mustahiq diisi tiap kelompok di menu Mustahiq.</p>}
      </div>
      <p className="text-xs text-slate-500">Hak mustahiq maal 45% berasal dari zakat maal semua kelompok dan maal yang langsung ke desa, yang ikut disetor desa ke daerah. Jumlah per desa: {R.baris.filter((b) => b.mustahiq > 0).map((b) => `${b.desa.nama} ${rupiah(b.mustahiq)}`).join(", ") || "-"}. {angka(semua.length)} mustahiq diambil dari daftar mustahiq kelompok.</p>
    </>
  );
}
