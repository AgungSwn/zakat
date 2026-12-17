import Link from "next/link";
import { sql } from "@/lib/db";
import { ringkasanDesa, type Periode } from "@/lib/data";
import { angka, rupiah } from "@/lib/hitung";
import { Stat, Status, statusLk, Peringatan } from "@/components/ui";

type K = { id: number; nama: string };
const Nama = ({ path, k }: { path: string; k: K }) => <Link href={`${path}?k=${k.id}`} className="font-medium text-tosca-800 hover:underline">{k.nama}</Link>;
const Petunjuk = () => <p className="text-xs text-slate-500 px-1 print:hidden">Klik nama kelompok untuk melihat datanya.</p>;

/** Rekap muzaki sedesa: per kelompok, hanya titip + ikror yang dihitung zakatnya. */
export async function RekapMuzakiSedesa({ p, desa, ks }: { p: Periode; desa: K; ks: K[] }) {
  const r = (await sql`SELECT kelompok_id,
      count(*)::int AS n,
      count(*) FILTER (WHERE status_bayar='daftar')::int AS daftar,
      count(*) FILTER (WHERE status_bayar='titip')::int AS titip,
      count(*) FILTER (WHERE status_bayar='ikror')::int AS ikror,
      count(*) FILTER (WHERE kategori='jamaah')::int AS jm,
      count(*) FILTER (WHERE kategori<>'jamaah')::int AS sp,
      COALESCE(sum(jumlah_so) FILTER (WHERE status_bayar<>'daftar' AND bentuk='beras'),0)::float AS beras,
      COALESCE(sum(jumlah_so) FILTER (WHERE status_bayar<>'daftar' AND bentuk='uang'),0)::float AS uang_so,
      COALESCE(sum(nominal_uang) FILTER (WHERE status_bayar<>'daftar'),0)::float AS uang
    FROM muzaki m JOIN kelompok k ON k.id=m.kelompok_id WHERE m.periode_id=${p.id} AND k.desa_id=${desa.id} GROUP BY kelompok_id`) as Record<string, number>[];
  const kol = ["n", "jm", "sp", "daftar", "titip", "ikror", "beras", "uang_so", "uang"] as const;
  const baris = ks.map((k) => ({ k, v: r.find((x) => x.kelompok_id === k.id) ?? Object.fromEntries(kol.map((c) => [c, 0])) }));
  const tot = Object.fromEntries(kol.map((c) => [c, baris.reduce((a, b) => a + Number(b.v[c]), 0)])) as Record<(typeof kol)[number], number>;
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat ikon="orang" aksen="tosca" label="Muzaki sedesa" nilai={angka(tot.n)} sub={`JM ${angka(tot.jm)} · SP ${angka(tot.sp)}`} />
        <Stat ikon="tangan" aksen="hijau" label="Sudah titip / ikror" nilai={angka(tot.titip + tot.ikror)} sub={`${angka(tot.daftar)} masih daftar`} />
        <Stat ikon="beras" aksen="emas" label="Fitrah beras" nilai={`${angka(tot.beras)} So'`} />
        <Stat ikon="koin" aksen="biru" label="Fitrah uang" nilai={rupiah(tot.uang)} sub={`${angka(tot.uang_so)} So'`} />
      </div>
      <div className="kartu !p-0 overflow-x-auto">
        <table className="tabel tabel-ringkas tabel-angka">
          <thead><tr><th>No</th><th>Kelompok</th><th className="num">Muzaki</th><th className="num">JM</th><th className="num">SP</th><th className="num">Daftar</th><th className="num">Titip</th><th className="num">Ikror</th><th className="num">Beras (So')</th><th className="num">Uang (So')</th><th className="num">Uang (Rp)</th></tr></thead>
          <tbody>
            {baris.map(({ k, v }, i) => (
              <tr key={k.id}><td className="text-slate-500">{i + 1}</td><td><Nama path="/muzaki" k={k} /></td>
                {kol.map((c) => <td key={c} className={`num ${c === "n" ? "font-semibold" : ""}`}>{c === "uang" ? rupiah(Number(v[c])) : angka(Number(v[c]))}</td>)}</tr>
            ))}
            <tr className="font-semibold bg-tosca-50"><td colSpan={2}>Jumlah sedesa</td>{kol.map((c) => <td key={c} className="num">{c === "uang" ? rupiah(tot[c]) : angka(tot[c])}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <Petunjuk />
      <Peringatan jenis="hijau">Zakat beras dan uang hanya menghitung muzaki berstatus Titip atau Ikror.</Peringatan>
    </>
  );
}

/** Rekap mustahiq sedesa: hak fitrah mustahiq vs yang sudah dibagi, dan penyerahan. */
export async function RekapMustahiqSedesa({ p, desa }: { p: Periode; desa: K }) {
  const D = await ringkasanDesa(p, desa.id);
  const r = (await sql`SELECT m.kelompok_id, count(*)::int AS n, COALESCE(sum(m.bagian_fitrah_so),0)::float AS so, count(*) FILTER (WHERE m.diserahkan)::int AS sudah
    FROM mustahiq m JOIN kelompok k ON k.id=m.kelompok_id WHERE m.periode_id=${p.id} AND k.desa_id=${desa.id} GROUP BY m.kelompok_id`) as { kelompok_id: number; n: number; so: number; sudah: number }[];
  const baris = D.kel.map((x) => {
    const v = r.find((y) => y.kelompok_id === x.k.id) ?? { n: 0, so: 0, sudah: 0 };
    return { k: x.k, hak: x.fitrah.konversi.mustahiq, ...v };
  });
  const s = (f: (b: (typeof baris)[number]) => number) => baris.reduce((a, b) => a + f(b), 0);
  const tot = { n: s((b) => b.n), hak: s((b) => b.hak), so: s((b) => b.so), sudah: s((b) => b.sudah) };
  const pas = (a: number, b: number) => Math.abs(a - b) < 0.001;
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat ikon="orang" aksen="tosca" label="Mustahiq sedesa" nilai={angka(tot.n)} />
        <Stat ikon="beras" aksen="emas" label="Hak mustahiq (fitrah)" nilai={`${angka(tot.hak)} So'`} />
        <Stat ikon="tangan" aksen={pas(tot.so, tot.hak) ? "hijau" : "pink"} label="Sudah dibagi (fitrah)" nilai={`${angka(tot.so)} So'`} sub={pas(tot.so, tot.hak) ? "pas dengan hak" : `selisih ${angka(tot.hak - tot.so)} So'`} />
        <Stat ikon="orang" aksen={tot.sudah === tot.n && tot.n > 0 ? "hijau" : "biru"} label="Sudah diserahkan" nilai={`${angka(tot.sudah)} / ${angka(tot.n)}`} />
      </div>
      <div className="kartu !p-0 overflow-x-auto">
        <table className="tabel tabel-ringkas tabel-angka">
          <thead><tr><th>No</th><th>Kelompok</th><th className="num">Mustahiq</th><th className="num">Hak (So')</th><th className="num">Dibagi (So')</th><th>Cek</th><th className="num">Diserahkan</th></tr></thead>
          <tbody>
            {baris.map((b, i) => (
              <tr key={b.k.id}><td className="text-slate-500">{i + 1}</td><td><Nama path="/mustahiq" k={b.k} /></td>
                <td className="num font-semibold">{angka(b.n)}</td><td className="num">{angka(b.hak)}</td><td className="num">{angka(b.so)}</td>
                <td>{pas(b.so, b.hak) ? <span className="text-hijau-700">✓ pas</span> : <span className="text-amber-700">selisih {angka(b.hak - b.so)}</span>}</td>
                <td className="num">{b.sudah} / {b.n}</td></tr>
            ))}
            <tr className="font-semibold bg-tosca-50"><td colSpan={2}>Jumlah sedesa</td><td className="num">{angka(tot.n)}</td><td className="num">{angka(tot.hak)}</td><td className="num">{angka(tot.so)}</td><td></td><td className="num">{tot.sudah} / {tot.n}</td></tr>
          </tbody>
        </table>
      </div>
      <Petunjuk />
    </>
  );
}

