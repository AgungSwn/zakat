import Link from "next/link";
import { ringkasanDaerah, semuaSetoran, type Periode, type Setoran } from "@/lib/data";
import { angka, rupiah, waktu } from "@/lib/hitung";
import { Stat } from "@/components/ui";
import { Ikon } from "@/components/Ikon";

/** Rekap tingkat daerah: 6 desa dulu, klik desa untuk melihat kelompoknya. */
export async function RekapDaerah({ p, ringkas = false }: { p: Periode; ringkas?: boolean }) {
  const { baris, total: T } = await ringkasanDaerah(p);
  const setoran = await semuaSetoran(p);
  const st = (id: number) => setoran.find((x) => x.desa_id === id);
  const sudahTerima = setoran.filter((x) => x.status === "diterima").reduce((a, x) => a + Number(x.jumlah), 0);
  const nDiterima = setoran.filter((x) => x.status === "diterima").length;
  const nMenunggu = setoran.filter((x) => x.status === "disetor").length;
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat ikon="dokumen" aksen="hijau" label="Setoran diterima daerah" nilai={rupiah(sudahTerima)} sub={`dari ${rupiah(T.setor)} · ${nDiterima} desa diterima${nMenunggu ? `, ${nMenunggu} menunggu` : ""}`} />
        <Stat ikon="koin" aksen="emas" label="Sabilillah (SB daerah)" nilai={rupiah(T.sb)} sub={`fitrah ${angka(T.sbSo)} So'`} />
        <Stat ikon="tangan" aksen="biru" label="Mustahiq maal 45%" nilai={rupiah(T.mustahiq)} />
        <Stat ikon="amil" aksen="ungu" label="Amil daerah" nilai={rupiah(T.amilDaerah)} sub={`fitrah ${angka(T.amilDaerahSo)} So'`} />
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold text-hijau-900">Desa</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {baris.map((b, i) => { const w = WARNA_DESA[i % WARNA_DESA.length]; return (
            <Link key={b.desa.id} href={`/desa?d=${b.desa.id}`}
              className={`kartu !p-4 block relative overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg border-l-4 ${w.nuansa} ${w.garis} ${b.kosong ? "opacity-80" : ""}`}>
              <div className={`absolute -right-6 -top-6 h-20 w-20 rounded-full bg-gradient-to-br opacity-15 ${w.ikon}`} />
              <div className="relative flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`shrink-0 grid place-items-center h-9 w-9 rounded-xl bg-gradient-to-br shadow-md ${w.ikon}`}><Ikon n="desa" /></div>
                  <div className="min-w-0"><div className="font-semibold text-hijau-900 truncate">Desa {b.desa.nama}</div>
                    <div className="text-xs text-slate-500">{b.jmlKelompok ? `${b.jmlKelompok} kelompok · ${b.diterima} laporan diterima` : "Belum ada kelompok"}</div></div>
                </div>
                <span className="flex items-center gap-1"><LencanaSetoran s={st(b.desa.id)} /><span className="text-tosca-600 text-lg">›</span></span>
              </div>
              {b.kosong ? (
                <div className="relative mt-3 rounded-xl bg-white/70 p-3 text-sm text-slate-500 text-center">Belum ada data</div>
              ) : (
                <div className="relative mt-3 grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-white/75 p-2"><div className="text-[11px] text-slate-500">Muzaki</div><div className="font-semibold tabular-nums">{angka(b.muzaki)}</div></div>
                  <div className="rounded-xl bg-white/75 p-2"><div className="text-[11px] text-slate-500">Fitrah</div><div className="font-semibold tabular-nums">{angka(b.so)} So&apos;</div></div>
                  <div className="rounded-xl bg-white/75 p-2"><div className="text-[11px] text-slate-500">Zakat maal</div><div className="font-semibold tabular-nums text-sm">{rupiah(b.maal)}</div></div>
                  <div className="rounded-xl bg-white/75 p-2"><div className="text-[11px] text-slate-500">Setor ke daerah</div><div className="font-semibold tabular-nums text-sm">{rupiah(b.setor)}</div></div>
                </div>
              )}
            </Link>
          ); })}
        </div>
      </section>

      {!ringkas && (
        <>
          <section className="kartu space-y-2">
            <h2 className="font-semibold text-hijau-900">Zakat yang diterima tiap desa</h2>
            <div className="overflow-x-auto"><table className="tabel">
              <thead><tr><th>Desa</th><th className="num">Kelompok</th><th className="num">Muzaki</th><th className="num">Fitrah (So&apos;)</th><th className="num">Beras</th><th className="num">Uang</th><th className="num">Zakat maal</th><th className="num">Amil desa</th></tr></thead>
              <tbody>
                {baris.map((b) => (
                  <tr key={b.desa.id}><td><Link href={`/desa?d=${b.desa.id}`} className="text-hijau-800 font-medium hover:underline">{b.desa.nama}</Link></td>
                    {b.kosong ? <td colSpan={7} className="text-slate-400 text-center">Belum ada data</td> : <>
                      <td className="num">{b.jmlKelompok}</td><td className="num">{angka(b.muzaki)}</td><td className="num">{angka(b.so)}</td><td className="num">{angka(b.beras)}</td><td className="num">{angka(b.uangSo)}</td>
                      <td className="num">{rupiah(b.maal)}</td><td className="num">{rupiah(b.amilDesa)}</td></>}</tr>
                ))}
                <tr className="font-semibold bg-tosca-50"><td colSpan={2}>Jumlah</td><td className="num">{angka(T.muzaki)}</td><td className="num">{angka(T.so)}</td><td className="num">{angka(T.beras)}</td><td className="num">{angka(T.uangSo)}</td><td className="num">{rupiah(T.maal)}</td><td className="num">{rupiah(T.amilDesa)}</td></tr>
              </tbody>
            </table></div>
          </section>

          <section className="kartu space-y-2">
            <h2 className="font-semibold text-hijau-900">Setoran ke daerah per desa</h2>
            <div className="overflow-x-auto"><table className="tabel">
              <thead><tr><th>Desa</th><th className="num">SB fitrah</th><th className="num">SB maal</th><th className="num kol-sorot">Total SB</th><th className="num">Mustahiq maal</th><th className="num">Amil daerah</th><th className="num">Total setor</th><th>Status setoran</th></tr></thead>
              <tbody>
                {baris.map((b) => (
                  <tr key={b.desa.id}><td>{b.desa.nama}</td>
                    {b.kosong ? <td colSpan={6} className="text-slate-400 text-center">Belum ada data</td> : <>
                      <td className="num">{rupiah(b.sbFitrah)}</td><td className="num">{rupiah(b.sbMaal)}</td><td className="num kol-sorot">{rupiah(b.sb)}</td>
                      <td className="num">{rupiah(b.mustahiq)}</td><td className="num">{rupiah(b.amilDaerah)}</td><td className="num font-semibold">{rupiah(b.setor)}</td></>}
                    <td><Link href={`/desa?d=${b.desa.id}`}><LencanaSetoran s={st(b.desa.id)} panjang /></Link></td></tr>
                ))}
                <tr className="font-semibold bg-tosca-50"><td>Jumlah</td><td className="num">{rupiah(T.sbFitrah)}</td><td className="num">{rupiah(T.sbMaal)}</td><td className="num kol-sorot">{rupiah(T.sb)}</td><td className="num">{rupiah(T.mustahiq)}</td><td className="num">{rupiah(T.amilDaerah)}</td><td className="num">{rupiah(T.setor)}</td><td>{nDiterima} diterima</td></tr>
              </tbody>
            </table></div>
            <p className="text-xs text-slate-500">Total SB = SB fitrah (dijual per So&apos;) + SB maal. Total setor = Total SB + mustahiq maal 45% + amil daerah. Klik status untuk menerima setoran di halaman desa.</p>
          </section>
        </>
      )}
    </>
  );
}

