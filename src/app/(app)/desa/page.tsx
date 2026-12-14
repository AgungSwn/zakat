import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, catatLog } from "@/lib/auth";
import { periodeAktif, ringkasanDesa, daftarDesa, setoranDesa, cekMustahiqMaal } from "@/lib/data";
import { angka, rupiah, pctLabel, LABEL_BAGIAN, BAGIAN } from "@/lib/hitung";
import { Status, Stat, Peringatan } from "@/components/ui";
import { Cetak } from "@/components/Cetak";

/** Hitung setoran desa ke daerah dan syaratnya. */
async function hitungSetoran(desaId: number) {
  const p = await periodeAktif();
  const D = await ringkasanDesa(p, desaId);
  const rincian = { sb: D.fitrah.sbRp + D.maal.sb, mustahiq: D.maal.mustahiq, amil: D.fitrah.amilDaerahRp + D.maal.amilDaerah };
  const jumlah = rincian.sb + rincian.mustahiq + rincian.amil;
  const maalMus = await cekMustahiqMaal(p, desaId, D.maal.mustahiq);
  const belum = D.kel.filter((x) => x.lk.status !== "diterima");
  const syarat = [
    { ok: D.kel.length > 0 && belum.length === 0, teks: belum.length ? `Semua laporan kelompok diterima desa (belum: ${belum.map((x) => x.k.nama).join(", ")})` : "Semua laporan kelompok diterima desa" },
    { ok: maalMus.pas, teks: `Bagian maal mustahiq dibagi pas: ${rupiah(maalMus.rp)} dari ${rupiah(maalMus.hak)}` },
  ];
  return { p, D, rincian, jumlah, syarat, siap: syarat.every((x) => x.ok) };
}

async function aksiSetoran(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_desa", "admin_daerah");
  const aksi = String(f.get("aksi"));
  const desaId = u.peran === "admin_desa" ? u.desa_id! : Number(f.get("desa_id"));
  const { p, rincian, jumlah, siap } = await hitungSetoran(desaId);
  if (p.dikunci) throw new Error("Periode dikunci");
  const ada = await setoranDesa(p, desaId);
  const catatan = String(f.get("catatan") ?? "").trim() || null;
  if (aksi === "setor" && u.peran === "admin_desa" && !ada && siap)
    await sql`INSERT INTO setoran_desa (periode_id, desa_id, jumlah, rincian, disetor_oleh) VALUES (${p.id}, ${desaId}, ${jumlah}, ${JSON.stringify(rincian)}, ${u.id})`;
  else if (aksi === "batal" && u.peran === "admin_desa" && ada?.status === "disetor")
    await sql`DELETE FROM setoran_desa WHERE id=${ada.id}`;
  else if (aksi === "terima" && u.peran === "admin_daerah" && ada?.status === "disetor")
    await sql`UPDATE setoran_desa SET status='diterima', diterima_oleh=${u.id}, diterima_pada=now(), catatan=${catatan} WHERE id=${ada.id}`;
  else if (aksi === "kembalikan" && u.peran === "admin_daerah" && ada)
    await sql`DELETE FROM setoran_desa WHERE id=${ada.id}`;
  else throw new Error("Aksi tidak diizinkan");
  await catatLog(u, `setoran_${aksi}`, { desaId, jumlah, catatan });
  revalidatePath("/", "layout");
}

