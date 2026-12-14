import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { wajibLogin } from "@/lib/auth";
import { periodeAktif, ringkasanDesa, daftarDesa } from "@/lib/data";
import { angka, rupiah, pctLabel, LABEL_BAGIAN, BAGIAN } from "@/lib/hitung";
import { Status, Stat, Peringatan } from "@/components/ui";
import { Cetak } from "@/components/Cetak";

export default async function LaporanDesa({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const u = await wajibLogin("admin_desa", "imam", "admin_daerah");
  if (u.peran === "imam" && u.kelompok_id != null) redirect("/?e=akses");
  const sp = await searchParams;
  const semuaDesa = u.peran === "admin_daerah" ? await daftarDesa() : [];
  const desa = u.peran === "admin_daerah" ? (semuaDesa.find((d) => String(d.id) === sp.d) ?? semuaDesa[0]) : { id: u.desa_id!, nama: u.nama_desa!, nama_ki_desa: null as string | null };
  if (u.peran !== "admin_daerah") desa.nama_ki_desa = ((await sql`SELECT nama_ki_desa FROM desa WHERE id=${desa.id}`)[0]?.nama_ki_desa as string) ?? null;
  const p = await periodeAktif();
  const D = await ringkasanDesa(p, desa.id);
  const mustahiq = (await sql`SELECT m.nama, m.kategori, m.bagian_maal_rp, k.nama AS kelompok FROM mustahiq m JOIN kelompok k ON k.id = m.kelompok_id
     WHERE m.periode_id=${p.id} AND k.desa_id=${desa.id} ORDER BY k.urutan, m.id`) as { nama: string; kategori: number; bagian_maal_rp: string; kelompok: string }[];
  const dibagi = mustahiq.reduce((a, m) => a + Number(m.bagian_maal_rp), 0);
  const belum = D.kel.filter((x) => x.lk.status !== "diterima");
  const semuaMaal = [
    ...D.kel.flatMap((x) => x.maal.baris.map((r) => ({ ...r, kel: x.k.nama }))),
    ...D.maalDesa.baris.map((r) => ({ ...r, kel: "Langsung desa" })),
  ];
  const setorDaerah = { sb: D.fitrah.sbRp + D.maal.sb, mustahiq: D.maal.mustahiq, amil: D.fitrah.amilDaerahRp + D.maal.amilDaerah };
  const totalSetor = setorDaerah.sb + setorDaerah.mustahiq + setorDaerah.amil;
  return (
    <>
      <div className="flex justify-between items-center"><h1 className="judul">Laporan Desa {desa.nama} {p.tahun}</h1><Cetak /></div>
      {semuaDesa.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 print:hidden">
          {semuaDesa.map((d) => <a key={d.id} href={`/desa?d=${d.id}`} className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm border ${d.id === desa.id ? "bg-hijau-700 text-white border-hijau-700" : "bg-white border-tosca-200 text-tosca-800"}`}>{d.nama}</a>)}
        </div>
      )}
      {D.kel.length === 0 && <Peringatan>Desa ini belum punya kelompok / belum ada data.</Peringatan>}
      {belum.length > 0 && <Peringatan>Belum diterima desa: {belum.map((x) => x.k.nama).join(", ")}. Angka masih bisa berubah.</Peringatan>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Zakat fitrah" nilai={`${angka(D.fitrah.total)} So'`} sub={`${angka(D.fitrah.jm)} JM · ${angka(D.fitrah.sp)} SP`} />
        <Stat label="Zakat maal" nilai={rupiah(D.maal.total)} />
        <Stat label="Setor ke daerah" nilai={rupiah(totalSetor)} />
        <Stat label="Bagian amil desa" nilai={rupiah(D.amilDesaPool)} />
      </div>

      <section className="kartu space-y-2">
        <h2 className="font-semibold text-tosca-800">Zakat Fitrah per Kelompok</h2>
        <div className="overflow-x-auto"><table className="tabel">
          <thead><tr><th>Kelompok</th><th>Status</th><th className="num">Jumlah</th><th className="num">JM</th><th className="num">SP</th><th className="num">SB Daerah</th><th className="num">Rp</th><th className="num">Mustahiq</th><th className="num">Amil Kel</th><th className="num">Amil Desa</th><th className="num">Rp</th><th className="num">Amil Daerah</th><th className="num">Rp</th></tr></thead>
          <tbody>
            {D.kel.map(({ k, lk, fitrah: F }) => (
              <tr key={k.id}><td>{k.nama}</td><td><Status s={lk.status} /></td><td className="num">{angka(F.total)}</td><td className="num">{F.jamaah}</td><td className="num">{F.simpatisan}</td>
                <td className="num">{F.konversi.sb}</td><td className="num">{rupiah(F.rp.sb)}</td><td className="num">{F.konversi.mustahiq}</td><td className="num">{F.konversi.amilKel}</td>
                <td className="num">{F.konversi.amilDesa}</td><td className="num">{rupiah(F.rp.amilDesa)}</td><td className="num">{F.konversi.amilDaerah}</td><td className="num">{rupiah(F.rp.amilDaerah)}</td></tr>
            ))}
            <tr className="font-semibold bg-tosca-50"><td colSpan={2}>Jumlah</td><td className="num">{angka(D.fitrah.total)}</td><td className="num">{angka(D.fitrah.jm)}</td><td className="num">{angka(D.fitrah.sp)}</td>
              <td className="num">{D.fitrah.sbSo}</td><td className="num">{rupiah(D.fitrah.sbRp)}</td><td className="num">{D.fitrah.mustahiqSo}</td><td className="num">{D.fitrah.amilKelSo}</td>
              <td className="num">{D.fitrah.amilDesaSo}</td><td className="num">{rupiah(D.fitrah.amilDesaRp)}</td><td className="num">{D.fitrah.amilDaerahSo}</td><td className="num">{rupiah(D.fitrah.amilDaerahRp)}</td></tr>
          </tbody>
        </table></div>
      </section>

      <section className="kartu space-y-2">
        <h2 className="font-semibold text-tosca-800">Zakat Maal, Tijaroh, Zuru' dan Ternak</h2>
        <div className="overflow-x-auto"><table className="tabel">
          <thead><tr><th>Nama</th><th>Kelompok</th><th>Jenis</th><th className="num">Jumlah</th>{BAGIAN.map((b) => <th key={b} className="num">{LABEL_BAGIAN[b]}</th>)}</tr></thead>
          <tbody>
            {semuaMaal.map((r) => <tr key={r.id}><td>{r.nama_muzaki}</td><td>{r.kel}</td><td className="capitalize">{r.jenis}</td><td className="num">{rupiah(r.jumlah)}</td>{BAGIAN.map((b) => <td key={b} className="num">{rupiah(r.bagian[b])}</td>)}</tr>)}
            <tr className="font-semibold bg-tosca-50"><td colSpan={3}>Jumlah</td><td className="num">{rupiah(D.maal.total)}</td>{BAGIAN.map((b) => <td key={b} className="num">{rupiah(D.maal[b])}</td>)}</tr>
          </tbody>
        </table></div>
        <p className="text-xs text-slate-500">Maal langsung ke desa dibagi {pctLabel(Number(p.desa_pct_sb_daerah))} SB · {pctLabel(Number(p.desa_pct_mustahiq))} mustahiq · {pctLabel(Number(p.desa_pct_amil_desa))} amil desa · {pctLabel(Number(p.desa_pct_amil_daerah))} amil daerah.</p>
      </section>

      <section className="kartu space-y-2">
        <h2 className="font-semibold text-tosca-800">Jumlah yang disetorkan ke daerah</h2>
        <table className="tabel">
          <thead><tr><th>Bagian</th><th className="num">Fitrah</th><th className="num">Maal</th><th className="num">Total</th></tr></thead>
          <tbody>
            <tr><td>SB Daerah ({D.fitrah.sbSo} So')</td><td className="num">{rupiah(D.fitrah.sbRp)}</td><td className="num">{rupiah(D.maal.sb)}</td><td className="num">{rupiah(setorDaerah.sb)}</td></tr>
            <tr><td>Mustahiq Maal 45%</td><td className="num">-</td><td className="num">{rupiah(D.maal.mustahiq)}</td><td className="num">{rupiah(setorDaerah.mustahiq)}</td></tr>
            <tr><td>Amil Daerah ({D.fitrah.amilDaerahSo} So')</td><td className="num">{rupiah(D.fitrah.amilDaerahRp)}</td><td className="num">{rupiah(D.maal.amilDaerah)}</td><td className="num">{rupiah(setorDaerah.amil)}</td></tr>
            <tr className="font-semibold bg-tosca-50"><td>Total</td><td className="num">{rupiah(D.fitrah.sbRp + D.fitrah.amilDaerahRp)}</td><td className="num">{rupiah(D.maal.sb + D.maal.mustahiq + D.maal.amilDaerah)}</td><td className="num">{rupiah(totalSetor)}</td></tr>
          </tbody>
        </table>
        <div className="hidden print:grid grid-cols-2 text-center text-sm pt-10"><div>KI Desa<br /><br /><br />( {desa.nama_ki_desa ?? "………………"} )</div><div>Amil Daerah<br /><br /><br />( ……………… )</div></div>
      </section>

      <section className="kartu space-y-2">
        <h2 className="font-semibold text-tosca-800">Pembagian ke mustahiq</h2>
        <Peringatan jenis={dibagi === D.maal.mustahiq ? "hijau" : "kuning"}>Hak mustahiq maal 45%: <b>{rupiah(D.maal.mustahiq)}</b>. Sudah dibagikan ke {mustahiq.length} mustahiq: <b>{rupiah(dibagi)}</b>. Sisa: <b>{rupiah(D.maal.mustahiq - dibagi)}</b>.</Peringatan>
        <div className="overflow-x-auto"><table className="tabel">
          <thead><tr><th>Nama</th><th>Kelompok</th><th className="num">Kategori</th><th className="num">Jumlah</th></tr></thead>
          <tbody>{mustahiq.map((m, i) => <tr key={i}><td>{m.nama}</td><td>{m.kelompok}</td><td className="num">{m.kategori}</td><td className="num">{rupiah(Number(m.bagian_maal_rp))}</td></tr>)}</tbody>
        </table></div>
      </section>
    </>
  );
}
