import Link from "next/link";
import { wajibLogin, lingkupKelompok } from "@/lib/auth";
import { periodeAktif, daftarKelompok, ringkasanKelompok, setoranDesa } from "@/lib/data";
import { rupiah, angka, waktu } from "@/lib/hitung";
import { Status, Stat, Peringatan, statusLk } from "@/components/ui";
import { RekapDaerah } from "@/components/RekapDaerah";
import { Cetak } from "@/components/Cetak";

const WARNA_BERAS = "#0f8a63";
const WARNA_UANG = "#d4a017";

export default async function Beranda({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const u = await wajibLogin();
  const { e } = await searchParams;
  const p = await periodeAktif();
  if (u.peran === "admin_daerah") return (
    <>
      {e === "akses" && <Peringatan jenis="merah">Anda tidak punya akses ke halaman itu.</Peringatan>}
      <div className="flex justify-end"><Cetak /></div>
      <section className="warna-cetak relative overflow-hidden rounded-3xl latar-hijau text-white p-5 md:p-8 shadow-xl shadow-hijau-900/20">
        <div className="absolute inset-0 pola-gelap" />
        <div className="relative flex items-center gap-4 md:gap-6">
          <img src="/logo.png" alt="" className="h-16 w-16 md:h-24 md:w-24 drop-shadow-xl" />
          <div className="min-w-0">
            <div className="text-emas-300 text-xs md:text-sm tracking-wide">Assalamu&apos;alaikum, {u.nama}</div>
            <h1 className="text-xl md:text-3xl font-semibold leading-tight">Zakat Fitrah &amp; Maal {p.tahun}</h1>
            <div className="text-white/75 text-sm">Daerah Malang Kota · pilih desa untuk melihat kelompoknya</div>
          </div>
        </div>
      </section>
      <RekapDaerah p={p} ringkas />
      <Link href="/daerah" className="btn-utama inline-block">Lihat rekap lengkap</Link>
    </>
  );
  const ks = await daftarKelompok(lingkupKelompok(u));
  const data = await Promise.all(ks.map((k) => ringkasanKelompok(p, k)));
  const tot = data.reduce((a, d) => ({
    muzaki: a.muzaki + d.fitrah.jumlahMuzaki, so: a.so + d.fitrah.total, beras: a.beras + d.fitrah.beras, uangSo: a.uangSo + d.fitrah.uangSo,
    uang: a.uang + d.fitrah.uangRp, maal: a.maal + d.maal.total, jm: a.jm + d.fitrah.jamaah, sp: a.sp + d.fitrah.simpatisan,
  }), { muzaki: 0, so: 0, beras: 0, uangSo: 0, uang: 0, maal: 0, jm: 0, sp: 0 });
  const diterima = data.filter((d) => d.lk.status === "diterima").length;
  // status setoran desa ke daerah, untuk akun tingkat desa (admin desa / KI desa)
  const tingkatDesa = u.desa_id != null && u.kelompok_id == null;
  const setoran = tingkatDesa ? await setoranDesa(p, u.desa_id!) : undefined;
  const maks = Math.max(1, ...data.map((d) => d.fitrah.total));
  return (
    <>
      {e === "akses" && <Peringatan jenis="merah">Anda tidak punya akses ke halaman itu.</Peringatan>}
      <div className="flex justify-end"><Cetak /></div>

      <section className="warna-cetak relative overflow-hidden rounded-3xl latar-hijau text-white p-5 md:p-8 shadow-xl shadow-hijau-900/20">
        <div className="absolute inset-0 pola-gelap" />
        <div className="absolute -right-16 -bottom-24 h-72 w-72 rounded-full bg-emas-400/10 blur-2xl" />
        <div className="relative flex items-center gap-4 md:gap-6">
          <img src="/logo.png" alt="" className="h-16 w-16 md:h-24 md:w-24 drop-shadow-xl" />
          <div className="min-w-0">
            <div className="text-emas-300 text-xs md:text-sm tracking-wide">Assalamu&apos;alaikum, {u.nama}</div>
            <h1 className="text-xl md:text-3xl font-semibold leading-tight">Zakat Fitrah &amp; Maal {p.tahun}</h1>
            <div className="text-white/75 text-sm">{u.nama_desa ? `Desa ${u.nama_desa}` : "Tingkat Daerah"} · {p.dikunci ? "periode dikunci" : "periode berjalan"}</div>
            {tingkatDesa && <Link href="/desa#cetak-setoran" className={`lencana mt-2 inline-block ${setoran?.status === "diterima" ? "bg-emas-300 text-hijau-900" : setoran ? "bg-amber-100 text-amber-800" : "bg-white/15 text-white"}`}>
              {setoran?.status === "diterima" ? `✓ Setoran ke daerah telah diterima · ${waktu(setoran.diterima_pada)}` : setoran ? `Disetor ke daerah ${waktu(setoran.disetor_pada)}, menunggu daerah` : "Belum setor ke daerah"}</Link>}
          </div>
        </div>
        {ks.length > 1 && (
          <div className="relative mt-5 max-w-md">
            <div className="flex justify-between text-xs text-white/80 mb-1"><span>Laporan diterima desa</span><span className="text-emas-300 font-medium">{diterima} dari {ks.length} kelompok</span></div>
            <div className="h-2 rounded-full bg-white/15 overflow-hidden"><div className="h-full rounded-full garis-emas" style={{ width: `${(diterima / ks.length) * 100}%` }} /></div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat ikon="orang" aksen="hijau" label="Muzaki" nilai={angka(tot.muzaki)} sub={`${angka(tot.jm)} jamaah · ${angka(tot.sp)} simpatisan`} />
        <Stat ikon="beras" aksen="tosca" label="Zakat fitrah" nilai={`${angka(tot.so)} So'`} sub={`beras ${angka(tot.beras)} · uang ${angka(tot.uangSo)}`} />
        <Stat ikon="uang" aksen="emas" label="Titipan uang" nilai={rupiah(tot.uang)} />
        <Stat ikon="koin" aksen="biru" label="Zakat maal" nilai={rupiah(tot.maal)} />
      </div>

      {data.length > 1 && (
        <section className="kartu warna-cetak space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-hijau-900">Zakat fitrah per kelompok (So&apos;)</h2>
            <div className="flex gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: WARNA_BERAS }} />Beras</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: WARNA_UANG }} />Uang</span>
            </div>
          </div>
          <div className="space-y-3">
            {data.map(({ k, fitrah: F }) => (
              <div key={k.id} className="grid grid-cols-[6.5rem_1fr_3rem] md:grid-cols-[9rem_1fr_3.5rem] items-center gap-3 text-sm">
                <div className="truncate text-slate-700">{k.nama}</div>
                <div className="flex h-6 gap-[2px]" style={{ width: `${(F.total / maks) * 100}%` }}>
                  {F.beras > 0 && <div title={`${k.nama} · beras ${angka(F.beras)} So'`} className="h-full rounded-l-md hover:opacity-80 grid place-items-center text-[11px] text-white" style={{ flex: F.beras, background: WARNA_BERAS }}>{F.beras / maks > 0.08 ? angka(F.beras) : ""}</div>}
                  {F.uangSo > 0 && <div title={`${k.nama} · uang ${angka(F.uangSo)} So' (${rupiah(F.uangRp)})`} className="h-full rounded-r-md hover:opacity-80 grid place-items-center text-[11px] text-hijau-900" style={{ flex: F.uangSo, background: WARNA_UANG }}>{F.uangSo / maks > 0.08 ? angka(F.uangSo) : ""}</div>}
                </div>
                <div className="text-right font-semibold text-hijau-900 tabular-nums">{angka(F.total)}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid md:grid-cols-2 gap-3">
        {data.map(({ k, lk, fitrah, maal }) => (
          <Link key={k.id} href={`/laporan?k=${k.id}`} className="kartu group block space-y-3 hover:-translate-y-0.5 hover:shadow-xl transition relative overflow-hidden">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-emas-400 to-hijau-700" />
            <div className="flex items-center justify-between">
              <div className="font-semibold text-hijau-900 text-base">{k.nama}</div>
              <Status s={statusLk(lk)} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div className="rounded-xl bg-tosca-50 p-2"><div className="text-[11px] text-slate-500">Muzaki</div><div className="font-semibold">{fitrah.jumlahMuzaki}</div><div className="text-[11px] text-slate-400">{fitrah.jamaah} JM · {fitrah.simpatisan} SP</div></div>
              <div className="rounded-xl bg-tosca-50 p-2"><div className="text-[11px] text-slate-500">Beras / Uang</div><div className="font-semibold">{angka(fitrah.beras)} / {angka(fitrah.uangSo)}</div><div className="text-[11px] text-slate-400">So&apos;</div></div>
              <div className="rounded-xl bg-emas-300/20 p-2"><div className="text-[11px] text-slate-500">Maal</div><div className="font-semibold truncate">{rupiah(maal.total)}</div></div>
            </div>
            {fitrah.cocok
              ? <div className="text-xs text-hijau-700">✓ Pembulatan sesuai ({fitrah.koreksi} So&apos;)</div>
              : <Peringatan>Pembulatan ({fitrah.koreksi} So&apos;) belum sama dengan jumlah zakat ({angka(fitrah.total)} So&apos;).</Peringatan>}
          </Link>
        ))}
      </div>
    </>
  );
}