const waktu = (t: string | null) => (t ? new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

export default async function LaporanDesa({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const u = await wajibLogin("admin_desa", "imam", "admin_daerah");
  if (u.peran === "imam" && u.kelompok_id != null) redirect("/?e=akses");
  const sp = await searchParams;
  const semuaDesa = u.peran === "admin_daerah" ? await daftarDesa() : [];
  const desa = u.peran === "admin_daerah" ? (semuaDesa.find((d) => String(d.id) === sp.d) ?? semuaDesa[0]) : { id: u.desa_id!, nama: u.nama_desa!, nama_ki_desa: null as string | null };
  if (u.peran !== "admin_daerah") desa.nama_ki_desa = ((await sql`SELECT nama_ki_desa FROM desa WHERE id=${desa.id}`)[0]?.nama_ki_desa as string) ?? null;
  const p = await periodeAktif();
  const D = await ringkasanDesa(p, desa.id);
  const S = await hitungSetoran(desa.id);
  const setoran = await setoranDesa(p, desa.id);
  const mustahiq = (await sql`SELECT m.nama, m.kategori, m.bagian_maal_rp, m.diserahkan, to_char(m.diserahkan_pada, 'YYYY-MM-DD') AS diserahkan_pada, k.nama AS kelompok FROM mustahiq m JOIN kelompok k ON k.id = m.kelompok_id
     WHERE m.periode_id=${p.id} AND k.desa_id=${desa.id} ORDER BY k.urutan, m.id`) as { nama: string; kategori: number; bagian_maal_rp: string; kelompok: string; diserahkan: boolean; diserahkan_pada: string | null }[];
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
        <Stat aksen="tosca" label="Zakat fitrah" nilai={`${angka(D.fitrah.total)} So'`} sub={`${angka(D.fitrah.jm)} JM · ${angka(D.fitrah.sp)} SP`} />
        <Stat aksen="emas" label="Zakat maal" nilai={rupiah(D.maal.total)} />
        <Stat aksen="biru" label="Setor ke daerah" nilai={rupiah(totalSetor)} />
        <Stat aksen="ungu" label="Bagian amil desa" nilai={rupiah(D.amilDesaPool)} />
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

      <section className={`kartu space-y-3 print:hidden border-l-4 ${setoran?.status === "diterima" ? "border-l-hijau-600" : setoran ? "border-l-amber-400" : "border-l-slate-300"}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-tosca-800">Status setoran ke daerah</h2>
          <span className={`lencana ${setoran?.status === "diterima" ? "bg-hijau-800 text-emas-300" : setoran ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
            {setoran?.status === "diterima" ? "Diterima daerah" : setoran ? "Disetor, menunggu daerah" : "Belum disetor"}</span>
        </div>
        {setoran ? (
          <div className="text-sm text-slate-700 space-y-1">
            <div>Disetor <b>{rupiah(Number(setoran.jumlah))}</b> pada {waktu(setoran.disetor_pada)}.{setoran.diterima_pada && <> Diterima daerah {waktu(setoran.diterima_pada)}.</>}</div>
            {setoran.catatan && <div className="text-slate-500">Catatan daerah: {setoran.catatan}</div>}
            {Number(setoran.jumlah) !== S.jumlah && <Peringatan>Angka laporan sekarang {rupiah(S.jumlah)}, berbeda dengan yang disetor.</Peringatan>}
          </div>
        ) : (
          <ul className="text-sm space-y-1">{S.syarat.map((x) => <li key={x.teks} className={x.ok ? "text-hijau-700" : "text-rose-700"}>{x.ok ? "✓" : "✗"} {x.teks}</li>)}</ul>
        )}
        <form action={aksiSetoran} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="desa_id" value={desa.id} />
          {u.peran === "admin_desa" && !setoran && !p.dikunci && <button name="aksi" value="setor" className="btn-utama" disabled={!S.siap}>Setor {rupiah(S.jumlah)} ke daerah</button>}
          {u.peran === "admin_desa" && setoran?.status === "disetor" && <button name="aksi" value="batal" className="btn-bahaya">Batalkan setoran</button>}
          {u.peran === "admin_daerah" && setoran?.status === "disetor" && <>
            <input name="catatan" placeholder="Catatan (opsional)" className="input !w-56" />
            <button name="aksi" value="terima" className="btn-utama">Terima setoran</button></>}
          {u.peran === "admin_daerah" && setoran && <button name="aksi" value="kembalikan" className="btn-bahaya">Kembalikan ke desa</button>}
        </form>
      </section>

      <section className="kartu space-y-2">
        <h2 className="font-semibold text-tosca-800">Pembagian ke mustahiq</h2>
        <Peringatan jenis={dibagi === D.maal.mustahiq ? "hijau" : "kuning"}>Hak mustahiq maal 45%: <b>{rupiah(D.maal.mustahiq)}</b>. Sudah dibagikan ke {mustahiq.length} mustahiq: <b>{rupiah(dibagi)}</b>. Sisa: <b>{rupiah(D.maal.mustahiq - dibagi)}</b>.</Peringatan>
        <div className="overflow-x-auto"><table className="tabel">
          <thead><tr><th>Nama</th><th>Kelompok</th><th className="num">Kategori</th><th className="num">Jumlah</th><th>Diserahkan</th></tr></thead>
          <tbody>{mustahiq.map((m, i) => <tr key={i}><td>{m.nama}</td><td>{m.kelompok}</td><td className="num">{m.kategori}</td><td className="num">{rupiah(Number(m.bagian_maal_rp))}</td>
            <td>{m.diserahkan ? <span className="lencana bg-hijau-800 text-emas-300">✓ {m.diserahkan_pada ? new Date(m.diserahkan_pada + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short" }) : ""}</span> : <span className="lencana bg-slate-100 text-slate-500">Belum</span>}</td></tr>)}</tbody>
        </table></div>
      </section>
    </>
  );
}