/** Rekap laporan kelompok sedesa: status tiap kelompok dan ringkasan fitrah + maal. */
export async function RekapLaporanSedesa({ p, desa }: { p: Periode; desa: K }) {
  const D = await ringkasanDesa(p, desa.id);
  const s = (f: (x: (typeof D.kel)[number]) => number) => D.kel.reduce((a, x) => a + f(x), 0);
  const selesai = D.kel.filter((x) => x.lk.status === "diterima" || !!x.lk.disetor_pada).length;
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat ikon="dokumen" aksen="tosca" label="Laporan kelompok" nilai={`${selesai} / ${D.kel.length}`} sub="disetor / diterima" />
        <Stat ikon="orang" aksen="biru" label="Muzaki dihitung" nilai={angka(s((x) => x.fitrah.jumlahMuzaki))} />
        <Stat ikon="beras" aksen="emas" label="Zakat fitrah" nilai={`${angka(D.fitrah.total)} So'`} sub={rupiah(s((x) => x.fitrah.uangRp))} />
        <Stat ikon="koin" aksen="hijau" label="Zakat maal kelompok" nilai={rupiah(s((x) => x.maal.total))} sub={D.maalDesa.total ? `+ langsung desa ${rupiah(D.maalDesa.total)}` : undefined} />
      </div>
      <div className="kartu !p-0 overflow-x-auto">
        <table className="tabel tabel-ringkas tabel-angka">
          <thead><tr><th>No</th><th>Kelompok</th><th>Status</th><th className="num">Muzaki</th><th className="num">Beras (So')</th><th className="num">Uang (So')</th><th className="num">Uang (Rp)</th><th className="num">Maal (Rp)</th></tr></thead>
          <tbody>
            {D.kel.map((x, i) => (
              <tr key={x.k.id}><td className="text-slate-500">{i + 1}</td><td><Nama path="/laporan" k={x.k} /></td><td><Status s={statusLk(x.lk)} /></td>
                <td className="num">{angka(x.fitrah.jumlahMuzaki)}</td><td className="num">{angka(x.fitrah.beras)}</td><td className="num">{angka(x.fitrah.uangSo)}</td>
                <td className="num">{rupiah(x.fitrah.uangRp)}</td><td className="num font-semibold">{rupiah(x.maal.total)}</td></tr>
            ))}
            <tr className="font-semibold bg-tosca-50"><td colSpan={3}>Jumlah sedesa</td><td className="num">{angka(s((x) => x.fitrah.jumlahMuzaki))}</td><td className="num">{angka(s((x) => x.fitrah.beras))}</td><td className="num">{angka(s((x) => x.fitrah.uangSo))}</td><td className="num">{rupiah(s((x) => x.fitrah.uangRp))}</td><td className="num">{rupiah(s((x) => x.maal.total))}</td></tr>
          </tbody>
        </table>
      </div>
      <Petunjuk />
      <Link href={`/desa?d=${desa.id}`} className="btn-garis inline-block print:hidden">Buka Laporan Desa lengkap</Link>
    </>
  );
}
