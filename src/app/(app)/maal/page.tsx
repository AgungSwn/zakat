import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, lingkupKelompok, bolehLihatKelompok, catatLog, tingkatDesa } from "@/lib/auth";
import { periodeAktif, pilihKelompok, laporanKelompok, bolehUbah, setoranDesa } from "@/lib/data";
import { InputRibuan } from "@/components/InputRibuan";
import { hitungMaal, persenDariPeriode, persenDesa, rupiah, pctLabel, hurufJudul, BAGIAN, LABEL_BAGIAN, type MaalRow } from "@/lib/hitung";
import { PilihKelompok, Peringatan, Stat } from "@/components/ui";
import { Cetak } from "@/components/Cetak";

const JENIS = [["maal", "Maal"], ["tijaroh", "Tijaroh (dagang)"], ["zuru", "Zuru' (pertanian)"], ["ternak", "Ternak"]];

/** Siapa boleh mengubah. kid null = maal yang diterima langsung desa (desaParam dipakai admin daerah). */
async function izin(kid: number | null, desaParam?: FormDataEntryValue | null) {
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok");
  const p = await periodeAktif();
  if (p.dikunci) throw new Error("Periode dikunci");
  if (kid == null) {
    const desaId = u.peran === "admin_daerah" ? Number(desaParam) : u.peran === "admin_desa" ? u.desa_id : null;
    if (!desaId) throw new Error("Tidak berhak");
    if (u.peran === "admin_desa" && (await setoranDesa(p, desaId))) throw new Error("Desa sudah setor ke daerah");
    return { u, p, desaId };
  }
  if (!(await bolehLihatKelompok(u, kid))) throw new Error("Tidak berhak");
  const lk = await laporanKelompok(p.id, kid);
  if (!bolehUbah(u, p, lk)) throw new Error("Data sudah dikunci");
  const desaId = Number((await sql`SELECT desa_id FROM kelompok WHERE id = ${kid}`)[0].desa_id);
  return { u, p, desaId };
}

async function tambah(f: FormData) {
  "use server";
  const kid = f.get("kelompok_id") ? Number(f.get("kelompok_id")) : null;
  const { u, p, desaId } = await izin(kid, f.get("desa_id"));
  const jumlah = Number(String(f.get("jumlah")).replace(/\D/g, ""));
  const jenis = JENIS.some(([j]) => j === f.get("jenis")) ? String(f.get("jenis")) : "maal";
  const nama = hurufJudul(String(f.get("nama_muzaki") ?? ""));
  if (!nama || !jumlah) return;
  await sql`INSERT INTO zakat_maal (periode_id, kelompok_id, desa_id, nama_muzaki, jenis, jumlah) VALUES (${p.id}, ${kid}, ${desaId}, ${nama}, ${jenis}, ${jumlah})`;
  await catatLog(u, "tambah_maal", { kid, nama, jumlah });
  revalidatePath("/maal");
}

async function hapus(f: FormData) {
  "use server";
  const kid = f.get("kelompok_id") ? Number(f.get("kelompok_id")) : null;
  const { u, p, desaId } = await izin(kid, f.get("desa_id"));
  await sql`DELETE FROM zakat_maal WHERE id = ${Number(f.get("id"))} AND periode_id = ${p.id} AND desa_id = ${desaId} AND kelompok_id IS NOT DISTINCT FROM ${kid}`;
  await catatLog(u, "hapus_maal", { id: f.get("id") });
  revalidatePath("/maal");
}

