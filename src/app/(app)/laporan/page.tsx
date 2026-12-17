import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, lingkupKelompok, bolehLihatKelompok, catatLog } from "@/lib/auth";
import { periodeAktif, pilihKelompok, ringkasanKelompok, bolehUbah, cekMustahiqFitrah, setoranDesa, daftarAmil, dapukanAmil } from "@/lib/data";
import { KotakPIC } from "@/components/KotakPIC";
import { Ttd } from "@/components/Ttd";
import { PilihAmil } from "@/components/PilihAmil";
import { angka, rupiah, pctLabel, hurufJudul, titik, waktu, BAGIAN, LABEL_BAGIAN } from "@/lib/hitung";
import { RekapLaporanSedesa } from "@/components/RekapSedesa";
import { modeRekapDesa } from "@/lib/rekapDesa";
import { PilihKelompok, Peringatan, Status, statusLk } from "@/components/ui";
import { Cetak } from "@/components/Cetak";

const KOLOM_KV = { sb: "kv_sb_daerah", mustahiq: "kv_mustahiq", amilKel: "kv_amil_kelompok", amilDesa: "kv_amil_desa", amilDaerah: "kv_amil_daerah" } as const;

/** Nominal minimum uang / So' wajib ditetapkan kelompok; muzaki uang tidak boleh di bawahnya. */
async function cekNominal(periodeId: number, kid: number, minimal: number | null) {
  const r = minimal ? await sql`SELECT count(*)::int AS n FROM muzaki WHERE periode_id=${periodeId} AND kelompok_id=${kid}
    AND status_bayar<>'daftar' AND bentuk='uang' AND COALESCE(nominal_uang,0) < ${minimal}` : [{ n: 0 }];
  const kurang = Number(r[0].n);
  return { minimal, kurang, pas: !!minimal && kurang === 0 };
}

const num = (v: FormDataEntryValue | null) => { const s = String(v ?? "").replace(/[^\d]/g, ""); return s === "" ? null : Number(s); };

async function simpanPembulatan(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok");
  const p = await periodeAktif();
  const { lk } = await ringkasanKelompok(p, { id: kid, kode: "", nama: "" });
  if (!(await bolehLihatKelompok(u, kid)) || !bolehUbah(u, p, lk)) throw new Error("Tidak berhak");
  const v = Object.fromEntries(Object.entries(KOLOM_KV).map(([b, c]) => [c, num(f.get(b))]));
  await sql`UPDATE laporan_kelompok SET kv_sb_daerah=${v.kv_sb_daerah}, kv_mustahiq=${v.kv_mustahiq}, kv_amil_kelompok=${v.kv_amil_kelompok},
    kv_amil_desa=${v.kv_amil_desa}, kv_amil_daerah=${v.kv_amil_daerah},
    harga_jual_per_so=${num(f.get("harga_jual_per_so")) ?? lk.harga_jual_per_so},
    uang_per_so=${num(f.get("uang_per_so")) || null},
    rp_sb_daerah=${num(f.get("rp_sb"))}, rp_amil_desa=${num(f.get("rp_amil_desa"))}, rp_amil_daerah=${num(f.get("rp_amil_daerah"))}
    WHERE id=${lk.id}`;
  await catatLog(u, "ubah_pembulatan", { kid, ...v });
  revalidatePath("/laporan");
}

async function pakaiOtomatis(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok");
  const p = await periodeAktif();
  const { lk } = await ringkasanKelompok(p, { id: kid, kode: "", nama: "" });
  if (!(await bolehLihatKelompok(u, kid)) || !bolehUbah(u, p, lk)) throw new Error("Tidak berhak");
  await sql`UPDATE laporan_kelompok SET kv_sb_daerah=NULL, kv_mustahiq=NULL, kv_amil_kelompok=NULL, kv_amil_desa=NULL, kv_amil_daerah=NULL,
    rp_sb_daerah=NULL, rp_amil_desa=NULL, rp_amil_daerah=NULL WHERE id=${lk.id}`;
  await catatLog(u, "pembulatan_otomatis", { kid });
  revalidatePath("/laporan");
}

