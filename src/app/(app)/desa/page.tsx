import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, catatLog } from "@/lib/auth";
import { periodeAktif, ringkasanDesa, daftarDesa, setoranDesa, daftarAmil } from "@/lib/data";
import { PilihAmil } from "@/components/PilihAmil";
import { angka, rupiah, pctLabel, hurufJudul, LABEL_BAGIAN, BAGIAN, waktu } from "@/lib/hitung";
import { Status, Stat, Peringatan, statusLk } from "@/components/ui";
import { Cetak } from "@/components/Cetak";
import { CetakBagian } from "@/components/CetakBagian";

/** Hitung setoran desa ke daerah dan syaratnya. */
async function hitungSetoran(desaId: number) {
  const p = await periodeAktif();
  const D = await ringkasanDesa(p, desaId);
  const rincian = { sb: D.fitrah.sbRp + D.maal.sb, mustahiq: D.maal.mustahiq, amil: D.fitrah.amilDaerahRp + D.maal.amilDaerah };
  const jumlah = rincian.sb + rincian.mustahiq + rincian.amil;
  const belum = D.kel.filter((x) => x.lk.status !== "diterima");
  const syarat = [
    { ok: D.kel.length > 0 && belum.length === 0, teks: belum.length ? `Semua laporan kelompok diterima desa (belum: ${belum.map((x) => x.k.nama).join(", ")})` : "Semua laporan kelompok diterima desa" },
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
  const nama = hurufJudul(String(f.get("nama") ?? "")) || null;
  if ((aksi === "setor" || aksi === "terima") && !nama) throw new Error("Nama wajib diisi");
  if (aksi === "setor" && u.peran === "admin_desa" && !ada && siap)
    await sql`INSERT INTO setoran_desa (periode_id, desa_id, jumlah, rincian, disetor_oleh, nama_penyerah) VALUES (${p.id}, ${desaId}, ${jumlah}, ${JSON.stringify(rincian)}, ${u.id}, ${nama})`;
  else if (aksi === "batal" && u.peran === "admin_desa" && ada?.status === "disetor")
    await sql`DELETE FROM setoran_desa WHERE id=${ada.id}`;
  else if (aksi === "terima" && u.peran === "admin_daerah" && ada?.status === "disetor")
    await sql`UPDATE setoran_desa SET status='diterima', diterima_oleh=${u.id}, diterima_pada=now(), catatan=${catatan}, nama_penerima=${nama} WHERE id=${ada.id}`;
  else if (aksi === "kembalikan" && u.peran === "admin_daerah" && ada)
    await sql`DELETE FROM setoran_desa WHERE id=${ada.id}`;
  else throw new Error("Aksi tidak diizinkan");
  await catatLog(u, `setoran_${aksi}`, { desaId, jumlah, catatan });
  revalidatePath("/", "layout");
}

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
  const [amilDesa, amilDaerah] = await Promise.all([daftarAmil("desa", desa.id), daftarAmil("daerah")]);
  const mustahiq = (await sql`SELECT m.nama, m.kategori, m.bagian_fitrah_so, m.diserahkan, to_char(m.diserahkan_pada, 'YYYY-MM-DD') AS diserahkan_pada, k.nama AS kelompok FROM mustahiq m JOIN kelompok k ON k.id = m.kelompok_id
     WHERE m.periode_id=${p.id} AND k.desa_id=${desa.id} ORDER BY k.urutan, m.id`) as { nama: string; kategori: number; bagian_fitrah_so: string; kelompok: string; diserahkan: boolean; diserahkan_pada: string | null }[];
  const belum = D.kel.filter((x) => x.lk.status !== "diterima");
  const semuaMaal = [
    ...D.kel.flatMap((x) => x.maal.baris.map((r) => ({ ...r, kel: x.k.nama }))),
    ...D.maalDesa.baris.map((r) => ({ ...r, kel: "Langsung desa" })),
  ];
  const setorDaerah = { sb: D.fitrah.sbRp + D.maal.sb, mustahiq: D.maal.mustahiq, amil: D.fitrah.amilDaerahRp + D.maal.amilDaerah };
  const totalSetor = setorDaerah.sb + setorDaerah.mustahiq + setorDaerah.amil;
  // Rincian setoran per bagian, bisa dibuka per kelompok
  const pctGabung = (a: unknown, b: unknown) => (Number(a) === Number(b) ? [pctLabel(Number(a))] : [pctLabel(Number(a)), `desa ${pctLabel(Number(b))}`]);
  const langsung = D.maalDesa.total > 0;
  const rincianSetor = [
    { kunci: "sb", label: "SB Daerah", pct: pctGabung(p.pct_sb_daerah, p.desa_pct_sb_daerah), so: D.fitrah.sbSo as number | null, fitrah: D.fitrah.sbRp as number | null, maal: D.maal.sb,
      rinci: [...D.kel.map((x) => ({ asal: x.k.nama, so: x.fitrah.konversi.sb as number | null, fitrah: x.fitrah.rp.sb as number | null, maal: x.maal.sum.sb })),
        ...(langsung ? [{ asal: "Maal langsung desa", so: null, fitrah: null, maal: D.maalDesa.sum.sb }] : [])] },
    { kunci: "mus", label: "Mustahiq Maal", pct: pctGabung(p.pct_mustahiq, p.desa_pct_mustahiq), so: null, fitrah: null, maal: D.maal.mustahiq,
      rinci: [...D.kel.map((x) => ({ asal: x.k.nama, so: null, fitrah: null, maal: x.maal.sum.mustahiq })),
        ...(langsung ? [{ asal: "Maal langsung desa", so: null, fitrah: null, maal: D.maalDesa.sum.mustahiq }] : [])] },
    { kunci: "amil", label: "Amil Daerah", pct: pctGabung(p.pct_amil_daerah, p.desa_pct_amil_daerah), so: D.fitrah.amilDaerahSo as number | null, fitrah: D.fitrah.amilDaerahRp as number | null, maal: D.maal.amilDaerah,
      rinci: [...D.kel.map((x) => ({ asal: x.k.nama, so: x.fitrah.konversi.amilDaerah as number | null, fitrah: x.fitrah.rp.amilDaerah as number | null, maal: x.maal.sum.amilDaerah })),
        ...(langsung ? [{ asal: "Maal langsung desa", so: null, fitrah: null, maal: D.maalDesa.sum.amilDaerah }] : [])] },
  ];
  return (
    <>
      <div className="flex justify-between items-center gap-2"><div><h1 className="judul">Laporan Desa {desa.nama} {p.tahun}</h1>
        <div className="mt-1"><span className={`lencana ${setoran?.status === "diterima" ? "bg-hijau-800 text-emas-300" : setoran ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
          {setoran?.status === "diterima" ? `✓ Setoran telah diterima daerah · ${waktu(setoran.diterima_pada)}` : setoran ? `Disetor ${waktu(setoran.disetor_pada)}, menunggu daerah` : "Belum setor ke daerah"}</span></div></div><Cetak /></div>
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
              <tr key={k.id}><td>{k.nama}</td><td><Status s={statusLk(lk)} /></td><td className="num">{angka(F.total)}</td><td className="num">{F.jamaah}</td><td className="num">{F.simpatisan}</td>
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

      <section id="cetak-setoran" className={`kartu space-y-3 border-l-4 ${setoran?.status === "diterima" ? "border-l-hijau-600" : setoran ? "border-l-amber-400" : "border-l-slate-300"}`}>
        <div className="cetak-saja text-center mb-2">
          <div className="font-bold text-base">SETORAN ZAKAT DESA {desa.nama.toUpperCase()} KE DAERAH MALANG KOTA</div>
          <div className="text-sm">Tahun {p.tahun}</div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-tosca-800">Jumlah yang disetorkan ke daerah</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`lencana ${setoran?.status === "diterima" ? "bg-hijau-800 text-emas-300" : setoran ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
              {setoran?.status === "diterima" ? `✓ Telah diterima daerah · ${waktu(setoran.diterima_pada)}` : setoran ? `Disetor ${waktu(setoran.disetor_pada)}, menunggu daerah` : "Belum disetor"}</span>
            <CetakBagian target="cetak-setoran" />
          </div>
        </div>
        <p className="text-xs text-slate-500 print:hidden">Klik nama bagian untuk melihat rincian per kelompok.</p>
        <div className="rounded-xl border border-tosca-100 overflow-hidden text-sm">
          <div className="baris-setor px-3 py-2 bg-gradient-to-b from-tosca-50 to-tosca-100 text-xs font-semibold uppercase tracking-wide text-hijau-800">
            <div>Bagian</div><div className="text-right">%</div><div className="text-right kol-fm">Fitrah</div><div className="text-right kol-fm">Maal</div><div className="text-right">Total</div></div>
          {rincianSetor.map((r) => (
            <details key={r.kunci} className="group border-t border-tosca-100">
              <summary className="baris-setor px-3 py-2 cursor-pointer list-none hover:bg-emas-300/10 tabular-nums">
                <div className="font-medium text-hijau-900"><span className="inline-block w-4 text-tosca-500 transition group-open:rotate-90 print:hidden">›</span>{r.label}{r.so != null && <span className="text-xs text-slate-500"> · {angka(r.so)} So&apos;</span>}</div>
                <div className="text-right text-tosca-700 font-medium">{r.pct.map((x, i) => <div key={x} className={i ? "text-[11px] text-slate-500 font-normal" : ""}>{x}</div>)}</div>
                <div className="text-right kol-fm">{r.fitrah == null ? "-" : rupiah(r.fitrah)}</div><div className="text-right kol-fm">{rupiah(r.maal)}</div><div className="text-right font-semibold">{rupiah((r.fitrah ?? 0) + r.maal)}</div>
              </summary>
              <div className="px-3 pb-3 pl-7 bg-tosca-50/40">
                <table className="tabel tabel-ringkas !text-xs">
                  <thead><tr><th>Asal</th>{r.so != null && <th className="num">So&apos;</th>}<th className="num">Fitrah</th><th className="num">Maal</th><th className="num">Jumlah</th></tr></thead>
                  <tbody>{r.rinci.map((x) => (
                    <tr key={x.asal}><td>{x.asal}</td>{r.so != null && <td className="num">{x.so == null ? "-" : angka(x.so)}</td>}<td className="num">{x.fitrah == null ? "-" : rupiah(x.fitrah)}</td><td className="num">{rupiah(x.maal)}</td><td className="num font-medium">{rupiah((x.fitrah ?? 0) + x.maal)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            </details>
          ))}
          <div className="baris-setor px-3 py-2 border-t-2 border-emas-400/50 bg-tosca-50 font-semibold tabular-nums">
            <div>Total disetor ke daerah</div><div /><div className="text-right kol-fm">{rupiah(D.fitrah.sbRp + D.fitrah.amilDaerahRp)}</div><div className="text-right kol-fm">{rupiah(D.maal.sb + D.maal.mustahiq + D.maal.amilDaerah)}</div><div className="text-right">{rupiah(totalSetor)}</div></div>
        </div>

        {setoran && <div className="grid sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-800">Yang menyerahkan · Desa {desa.nama}</div>
            <div className="mt-1 font-semibold text-hijau-900">{setoran.nama_penyerah ?? "-"}</div>
            <div className="text-xs text-slate-600">Disetor {rupiah(Number(setoran.jumlah))} · {waktu(setoran.disetor_pada)}</div>
          </div>
          <div className="rounded-xl border border-tosca-200 bg-tosca-50/60 p-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-tosca-800">Yang menerima · Daerah</div>
            {setoran?.status === "diterima" ? <>
              <div className="mt-1 font-semibold text-hijau-900">{setoran.nama_penerima ?? "-"}</div>
              <div className="text-xs text-slate-600">Telah diterima · {waktu(setoran.diterima_pada)}</div>
              {setoran.catatan && <div className="text-xs text-slate-500">Catatan: {setoran.catatan}</div>}
            </> : <div className="mt-1 text-sm text-slate-500">Menunggu diterima daerah</div>}
          </div>
        </div>}
        {setoran && Number(setoran.jumlah) !== S.jumlah && <Peringatan>Angka laporan sekarang {rupiah(S.jumlah)}, berbeda dengan yang disetor ({rupiah(Number(setoran.jumlah))}).</Peringatan>}
        {!setoran && <ul className="text-sm space-y-1 print:hidden">{S.syarat.map((x) => <li key={x.teks} className={x.ok ? "text-hijau-700" : "text-rose-700"}>{x.ok ? "✓" : "✗"} {x.teks}</li>)}</ul>}

        <form action={aksiSetoran} className="flex flex-wrap gap-2 items-end print:hidden">
          <input type="hidden" name="desa_id" value={desa.id} />
          {u.peran === "admin_desa" && !setoran && !p.dikunci && <>
            <PilihAmil label="Nama yang menyerahkan" daftar={amilDesa} tingkat="amil desa" />
            <button name="aksi" value="setor" className="btn-utama" disabled={!S.siap}>Setor {rupiah(S.jumlah)} ke daerah</button></>}
          {u.peran === "admin_desa" && setoran?.status === "disetor" && <button name="aksi" value="batal" className="btn-bahaya">Batalkan setoran</button>}
          {u.peran === "admin_daerah" && setoran?.status === "disetor" && <>
            <PilihAmil label="Nama yang menerima" daftar={amilDaerah} tingkat="amil daerah" />
            <div className="w-56"><label className="label">Catatan (opsional)</label><input name="catatan" className="input" /></div>
            <button name="aksi" value="terima" className="btn-utama">Telah diterima</button></>}
          {u.peran === "admin_daerah" && setoran && <button name="aksi" value="kembalikan" className="btn-bahaya">Kembalikan ke desa</button>}
        </form>

        <div className="cetak-saja pt-8">
          <div className="grid grid-cols-2 text-center text-sm gap-4">
            <div>Yang menyerahkan,<br />Desa {desa.nama}<br /><br /><br />( {setoran?.nama_penyerah ?? "………………"} )<br /><span className="text-xs">{waktu(setoran?.disetor_pada)}</span></div>
            <div>Yang menerima,<br />Daerah Malang Kota<br /><br /><br />( {setoran?.nama_penerima ?? "………………"} )<br /><span className="text-xs">{setoran?.status === "diterima" ? waktu(setoran.diterima_pada) : ""}</span></div>
          </div>
          <div className="text-center text-sm mt-6">Mengetahui, KI Desa<br /><br /><br />( {desa.nama_ki_desa ?? "………………"} )</div>
        </div>
      </section>

      <section className="kartu space-y-2">
        <h2 className="font-semibold text-tosca-800">Pembagian fitrah ke mustahiq</h2>
        <p className="text-sm text-slate-600">Bagian mustahiq zakat maal 45% ({rupiah(D.maal.mustahiq)}) ikut disetor ke daerah dan didistribusikan langsung oleh daerah.</p>
        <div className="overflow-x-auto"><table className="tabel">
          <thead><tr><th>Nama</th><th>Kelompok</th><th className="num">Tanggungan</th><th className="num">Fitrah (So&apos;)</th><th>Diserahkan</th></tr></thead>
          <tbody>{mustahiq.map((m, i) => <tr key={i}><td>{m.nama}</td><td>{m.kelompok}</td><td className="num">{m.kategori}</td><td className="num">{angka(Number(m.bagian_fitrah_so))}</td>
            <td>{m.diserahkan ? <span className="lencana bg-hijau-800 text-emas-300">✓ {m.diserahkan_pada ? new Date(m.diserahkan_pada + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short" }) : ""}</span> : <span className="lencana bg-slate-100 text-slate-500">Belum</span>}</td></tr>)}</tbody>
        </table></div>
      </section>
    </>
  );
}