/** Warna tiap kotak desa (bergiliran), supaya kotak desa warna-warni. */
const WARNA_DESA = [
  { nuansa: "nuansa-tosca", garis: "!border-l-tosca-500", ikon: "from-tosca-600 to-tosca-400 text-white" },
  { nuansa: "nuansa-emas", garis: "!border-l-emas-500", ikon: "from-emas-500 to-emas-300 text-hijau-900" },
  { nuansa: "nuansa-biru", garis: "!border-l-sky-500", ikon: "from-sky-600 to-sky-400 text-white" },
  { nuansa: "nuansa-hijau", garis: "!border-l-hijau-600", ikon: "from-hijau-800 to-hijau-600 text-emas-300" },
  { nuansa: "nuansa-ungu", garis: "!border-l-violet-400", ikon: "from-violet-500 to-violet-300 text-white" },
  { nuansa: "nuansa-pink", garis: "!border-l-rose-400", ikon: "from-rose-400 to-pink-300 text-white" },
] as const;

function LencanaSetoran({ s, panjang = false }: { s?: Setoran; panjang?: boolean }) {
  if (s?.status === "diterima") return <span className="lencana bg-hijau-800 text-emas-300">{panjang ? `✓ Diterima ${waktu(s.diterima_pada)}` : "✓"}</span>;
  if (s) return <span className="lencana bg-amber-100 text-amber-800">{panjang ? `Disetor ${rupiah(Number(s.jumlah))} · ${waktu(s.disetor_pada)}` : "Disetor"}</span>;
  return panjang ? <span className="lencana bg-slate-100 text-slate-500">Belum setor</span> : null;
}