async function ubahStatus(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const aksi = String(f.get("aksi"));
  const u = await wajibLogin();
  const p = await periodeAktif();
  if (p.dikunci || !(await bolehLihatKelompok(u, kid))) throw new Error("Tidak berhak");
  const { lk, fitrah } = await ringkasanKelompok(p, { id: kid, kode: "", nama: "" });
  const catatan = String(f.get("catatan") ?? "").trim() || null;
  // bagian fitrah mustahiq wajib pas sebelum diajukan / disetujui
  const mus = await cekMustahiqFitrah(p, kid, fitrah.konversi.mustahiq);
  const desaId = Number((await sql`SELECT desa_id FROM kelompok WHERE id=${kid}`)[0].desa_id);
  const sudahSetor = !!(await setoranDesa(p, desaId));
  const nom = await cekNominal(p.id, kid, lk.uang_per_so);
  const boleh =
    (aksi === "ajukan" && ["kelompok", "admin_desa"].includes(u.peran) && lk.status === "draft" && fitrah.cocok && mus.pas && nom.pas) ||
    (aksi === "setujui" && u.peran === "imam" && lk.status === "diajukan" && mus.pas) ||
    (aksi === "kembalikan" && ((u.peran === "imam" && lk.status === "diajukan") || (u.peran === "admin_desa" && lk.status !== "draft" && !sudahSetor))) ||
    (aksi === "setor" && ["kelompok", "admin_desa"].includes(u.peran) && lk.status === "disetujui" && !lk.disetor_pada) ||
    (aksi === "batal_setor" && ["kelompok", "admin_desa"].includes(u.peran) && lk.status === "disetujui" && !!lk.disetor_pada) ||
    (aksi === "terima" && u.peran === "admin_desa" && lk.status === "disetujui" && !!lk.disetor_pada);
  if (!boleh) throw new Error("Aksi tidak diizinkan");
  const nama = hurufJudul(String(f.get("nama") ?? "")) || null;
  if ((aksi === "setor" || aksi === "terima") && !nama) throw new Error("Nama wajib diisi");
  if (aksi === "setor") await sql`UPDATE laporan_kelompok SET disetor_pada=now(), nama_penyerah=${nama} WHERE id=${lk.id}`;
  if (aksi === "batal_setor") await sql`UPDATE laporan_kelompok SET disetor_pada=NULL, nama_penyerah=NULL WHERE id=${lk.id}`;
  if (aksi === "ajukan") await sql`UPDATE laporan_kelompok SET status='diajukan', diajukan_pada=now(), catatan=NULL WHERE id=${lk.id}`;
  if (aksi === "setujui") await sql`UPDATE laporan_kelompok SET status='disetujui', disetujui_oleh=${u.id}, disetujui_pada=now() WHERE id=${lk.id}`;
  if (aksi === "terima") await sql`UPDATE laporan_kelompok SET status='diterima', diterima_oleh=${u.id}, diterima_pada=now(), nama_penerima=${nama} WHERE id=${lk.id}`;
  if (aksi === "kembalikan") await sql`UPDATE laporan_kelompok SET status='draft', catatan=${catatan}, disetor_pada=NULL, nama_penyerah=NULL, nama_penerima=NULL WHERE id=${lk.id}`;
  await catatLog(u, `laporan_${aksi}`, { kid, catatan, nama });
  revalidatePath("/", "layout");
}