export default async function HalamanMaal({ searchParams }: { searchParams: Promise<{ d?: string; k?: string }> }) {
  const u = await wajibLogin();
  const sp = await searchParams;
  const p = await periodeAktif();
  const lingkup = lingkupKelompok(u);
  const { ks, dipilih: dk, desas, desaDipilih } = await pilihKelompok(lingkup, sp.k === "desa" || sp.k === "rekap" ? undefined : sp.k, sp.d);
  const daerah = u.peran === "admin_daerah";
  const bolehRekap = tingkatDesa(u) || daerah;
  // Pilihan desa: admin daerah memilih dari semua desa; admin/KI desa hanya desanya sendiri.
  const desaSendiri = !daerah && tingkatDesa(u) && u.desa_id != null ? { id: u.desa_id, nama: u.nama_desa ?? "" } : undefined;
  const pilDesa = desas ?? (desaSendiri ? [desaSendiri] : undefined);
  const desaAktif = desaDipilih ?? desaSendiri;
  const qDesa = daerah && desaDipilih ? `&d=${desaDipilih.id}` : "";
  const tombolLangsung = (aktif: boolean) => bolehRekap && (
    <div className="flex flex-wrap gap-2 print:hidden">
      <a href={`/maal?k=desa${qDesa}`} className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm border ${aktif ? "bg-tosca-500 text-white border-tosca-500" : "bg-white border-tosca-200 text-tosca-800"}`}>Langsung ke Desa</a>
    </div>
  );
  // Klik nama desa (tanpa pilih kelompok) = rekap sedesa; klik kelompok = data kelompok itu.
  if (bolehRekap && (!sp.k || sp.k === "rekap") && desaAktif) {
    return <RekapSedesa p={p} desa={desaAktif} ks={ks} pilih={<div className="space-y-2"><PilihKelompok ks={ks} path="/maal" desas={pilDesa} desaDipilih={desaAktif} />{tombolLangsung(false)}</div>} />;
  }
  // "Langsung ke Desa": desa sendiri (admin/KI desa) atau desa yang dipilih (admin daerah)
  const desaLangsung = sp.k === "desa" ? (daerah ? desaDipilih ?? null : tingkatDesa(u) && u.desa_id != null ? { id: u.desa_id, nama: u.nama_desa ?? "" } : null) : null;
  if (!dk && !desaLangsung) return <><PilihKelompok ks={ks} path="/maal" desas={desas} desaDipilih={desaDipilih} /><Peringatan>{desas ? "Desa ini belum punya kelompok." : "Akun belum terhubung ke kelompok."}</Peringatan></>;
  const desa = !!desaLangsung;
  const dipilih = desa ? undefined : dk;
  const kid = desa ? null : dipilih!.id;
  const pct = desa ? persenDesa(p) : persenDariPeriode(p);
  const sudahSetor = desaLangsung ? await setoranDesa(p, desaLangsung.id) : undefined;
  const edit = desa ? !p.dikunci && (daerah || (u.peran === "admin_desa" && !sudahSetor)) : bolehUbah(u, p, await laporanKelompok(p.id, kid!));
  const rows = (await sql`SELECT id, nama_muzaki, jenis, jumlah, kelompok_id FROM zakat_maal WHERE periode_id=${p.id} AND kelompok_id IS NOT DISTINCT FROM ${kid} AND (${kid}::int IS NOT NULL OR desa_id = ${desaLangsung?.id ?? 0}::int) ORDER BY id`) as MaalRow[];
  // nama muzaki fitrah sebagai saran isian
  const saran = edit ? ((kid
    ? await sql`SELECT DISTINCT nama FROM muzaki WHERE periode_id=${p.id} AND kelompok_id=${kid} ORDER BY nama`
    : await sql`SELECT DISTINCT m.nama FROM muzaki m JOIN kelompok k ON k.id=m.kelompok_id WHERE m.periode_id=${p.id} AND k.desa_id=${desaLangsung!.id} ORDER BY m.nama`) as { nama: string }[]) : [];
  const h = hitungMaal(rows, pct);
  const nisab = Number(p.harga_emas_per_gram) * Number(p.nisab_gram);
  const bagian = BAGIAN.filter((b) => pct[b] > 0);
  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Zakat Maal, Tijaroh, Zuru' & Ternak · {desa ? `Langsung ke Desa ${desaLangsung!.nama}` : dipilih!.nama}</h1><Cetak /></div>
      <div className="space-y-2 print:hidden">
        <PilihKelompok ks={ks} dipilih={dipilih} path="/maal" desas={pilDesa} desaDipilih={desaAktif} />
        {tombolLangsung(desa)}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat aksen="emas" label="Harga emas / gram" nilai={rupiah(Number(p.harga_emas_per_gram))} />
        <Stat aksen="biru" label={`Nisab (${Number(p.nisab_gram)} gr)`} nilai={rupiah(nisab)} />
        <Stat aksen="ungu" label={`Zakat 2,5% atas nisab`} nilai={rupiah(nisab * Number(p.kadar_maal))} />
        <Stat aksen="hijau" label="Total maal" nilai={rupiah(h.total)} />
      </div>
      {sudahSetor && u.peran === "admin_desa" && <div className="print:hidden"><Peringatan>Desa sudah setor ke daerah, data maal langsung desa tidak bisa diubah lagi.</Peringatan></div>}
      {!edit && !sudahSetor && <div className="print:hidden"><Peringatan>Data hanya bisa dilihat{p.dikunci ? " (periode dikunci)" : ". Input zakat maal dilakukan oleh pengurus kelompok, admin desa, atau admin daerah selama laporan masih draft"}.</Peringatan></div>}
      {edit && (
        <form action={tambah} className="kartu baris-isian print:hidden">
          <div className="w-full text-sm font-medium text-tosca-800">+ Tambah zakat maal</div>
          {kid && <input type="hidden" name="kelompok_id" value={kid} />}
          {!kid && <input type="hidden" name="desa_id" value={desaLangsung!.id} />}
          <div className="w-full sm:w-64"><label className="label">Nama muzaki</label><input name="nama_muzaki" className="input" list="saran-muzaki" required autoComplete="off" />
            <datalist id="saran-muzaki">{saran.map((m) => <option key={m.nama} value={m.nama} />)}</datalist></div>
          <div className="w-44"><label className="label">Jenis</label><select name="jenis" className="input">{JENIS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="lebar-uang"><label className="label">Jumlah</label><InputRibuan name="jumlah" className="input text-right tabular-nums" placeholder="0" required /></div>
          <button className="btn-utama">Tambah</button>
        </form>
      )}
      <div className="kartu !p-0 overflow-x-auto">
        <table className="tabel tabel-ringkas tabel-angka">
          <thead><tr><th>No</th><th>Nama</th><th>Jenis</th><th className="num">Jumlah (Rp)</th>{bagian.map((b) => <th key={b} className="num kol-bagian">{LABEL_BAGIAN[b]}<span className="block font-normal normal-case text-slate-500">{pctLabel(pct[b])}</span></th>)}{edit && <th className="print:hidden"></th>}</tr></thead>
          <tbody>
            {h.baris.map((r, i) => (
              <tr key={r.id}>
                <td className="text-slate-500">{i + 1}</td><td className="font-medium">{r.nama_muzaki}</td><td className="capitalize">{r.jenis}</td><td className="num font-semibold">{rupiah(r.jumlah)}</td>
                {bagian.map((b) => <td key={b} className="num kol-bagian">{r.bagian[b] ? rupiah(r.bagian[b]) : "-"}</td>)}
                {edit && <td className="print:hidden"><form action={hapus}>{kid && <input type="hidden" name="kelompok_id" value={kid} />}{!kid && <input type="hidden" name="desa_id" value={desaLangsung!.id} />}<input type="hidden" name="id" value={r.id} /><button className="text-rose-600 text-xs">Hapus</button></form></td>}
              </tr>
            ))}
            <tr className="font-semibold bg-tosca-50"><td colSpan={3}>Jumlah</td><td className="num">{rupiah(h.total)}</td>{bagian.map((b) => <td key={b} className="num kol-bagian">{rupiah(h.sum[b])}</td>)}{edit && <td className="print:hidden"></td>}</tr>
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-6 text-center text-slate-500 text-sm">Belum ada zakat maal.</p>}
      </div>
      <TabelPembagian baris={bagian.map((b) => ({ label: LABEL_BAGIAN[b], persen: pctLabel(pct[b]), rp: h.sum[b] }))} total={h.total} />
      {desa && <Peringatan jenis="hijau">Zakat maal yang diterima langsung desa dibagi tanpa amil kelompok: {BAGIAN.filter((b) => pct[b] > 0).map((b) => `${LABEL_BAGIAN[b]} ${pctLabel(pct[b])}`).join(", ")}.</Peringatan>}
    </>
  );
}

/** Rekap seluruh zakat maal satu desa: per kelompok + langsung ke desa, lalu daftar lengkapnya. */
async function RekapSedesa({ p, desa, ks, pilih }: { p: Awaited<ReturnType<typeof periodeAktif>>; desa: { id: number; nama: string }; ks: { id: number; nama: string }[]; pilih: React.ReactNode }) {
  const semua = (await sql`SELECT id, nama_muzaki, jenis, jumlah, kelompok_id FROM zakat_maal WHERE periode_id=${p.id} AND desa_id=${desa.id} ORDER BY id`) as MaalRow[];
  const pctK = persenDariPeriode(p);
  const pctD = persenDesa(p);
  const grup = [
    ...ks.map((k) => ({ nama: k.nama, desa: false, h: hitungMaal(semua.filter((r) => r.kelompok_id === k.id), pctK) })),
    { nama: "Langsung ke Desa", desa: true, h: hitungMaal(semua.filter((r) => r.kelompok_id == null || !ks.some((k) => k.id === r.kelompok_id)), pctD) },
  ];
  const bagian = BAGIAN.filter((b) => pctK[b] > 0 || pctD[b] > 0);
  const total = grup.reduce((a, g) => a + g.h.total, 0);
  const jumlahMuzaki = grup.reduce((a, g) => a + g.h.baris.length, 0);
  const sum = (b: (typeof BAGIAN)[number]) => grup.reduce((a, g) => a + g.h.sum[b], 0);
  const detail = grup.flatMap((g) => g.h.baris.map((r) => ({ ...r, grup: g.nama, desa: g.desa })));
  const kepala = bagian.map((b) => <th key={b} className="num kol-bagian">{LABEL_BAGIAN[b]}</th>);
  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Rekap Zakat Maal Sedesa · Desa {desa.nama}</h1><Cetak /></div>
      {pilih}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat aksen="hijau" label="Total maal sedesa" nilai={rupiah(total)} />
        <Stat aksen="biru" label="Jumlah muzaki maal" nilai={String(jumlahMuzaki)} />
        <Stat aksen="emas" label={LABEL_BAGIAN.sb} nilai={rupiah(sum("sb"))} />
        <Stat aksen="ungu" label={LABEL_BAGIAN.mustahiq} nilai={rupiah(sum("mustahiq"))} />
      </div>
      <div className="kartu !p-0 overflow-x-auto">
        <table className="tabel tabel-ringkas tabel-angka">
          <thead><tr><th>No</th><th>Kelompok</th><th className="num">Muzaki</th><th className="num">Jumlah (Rp)</th>{kepala}</tr></thead>
          <tbody>
            {grup.map((g, i) => (
              <tr key={g.nama} className={g.desa ? "bg-tosca-50/50" : ""}>
                <td className="text-slate-500">{i + 1}</td><td className="font-medium">{g.nama}</td><td className="num">{g.h.baris.length}</td><td className="num font-semibold">{rupiah(g.h.total)}</td>
                {bagian.map((b) => <td key={b} className="num kol-bagian">{g.h.sum[b] ? rupiah(g.h.sum[b]) : "-"}</td>)}
              </tr>
            ))}
            <tr className="font-semibold bg-tosca-50"><td colSpan={2}>Jumlah sedesa</td><td className="num">{jumlahMuzaki}</td><td className="num">{rupiah(total)}</td>{bagian.map((b) => <td key={b} className="num kol-bagian">{rupiah(sum(b))}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <TabelPembagian baris={bagian.map((b) => ({ label: LABEL_BAGIAN[b], rp: sum(b) }))} total={total} />
      <h2 className="font-semibold text-tosca-800">Daftar zakat maal sedesa</h2>
      <div className="kartu !p-0 overflow-x-auto">
        <table className="tabel tabel-ringkas tabel-angka">
          <thead><tr><th>No</th><th>Nama</th><th>Kelompok</th><th>Jenis</th><th className="num">Jumlah (Rp)</th>{kepala}</tr></thead>
          <tbody>
            {detail.map((r, i) => (
              <tr key={r.id}>
                <td className="text-slate-500">{i + 1}</td><td className="font-medium">{r.nama_muzaki}</td><td className={r.desa ? "text-tosca-700" : ""}>{r.grup}</td><td className="capitalize">{r.jenis}</td><td className="num font-semibold">{rupiah(r.jumlah)}</td>
                {bagian.map((b) => <td key={b} className="num kol-bagian">{r.bagian[b] ? rupiah(r.bagian[b]) : "-"}</td>)}
              </tr>
            ))}
            <tr className="font-semibold bg-tosca-50"><td colSpan={4}>Jumlah</td><td className="num">{rupiah(total)}</td>{bagian.map((b) => <td key={b} className="num kol-bagian">{rupiah(sum(b))}</td>)}</tr>
          </tbody>
        </table>
        {detail.length === 0 && <p className="p-6 text-center text-slate-500 text-sm">Belum ada zakat maal di desa ini.</p>}
      </div>
      <Peringatan jenis="hijau">Maal kelompok dibagi {bagian.filter((b) => pctK[b] > 0).map((b) => `${LABEL_BAGIAN[b]} ${pctLabel(pctK[b])}`).join(", ")}. Maal langsung ke desa dibagi tanpa amil kelompok: {bagian.filter((b) => pctD[b] > 0).map((b) => `${LABEL_BAGIAN[b]} ${pctLabel(pctD[b])}`).join(", ")}.</Peringatan>
    </>
  );
}

/** Khusus PDF HP: pembagian zakat maal per bagian sebagai tabel tegak (pengganti kolom bagian yang disembunyikan). */
function TabelPembagian({ baris, total }: { baris: { label: string; persen?: string; rp: number }[]; total: number }) {
  return (
    <div className="hp-saja kartu !p-0">
      <table className="tabel tabel-ringkas tabel-angka">
        <thead><tr><th>Pembagian</th>{baris.some((b) => b.persen) && <th className="num">%</th>}<th className="num">Jumlah (Rp)</th></tr></thead>
        <tbody>
          {baris.map((b) => <tr key={b.label}><td>{b.label}</td>{b.persen && <td className="num">{b.persen}</td>}<td className="num">{rupiah(b.rp)}</td></tr>)}
          <tr className="font-semibold"><td colSpan={baris.some((b) => b.persen) ? 2 : 1}>Jumlah</td><td className="num">{rupiah(total)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
