import Link from "next/link";
import { wajibLogin, lingkupKelompok } from "@/lib/auth";
import { periodeAktif, daftarKelompok, ringkasanKelompok } from "@/lib/data";
import { rupiah, angka } from "@/lib/hitung";
import { Status, Stat, Peringatan } from "@/components/ui";

export default async function Beranda({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const u = await wajibLogin();
  const { e } = await searchParams;
  const p = await periodeAktif();
  const ks = await daftarKelompok(lingkupKelompok(u));
  const data = await Promise.all(ks.map((k) => ringkasanKelompok(p, k)));
  const tot = data.reduce((a, d) => ({
    muzaki: a.muzaki + d.fitrah.jumlahMuzaki, so: a.so + d.fitrah.total, uang: a.uang + d.fitrah.uangRp, maal: a.maal + d.maal.total,
  }), { muzaki: 0, so: 0, uang: 0, maal: 0 });
  return (
    <>
      {e === "akses" && <Peringatan jenis="merah">Anda tidak punya akses ke halaman itu.</Peringatan>}
      <div className="flex items-end justify-between">
        <div><h1 className="judul">Ringkasan Zakat {p.tahun}</h1>
          <p className="text-sm text-slate-500">{p.dikunci ? "Periode sudah dikunci" : "Periode sedang berjalan"}</p></div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Muzaki" nilai={angka(tot.muzaki)} />
        <Stat label="Zakat fitrah" nilai={`${angka(tot.so)} So'`} />
        <Stat label="Titipan uang" nilai={rupiah(tot.uang)} />
        <Stat label="Zakat maal" nilai={rupiah(tot.maal)} />
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        {data.map(({ k, lk, fitrah, maal }) => (
          <Link key={k.id} href={`/laporan?k=${k.id}`} className="kartu hover:border-tosca-300 block space-y-2">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-tosca-800">{k.nama}</div>
              <Status s={lk.status} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div><div className="text-xs text-slate-500">Muzaki</div>{fitrah.jumlahMuzaki} <span className="text-xs text-slate-400">({fitrah.jamaah} JM / {fitrah.simpatisan} SP)</span></div>
              <div><div className="text-xs text-slate-500">Beras / Uang</div>{angka(fitrah.beras)} / {angka(fitrah.uangSo)} So'</div>
              <div><div className="text-xs text-slate-500">Maal</div>{rupiah(maal.total)}</div>
            </div>
            {!fitrah.cocok && <Peringatan>Pembulatan pembagian ({fitrah.koreksi} So') tidak sama dengan jumlah zakat ({angka(fitrah.total)} So').</Peringatan>}
          </Link>
        ))}
      </div>
    </>
  );
}