export default async function LaporanKelompok({ searchParams }: { searchParams: Promise<{ d?: string; k?: string }> }) {
  const u = await wajibLogin();
  const sp = await searchParams;
  const p = await periodeAktif();
  const { ks, dipilih, desas, desaDipilih } = await pilihKelompok(lingkupKelompok(u), sp.k, sp.d);
  const R = modeRekapDesa(u, sp.k, desas, desaDipilih);
  if (R.rekap) return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Rekap Laporan Kelompok Sedesa · Desa {R.desaAktif!.nama} {p.tahun}</h1><Cetak /></div>
      <PilihKelompok ks={ks} path="/laporan" desas={R.pilDesa} desaDipilih={R.desaAktif} />
      <RekapLaporanSedesa p={p} desa={R.desaAktif!} />
    </>
  );
  if (!dipilih) return <><PilihKelompok ks={ks} path="/laporan" desas={R.pilDesa} desaDipilih={R.desaAktif} /><Peringatan>{desas ? "Desa ini belum punya kelompok." : "Akun belum terhubung ke kelompok."}</Peringatan></>;
  const { lk, fitrah: F, maal: M, pct } = await ringkasanKelompok(p, dipilih);
  const edit = bolehUbah(u, p, lk);
  const mus = await cekMustahiqFitrah(p, dipilih.id, F.konversi.mustahiq);
  const sudahSetor = !!(await setoranDesa(p, dipilih.desa_id));
  const nom = await cekNominal(p.id, dipilih.id, lk.uang_per_so);
  const P = F.putaran;
  const [amilKel, amilDesa, dapPenyerah, dapPenerima] = await Promise.all([daftarAmil("kelompok", dipilih.id), daftarAmil("desa", dipilih.desa_id),
    dapukanAmil("kelompok", dipilih.id, lk.nama_penyerah), dapukanAmil("desa", dipilih.desa_id, lk.nama_penerima)]);
  const setor = {
    sb: { so: F.konversi.sb, fitrah: F.rp.sb, maal: M.sum.sb },
    mustahiq: { so: null, fitrah: 0, maal: M.sum.mustahiq },
    amilDesa: { so: F.konversi.amilDesa, fitrah: F.rp.amilDesa, maal: M.sum.amilDesa },
    amilDaerah: { so: F.konversi.amilDaerah, fitrah: F.rp.amilDaerah, maal: M.sum.amilDaerah },
  };
  const totFitrah = setor.sb.fitrah + setor.amilDesa.fitrah + setor.amilDaerah.fitrah;
  const totMaal = setor.sb.maal + setor.mustahiq.maal + setor.amilDesa.maal + setor.amilDaerah.maal;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h1 className="judul">Laporan Kelompok {dipilih.nama} {p.tahun}</h1><div className="mt-1"><Status s={statusLk(lk)} /></div></div>
        <Cetak />
      </div>
      <div className="print:hidden"><PilihKelompok ks={ks} dipilih={dipilih} path="/laporan" desas={R.pilDesa} desaDipilih={R.desaAktif} /></div>
      {lk.catatan && <Peringatan jenis="merah">Catatan pengembalian: {lk.catatan}</Peringatan>}

      <section className="kartu space-y-3">
        <h2 className="font-semibold text-tosca-800">Pemeriksaan otomatis</h2>
        <ul className="text-sm space-y-1">
          <li>{F.cocok ? "✅" : "⚠️"} Jumlah pembulatan (koreksi) {F.koreksi} So' {F.cocok ? "=" : "≠"} jumlah zakat fitrah {angka(F.total)} So'</li>
          <li>{F.jamaah + F.simpatisan === F.jumlahMuzaki ? "✅" : "⚠️"} Jamaah {F.jamaah} + simpatisan {F.simpatisan} = {F.jumlahMuzaki} muzaki</li>
          <li>{F.total === F.jumlahMuzaki ? "✅" : "ℹ️"} Jumlah So' ({angka(F.total)}) {F.total === F.jumlahMuzaki ? "sama dengan" : "berbeda dari"} jumlah muzaki ({F.jumlahMuzaki})</li>
          <li>{nom.pas ? "✅" : "⚠️"} {!nom.minimal ? "Nominal minimum uang / So' belum ditetapkan kelompok"
            : nom.kurang ? `${nom.kurang} muzaki uang membayar di bawah nominal minimum ${rupiah(nom.minimal)}`
            : `Semua muzaki uang membayar minimal ${rupiah(nom.minimal)} / So'`}</li>
          <li>✅ Persentase pembagian berjumlah {pctLabel(BAGIAN.reduce((a, b) => a + pct[b], 0))}</li>
        </ul>
      </section>

      <section className="kartu space-y-3">
        <h2 className="font-semibold text-tosca-800">Zakat Fitrah</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
          <div>Jumlah muzaki: <b>{F.jumlahMuzaki}</b> ({F.jamaah} JM, {F.simpatisan} SP)</div>
          <div>Tahap I (beras): <b>{angka(F.beras)} So'</b></div>
          <div>Tahap II (uang): <b>{angka(F.uangSo)} So'</b> ({rupiah(F.uangRp)})</div>
          <div>Total: <b>{angka(F.total)} So'</b></div>
        </div>
        <form action={simpanPembulatan} className="overflow-x-auto">
          <input type="hidden" name="kelompok_id" value={dipilih.id} />
          <table className="tabel">
            <thead><tr><th>Bagian</th><th className="num">%</th><th className="num">Tahap I</th><th className="num">Tahap II</th><th className="num">Rekap</th><th className="num">Otomatis</th><th className="num">Konversi (So')</th></tr></thead>
            <tbody>
              {BAGIAN.map((b) => (
                <tr key={b}>
                  <td>{LABEL_BAGIAN[b]}</td><td className="num">{pctLabel(pct[b])}</td>
                  <td className="num">{angka(F.tahap1[b])}</td><td className="num">{angka(F.tahap2[b])}</td><td className="num">{angka(F.rekap[b])}</td>
                  <td className="num text-slate-400">{F.otomatis[b]}</td>
                  <td className="num">{edit
                    ? <input name={b} defaultValue={lk[KOLOM_KV[b]] ?? ""} placeholder={String(F.otomatis[b])} className="input !w-20 text-right isian-manual" />
                    : <b>{F.konversi[b]}</b>}</td>
                </tr>
              ))}
              <tr className="font-semibold bg-tosca-50"><td colSpan={4}>Jumlah</td><td className="num">{angka(F.total)}</td><td></td><td className={`num ${F.cocok ? "" : "text-rose-600"}`}>{F.koreksi}</td></tr>
            </tbody>
          </table>
          {edit && (
            <div className="baris-isian mt-3">
              <div className="lebar-uang"><label className="label whitespace-nowrap">Nominal minimum uang / So'</label><input inputMode="numeric" name="uang_per_so" required defaultValue={titik(lk.uang_per_so)} placeholder="wajib diisi" title="Muzaki yang zakat berupa uang boleh membayar lebih, tetapi tidak boleh kurang dari nominal ini" className="input" /></div>
              <div className="lebar-uang"><label className="label whitespace-nowrap">Harga jual beras akhir / So'</label><input inputMode="numeric" name="harga_jual_per_so" defaultValue={titik(lk.harga_jual_per_so)} className="input" /></div>
              <div className="lebar-uang"><label className="label whitespace-nowrap">SB daerah (opsional)</label><input inputMode="numeric" name="rp_sb" defaultValue={titik(lk.rp_sb_daerah)} placeholder={rupiah(P.rp)} className="input isian-manual" /></div>
              <div className="lebar-uang"><label className="label whitespace-nowrap">amil desa (opsional)</label><input inputMode="numeric" name="rp_amil_desa" defaultValue={titik(lk.rp_amil_desa)} placeholder={rupiah(F.konversi.amilDesa * lk.harga_jual_per_so)} className="input isian-manual" /></div>
              <div className="lebar-uang"><label className="label whitespace-nowrap">amil daerah (opsional)</label><input inputMode="numeric" name="rp_amil_daerah" defaultValue={titik(lk.rp_amil_daerah)} placeholder={rupiah(F.konversi.amilDaerah * lk.harga_jual_per_so)} className="input isian-manual" /></div>
              <div className="w-full flex flex-wrap gap-2 items-center">
                <button className="btn-utama">Simpan pembulatan</button>
                {(F.adaManual || F.rpManual) && <button formAction={pakaiOtomatis} className="btn-garis">Pakai hitungan otomatis</button>}
                <span className="text-xs text-slate-500">Kolom kuning boleh dikosongkan agar dihitung otomatis. Uang SB otomatis mengikuti putaran ikror di bawah; amil desa &amp; daerah = So' × harga jual beras akhir.</span>
              </div>
            </div>
          )}
        </form>

        <div className="space-y-2 pt-2">
          <h3 className="font-semibold text-tosca-800 text-sm">Putaran ikror Sabilillah (SB) daerah</h3>
          <p className="text-xs text-slate-500">Beras diikrorkan dan dibagi. Beras bagian SB dibeli muzaki uang (1 So' per orang, seharga uang yang ia setor), lalu diikrorkan lagi, sampai semua muzaki uang terikrorkan. Sisa beras SB dijual dengan harga jual beras akhir.</p>
          <div className="overflow-x-auto"><table className="tabel">
            <thead><tr><th>Putaran</th><th className="num">Diikrorkan (So')</th><th className="num">SB {pctLabel(pct.sb)} (So')</th><th className="num">Dibeli muzaki uang (So')</th><th className="num">Uang (Rp)</th></tr></thead>
            <tbody>
              {P.daftar.map((r) => (
                <tr key={r.ke}><td>{r.ke === 1 ? "1 · beras muzaki" : `${r.ke} · beras SB dibeli`}</td><td className="num">{angka(r.ikror)}</td><td className="num">{angka(r.sb)}</td>
                  <td className="num">{angka(r.dibeli)}{r.muzaki ? <span className="text-slate-400"> ({r.muzaki} org)</span> : ""}</td><td className="num">{rupiah(r.rp)}</td></tr>
              ))}
              <tr><td>Sisa SB dijual @ {rupiah(P.hargaAkhir)}</td><td></td><td></td><td className="num">{angka(P.sisaJual)}</td><td className="num">{rupiah(P.rpSisa)}</td></tr>
              <tr className="font-semibold bg-tosca-50"><td colSpan={3}>Uang SB (otomatis)</td><td className="num">{F.konversi.sb}</td><td className="num">{rupiah(P.rp)}</td></tr>
            </tbody>
          </table></div>
          {P.kurangSo > 0 && <p className="text-xs text-amber-700">⚠️ Muzaki uang ({angka(P.uangSo)} So&apos;) lebih banyak dari beras SB ({F.konversi.sb} So&apos;), sehingga {angka(P.kurangSo)} So&apos; tidak kebagian beras SB untuk dibeli. Uang SB dihitung dari rata-rata nominal; periksa lalu isi manual bila perlu.</p>}
          {lk.rp_sb_daerah != null && <p className="text-xs text-amber-700">Uang SB yang disetor memakai isian manual {rupiah(Number(lk.rp_sb_daerah))}.</p>}
        </div>
      </section>

      <section className="kartu space-y-2">
        <h2 className="font-semibold text-tosca-800">Zakat Maal, Tijaroh, Zuru' dan Ternak</h2>
        <div className="overflow-x-auto"><table className="tabel">
          <thead><tr><th>Kelompok</th><th className="num">Muzaki</th><th className="num">Jumlah</th>{BAGIAN.map((b) => <th key={b} className="num">{LABEL_BAGIAN[b]}</th>)}</tr></thead>
          <tbody>
            <tr className="font-semibold bg-tosca-50"><td>{dipilih.nama}</td><td className="num">{M.baris.length || "-"}</td><td className="num">{rupiah(M.total)}</td>{BAGIAN.map((b) => <td key={b} className="num">{rupiah(M.sum[b])}</td>)}</tr>
          </tbody>
        </table></div>
        <p className="text-xs text-slate-500 print:hidden">Rincian per muzaki ada di menu <a href={`/maal?k=${dipilih.id}`} className="underline">Zakat Maal</a>.</p>
      </section>

      <section className={`jaga-ttd kartu space-y-2 border-l-4 ${lk.status === "diterima" ? "border-l-hijau-600" : lk.disetor_pada ? "border-l-amber-400" : "border-l-slate-300"}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-tosca-800">Jumlah yang disetorkan ke desa</h2>
          <span className={`lencana ${lk.status === "diterima" ? "bg-hijau-800 text-emas-300" : lk.disetor_pada ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
            {lk.status === "diterima" ? `✓ Telah diterima desa${lk.nama_penerima ? ` · ${lk.nama_penerima}` : ""} · ${waktu(lk.diterima_pada)}` : lk.disetor_pada ? `Disetor ${waktu(lk.disetor_pada)}, menunggu desa` : "Belum disetor"}</span>
        </div>
        <div className="overflow-x-auto"><table className="tabel">
          <thead><tr><th>Bagian</th><th className="num">Fitrah (So')</th><th className="num">Fitrah (Rp)</th><th className="num">Maal (Rp)</th><th className="num">Total</th></tr></thead>
          <tbody>
            {(Object.keys(setor) as (keyof typeof setor)[]).map((b) => (
              <tr key={b}><td>{b === "mustahiq" ? "Mustahiq Maal 45%" : LABEL_BAGIAN[b]}</td><td className="num">{setor[b].so ?? "-"}</td><td className="num">{rupiah(setor[b].fitrah)}</td><td className="num">{rupiah(setor[b].maal)}</td><td className="num font-medium">{rupiah(setor[b].fitrah + setor[b].maal)}</td></tr>
            ))}
            <tr className="font-semibold bg-tosca-50"><td colSpan={2}>Total</td><td className="num">{rupiah(totFitrah)}</td><td className="num">{rupiah(totMaal)}</td><td className="num">{rupiah(totFitrah + totMaal)}</td></tr>
          </tbody>
        </table></div>
        {F.rpManual && <p className="text-xs text-amber-700">Sebagian nilai Rp fitrah diisi manual.</p>}
        {(lk.disetor_pada || lk.status === "diterima") && (
          <div className="grid sm:grid-cols-2 gap-3 print:hidden">
            <KotakPIC jenis="serah" nama={lk.nama_penyerah} jabatan={`Amil Kel. ${dipilih.nama}`} dapukan={dapPenyerah} pada={lk.disetor_pada ?? lk.diterima_pada} />
            <KotakPIC jenis="terima" nama={lk.nama_penerima} jabatan={`Amil Desa ${dipilih.nama_desa}`} dapukan={dapPenerima} pada={lk.status === "diterima" ? lk.diterima_pada : null} menunggu="Menunggu diterima desa" />
          </div>
        )}
        {!p.dikunci && lk.status === "disetujui" && (
          <form action={ubahStatus} className="flex flex-wrap gap-2 items-end print:hidden">
            <input type="hidden" name="kelompok_id" value={dipilih.id} />
            {["kelompok", "admin_desa"].includes(u.peran) && !lk.disetor_pada && <>
              <PilihAmil label="Nama yang menyerahkan" daftar={amilKel} tingkat="amil kelompok" />
              <button name="aksi" value="setor" className="btn-utama">Setor {rupiah(totFitrah + totMaal)} ke desa</button></>}
            {["kelompok", "admin_desa"].includes(u.peran) && lk.disetor_pada && <button name="aksi" value="batal_setor" className="btn-bahaya" formNoValidate>Batalkan setoran</button>}
            {u.peran === "admin_desa" && lk.disetor_pada && <>
              <PilihAmil label="Nama yang menerima" daftar={amilDesa} tingkat="amil desa" />
              <button name="aksi" value="terima" className="btn-utama">Telah diterima</button></>}
          </form>
        )}
        {lk.status !== "disetujui" && lk.status !== "diterima" && <p className="text-xs text-slate-500 print:hidden">Tombol setor ke desa muncul setelah laporan disetujui imam.</p>}
        <div className="ttd hidden print:grid grid-cols-3 gap-4 pt-4">
          <Ttd label="Yang menyerahkan" jabatan="Amil Kelompok" nama={lk.nama_penyerah} dapukan={dapPenyerah} pada={lk.disetor_pada} />
          <Ttd label="Yang menerima" jabatan="Amil Desa" nama={lk.nama_penerima} dapukan={dapPenerima} pada={lk.status === "diterima" ? lk.diterima_pada : null} />
          <Ttd label="Mengetahui" jabatan="KI Kelompok" nama={lk.nama_ki_kelompok} />
        </div>
      </section>

      <section className="kartu space-y-3 print:hidden">
        <h2 className="font-semibold text-tosca-800">Alur persetujuan</h2>
        <ol className="text-sm text-slate-600 flex flex-wrap gap-2">
          {["draft", "diajukan", "disetujui", "disetor", "diterima"].map((s, i) => <li key={s} className="flex items-center gap-2">{i > 0 && "→"}<Status s={s} /></li>)}
        </ol>
        <form action={ubahStatus} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="kelompok_id" value={dipilih.id} />
          {["kelompok", "admin_desa"].includes(u.peran) && lk.status === "draft" && (
            <button name="aksi" value="ajukan" className="btn-utama" disabled={!F.cocok || !mus.pas || !nom.pas}>Ajukan ke imam</button>)}
          {u.peran === "imam" && lk.status === "diajukan" && <button name="aksi" value="setujui" className="btn-utama" disabled={!mus.pas}>Setujui (Mengetahui KI)</button>}
          {((u.peran === "imam" && lk.status === "diajukan") || (u.peran === "admin_desa" && lk.status !== "draft" && !sudahSetor)) && (<>
            <input name="catatan" placeholder="Catatan pengembalian" className="input !w-64" />
            <button name="aksi" value="kembalikan" className="btn-bahaya">Kembalikan ke draft</button></>)}
        </form>
        {lk.status === "draft" && !F.cocok && <p className="text-xs text-rose-600">Perbaiki pembulatan dulu sampai jumlahnya {angka(F.total)} So' sebelum diajukan.</p>}
        {["draft", "diajukan"].includes(lk.status) && !mus.pas && <p className="text-xs text-rose-600">Bagian fitrah mustahiq baru {angka(mus.so)} dari {angka(mus.hak)} So'. <a href={`/mustahiq?k=${dipilih.id}`} className="underline">Lengkapi di halaman Mustahiq</a> sebelum diajukan / disetujui.</p>}
        {lk.status === "draft" && !nom.pas && <p className="text-xs text-rose-600">{!nom.minimal ? "Tetapkan nominal minimum uang / So' dulu" : `Perbaiki ${nom.kurang} muzaki uang yang di bawah ${rupiah(nom.minimal)} di halaman Muzaki`} sebelum diajukan.</p>}
        {sudahSetor && u.peran === "admin_desa" && <p className="text-xs text-slate-500">Desa sudah setor ke daerah, laporan tidak bisa dikembalikan lagi.</p>}
      </section>
    </>
  );
}
