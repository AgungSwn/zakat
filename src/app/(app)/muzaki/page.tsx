import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { wajibLogin, lingkupKelompok, bolehLihatKelompok, catatLog } from "@/lib/auth";
import { periodeAktif, pilihKelompok, laporanKelompok, bolehUbah } from "@/lib/data";
import { angka, rupiah, hurufJudul, titik, hitungUmur } from "@/lib/hitung";
import { PilihKelompok, Peringatan, Status } from "@/components/ui";
import { FormOtomatis } from "@/components/FormOtomatis";
import { IsianLahir } from "@/components/IsianLahir";

const STATUS = ["KK", "ISTRI", "SUAMI", "ANAK", "IBU", "AYAH", "MANTU", "CUCU", "ADIK", "BUJANG", "JANDA", "DUDA", "JAMAAH", "MUDAMUDI", "LAINNYA"];
/** Status zakat muzaki. Daftar = baru terdaftar (belum dihitung); Titip & Ikror dihitung di laporan. */
const BAYAR = [["daftar", "Daftar"], ["titip", "Titip"], ["ikror", "Ikror"]] as const;
const WARNA_BAYAR: Record<string, string> = {
  daftar: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
  titip: "bg-amber-100 text-amber-800 ring-1 ring-amber-200",
  ikror: "bg-hijau-800 text-emas-300 ring-1 ring-emas-400/50",
};

type Muzaki = {
  id: number; no_urut: number; nama: string; umur: number | null; kategori: string; status_keluarga: string; bentuk: string;
  jumlah_so: string; nominal_uang: number | null; status_bayar: string; kk_id: number | null; nama_kk: string | null; tgl_lahir: string | null;
};
type KK = { id: number; nama: string; anggota: number };

async function cekIzin(kelompokId: number) {
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok");
  if (!(await bolehLihatKelompok(u, kelompokId))) throw new Error("Tidak berhak");
  const p = await periodeAktif();
  const lk = await laporanKelompok(p.id, kelompokId);
  if (!bolehUbah(u, p, lk)) throw new Error("Data sudah dikunci / sedang diperiksa");
  return { u, p, lk };
}

/** KK yang dipilih harus muzaki KK di kelompok & tahun yang sama. */
async function kkSah(kkRaw: FormDataEntryValue | null, status: string, kid: number, pid: number, id?: number) {
  if (status === "KK" || !kkRaw) return null;
  const kk = Number(kkRaw);
  if (!kk || kk === id) return null;
  const r = await sql`SELECT 1 FROM muzaki WHERE id=${kk} AND kelompok_id=${kid} AND periode_id=${pid} AND status_keluarga='KK'`;
  return r.length ? kk : null;
}

const hariIniWIB = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
/** Umur yang ditampilkan: dari tanggal lahir bila ada, selain itu angka umur tersimpan. */
const umurTampil = (m: Muzaki) => (m.tgl_lahir ? hitungUmur(m.tgl_lahir, new Date(hariIniWIB() + "T00:00:00")) : m.umur);

function bacaForm(f: FormData, uangPerSo: number) {
  const bentuk = f.get("bentuk") === "uang" ? "uang" : "beras";
  const so = Math.max(0.25, Number(f.get("jumlah_so") || 1));
  const nomRaw = String(f.get("nominal_uang") ?? "").replace(/\D/g, "");
  const nominal = bentuk === "uang" ? (nomRaw ? Number(nomRaw) : Math.round(so * uangPerSo)) : null;
  const umurRaw = String(f.get("umur") ?? "").trim();
  const tglRaw = String(f.get("tanggal_lahir") ?? "").trim();
  const tgl = /^\d{4}-\d{2}-\d{2}$/.test(tglRaw) && tglRaw <= hariIniWIB() ? tglRaw : null;
  const status = String(f.get("status_keluarga"));
  return {
    nama: hurufJudul(String(f.get("nama") ?? "")),
    tgl,
    // umur otomatis dari tanggal lahir; tanpa tanggal lahir boleh diisi manual
    umur: tgl ? hitungUmur(tgl, new Date(hariIniWIB() + "T00:00:00")) : umurRaw ? Number(umurRaw) : null,
    kategori: f.get("kategori") === "simpatisan" ? "simpatisan" : "jamaah",
    status: STATUS.includes(status) ? status : "LAINNYA",
    bentuk, so, nominal,
  };
}

const kembali = (kid: number, f: FormData) => {
  const kk = f.get("filter_kk");
  return `/muzaki?k=${kid}${kk ? `&kk=${kk}` : ""}`;
};

async function tambah(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p, lk } = await cekIzin(kid);
  const d = bacaForm(f, lk.uang_per_so);
  if (!d.nama) redirect(`/muzaki?k=${kid}&e=nama`);
  const kk = await kkSah(f.get("kk_id"), d.status, kid, p.id);
  await sql`INSERT INTO muzaki (periode_id, kelompok_id, no_urut, nama, tanggal_lahir, umur, kategori, status_keluarga, bentuk, jumlah_so, nominal_uang, status_bayar, kk_id, dibuat_oleh)
    VALUES (${p.id}, ${kid}, (SELECT COALESCE(MAX(no_urut),0)+1 FROM muzaki WHERE periode_id=${p.id} AND kelompok_id=${kid}),
      ${d.nama}, ${d.tgl}, ${d.umur}, ${d.kategori}, ${d.status}, ${d.bentuk}, ${d.so}, ${d.nominal}, 'daftar', ${kk}, ${u.id})`;
  await catatLog(u, "tambah_muzaki", { kid, nama: d.nama });
  revalidatePath("/muzaki");
  redirect(kembali(kid, f) + "&tambah=1");
}

async function ubah(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p, lk } = await cekIzin(kid);
  const d = bacaForm(f, lk.uang_per_so);
  const id = Number(f.get("id"));
  const kk = await kkSah(f.get("kk_id"), d.status, kid, p.id, id);
  await sql`UPDATE muzaki SET nama=${d.nama}, tanggal_lahir=${d.tgl}, umur=${d.umur}, kategori=${d.kategori}, status_keluarga=${d.status}, bentuk=${d.bentuk},
    jumlah_so=${d.so}, nominal_uang=${d.nominal}, kk_id=${kk}, diubah_pada=now() WHERE id=${id} AND kelompok_id=${kid} AND periode_id=${p.id}`;
  // KK yang berubah jadi bukan KK: lepaskan anggotanya
  if (d.status !== "KK") await sql`UPDATE muzaki SET kk_id=NULL WHERE kk_id=${id}`;
  await catatLog(u, "ubah_muzaki", { id, ...d, kk });
  revalidatePath("/muzaki");
  redirect(kembali(kid, f));
}

/** Ubah status zakat (Daftar / Titip / Ikror) langsung dari daftar. */
async function ubahBayar(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p } = await cekIzin(kid);
  const bayar = String(f.get("status_bayar"));
  if (!BAYAR.some(([b]) => b === bayar)) return;
  await sql`UPDATE muzaki SET status_bayar=${bayar}, diubah_pada=now() WHERE id=${Number(f.get("id"))} AND kelompok_id=${kid} AND periode_id=${p.id}`;
  await catatLog(u, "status_muzaki", { id: f.get("id"), bayar });
  revalidatePath("/muzaki");
}

async function hapus(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p } = await cekIzin(kid);
  await sql`DELETE FROM muzaki WHERE id=${Number(f.get("id"))} AND kelompok_id=${kid} AND periode_id=${p.id}`;
  await sql`UPDATE muzaki m SET no_urut = x.n FROM (SELECT id, row_number() OVER (ORDER BY no_urut) n FROM muzaki WHERE periode_id=${p.id} AND kelompok_id=${kid}) x WHERE m.id = x.id`;
  await catatLog(u, "hapus_muzaki", { id: f.get("id") });
  revalidatePath("/muzaki");
  redirect(kembali(kid, f));
}

function PilihanKK({ kks, nilai, kecuali }: { kks: KK[]; nilai?: number | null; kecuali?: number }) {
  return (
    <select name="kk_id" className="input" defaultValue={nilai ?? ""}>
      <option value="">— (dia sendiri KK / tanpa KK)</option>
      {kks.filter((k) => k.id !== kecuali).map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
    </select>
  );
}

function FormMuzaki({ m, kid, uangPerSo, aksi, tombol, kks, kkAwal, filterKK }: {
  m?: Muzaki; kid: number; uangPerSo: number; aksi: (f: FormData) => Promise<void>; tombol: string; kks: KK[]; kkAwal?: number | null; filterKK?: string;
}) {
  const Kotak = ({ judul, warna, children }: { judul: string; warna: string; children: React.ReactNode }) => (
    <fieldset className={`rounded-xl border p-3 ${warna}`}>
      <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-hijau-800">{judul}</legend>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{children}</div>
    </fieldset>
  );
  return (
    <form action={aksi} className="space-y-3">
      <input type="hidden" name="kelompok_id" value={kid} />
      {filterKK && <input type="hidden" name="filter_kk" value={filterKK} />}
      {m && <input type="hidden" name="id" value={m.id} />}
      <Kotak judul="Data diri" warna="border-tosca-200 bg-tosca-50/60">
        <div className="col-span-2"><label className="label">Nama</label><input name="nama" className="input" defaultValue={m?.nama} required autoFocus={!m} placeholder="Nama lengkap" /></div>
        <IsianLahir tgl={m?.tgl_lahir} umur={m?.umur} />
        <div className="col-span-2 md:col-span-1"><label className="label">Jamaah / Simpatisan</label>
          <select name="kategori" className="input" defaultValue={m?.kategori ?? "jamaah"}><option value="jamaah">Jamaah</option><option value="simpatisan">Simpatisan</option></select></div>
      </Kotak>
      <Kotak judul="Keluarga" warna="border-sky-200 bg-sky-50/60">
        <div><label className="label">Status keluarga</label>
          <select name="status_keluarga" className="input" defaultValue={m?.status_keluarga ?? (kkAwal ? "ANAK" : "KK")}>{STATUS.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="col-span-2 md:col-span-3"><label className="label">KK (kepala keluarga)</label><PilihanKK kks={kks} nilai={m ? m.kk_id : kkAwal} kecuali={m?.id} /></div>
      </Kotak>
      <Kotak judul="Zakat fitrah" warna="border-amber-200 bg-amber-50/60">
        <div><label className="label">Titipan</label>
          <select name="bentuk" className="input" defaultValue={m?.bentuk ?? "beras"}><option value="beras">Beras</option><option value="uang">Uang</option></select></div>
        <div><label className="label">Jumlah So'</label><input name="jumlah_so" type="number" step="0.25" min={0.25} className="input" defaultValue={m ? Number(m.jumlah_so) : 1} /></div>
        <div className="col-span-2"><label className="label">Uang (jika titipan uang)</label><input name="nominal_uang" inputMode="numeric" className="input" placeholder={`otomatis ${rupiah(uangPerSo)} / So'`} defaultValue={titik(m?.nominal_uang)} /></div>
      </Kotak>
      <div className="flex justify-end"><button className="btn-utama w-full md:w-auto md:px-8">{tombol}</button></div>
    </form>
  );
}

/** Tombol Daftar / Titip / Ikror untuk satu muzaki. */
function TombolBayar({ m, kid, edit }: { m: Muzaki; kid: number; edit: boolean }) {
  if (!edit) return <span className={`lencana ${WARNA_BAYAR[m.status_bayar]}`}>{BAYAR.find(([b]) => b === m.status_bayar)?.[1]}</span>;
  return (
    <form action={ubahBayar} className="inline-flex rounded-full border border-tosca-200 overflow-hidden text-xs">
      <input type="hidden" name="kelompok_id" value={kid} /><input type="hidden" name="id" value={m.id} />
      {BAYAR.map(([v, l]) => (
        <button key={v} name="status_bayar" value={v} className={`px-2 py-0.5 ${m.status_bayar === v ? WARNA_BAYAR[v] + " font-semibold" : "bg-white text-slate-500 hover:bg-tosca-50"}`}>{l}</button>
      ))}
    </form>
  );
}

export default async function HalamanMuzaki({ searchParams }: { searchParams: Promise<{ d?: string; k?: string; q?: string; e?: string; edit?: string; kk?: string; s?: string; tambah?: string }> }) {
  const u = await wajibLogin();
  const sp = await searchParams;
  const p = await periodeAktif();
  const { ks, dipilih, desas, desaDipilih } = await pilihKelompok(lingkupKelompok(u), sp.k, sp.d);
  if (!dipilih) return <><PilihKelompok ks={ks} path="/muzaki" desas={desas} desaDipilih={desaDipilih} /><Peringatan>{desas ? "Desa ini belum punya kelompok." : "Akun belum terhubung ke kelompok."}</Peringatan></>;
  const lk = await laporanKelompok(p.id, dipilih.id);
  const edit = bolehUbah(u, p, lk);
  const q = (sp.q ?? "").trim();
  const kkFilter = sp.kk ? Number(sp.kk) : null;
  const sFilter = BAYAR.some(([b]) => b === sp.s) ? sp.s! : "";
  const semua = (await sql`SELECT m.*, to_char(m.tanggal_lahir, 'YYYY-MM-DD') AS tgl_lahir, k.nama AS nama_kk FROM muzaki m LEFT JOIN muzaki k ON k.id = m.kk_id
     WHERE m.periode_id=${p.id} AND m.kelompok_id=${dipilih.id} ORDER BY lower(m.nama), m.id`) as Muzaki[];
  const kks: KK[] = semua.filter((m) => m.status_keluarga === "KK")
    .map((m) => ({ id: m.id, nama: m.nama, anggota: semua.filter((x) => x.kk_id === m.id).length }));
  const kkDipilih = kks.find((k) => k.id === kkFilter);
  const rows = semua.filter((m) =>
    (!q || m.nama.toLowerCase().includes(q.toLowerCase())) &&
    (!kkDipilih || m.id === kkDipilih.id || m.kk_id === kkDipilih.id) &&
    (!sFilter || m.status_bayar === sFilter));
  // keluarga yang difilter: KK di baris pertama
  if (kkDipilih) rows.sort((a, b) => (a.id === kkDipilih.id ? -1 : b.id === kkDipilih.id ? 1 : 0));
  const dihitung = rows.filter((r) => r.status_bayar !== "daftar");
  const beras = dihitung.filter((r) => r.bentuk === "beras").reduce((a, r) => a + Number(r.jumlah_so), 0);
  const uangSo = dihitung.filter((r) => r.bentuk === "uang").reduce((a, r) => a + Number(r.jumlah_so), 0);
  const uang = dihitung.reduce((a, r) => a + (r.nominal_uang ?? 0), 0);
  const hit = (s: string) => rows.filter((r) => r.status_bayar === s).length;
  const url = (o: Record<string, string | number | undefined>) => {
    const v = { k: dipilih.id, q: q || undefined, kk: kkDipilih?.id, s: sFilter || undefined, ...o };
    return "/muzaki?" + Object.entries(v).filter(([, x]) => x !== undefined && x !== "").map(([a, x]) => `${a}=${encodeURIComponent(String(x))}`).join("&");
  };
  const filterKK = kkDipilih ? String(kkDipilih.id) : undefined;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="judul">Daftar Muzaki · {dipilih.nama} {p.tahun}</h1>
        <Status s={lk.status} />
      </div>
      <PilihKelompok ks={ks} dipilih={dipilih} path="/muzaki" desas={desas} desaDipilih={desaDipilih} />
      {sp.e === "nama" && <Peringatan jenis="merah">Nama wajib diisi.</Peringatan>}
      {!edit && <Peringatan>Data hanya bisa dilihat. {lk.status !== "draft" ? "Laporan kelompok sudah diajukan; minta admin desa mengembalikan ke draft jika perlu koreksi." : ""}</Peringatan>}
      {edit && (
        <details className="kartu" open={semua.length === 0 || !!sp.tambah}>
          <summary className="cursor-pointer font-medium text-tosca-700">+ Tambah muzaki{kkDipilih ? ` ke keluarga ${kkDipilih.nama}` : ""}</summary>
          <div className="mt-3"><FormMuzaki kid={dipilih.id} uangPerSo={lk.uang_per_so} aksi={tambah} tombol="Simpan" kks={kks} kkAwal={kkDipilih?.id} filterKK={filterKK} /></div>
          <p className="text-xs text-slate-500 mt-2">Muzaki baru berstatus <b>Daftar</b> dan belum dihitung. Ubah ke <b>Titip</b> atau <b>Ikror</b> lewat tombol di kolom Aksi setelah zakatnya diterima.</p>
        </details>
      )}
      {edit && sp.edit && (() => {
        const m = semua.find((r) => String(r.id) === sp.edit);
        if (!m) return null;
        return (
          <div id="ubah" className="kartu border-tosca-300 space-y-2 scroll-mt-20">
            <div className="flex justify-between"><div className="font-medium text-tosca-800">Ubah: {m.nama}</div><a href={url({ edit: undefined })} className="text-sm text-slate-500">Tutup</a></div>
            <FormMuzaki m={m} kid={dipilih.id} uangPerSo={lk.uang_per_so} aksi={ubah} tombol="Simpan perubahan" kks={kks} filterKK={filterKK} />
            <form action={hapus}><input type="hidden" name="kelompok_id" value={dipilih.id} />{filterKK && <input type="hidden" name="filter_kk" value={filterKK} />}<input type="hidden" name="id" value={m.id} /><button className="btn-bahaya">Hapus {m.nama}</button></form>
          </div>
        );
      })()}
      <div className="kartu !p-0 overflow-hidden">
        <div className="p-3 space-y-2 border-b border-tosca-100">
          <FormOtomatis className="baris-isian">
            <input type="hidden" name="k" value={dipilih.id} />
            <div className="w-full sm:w-48"><label className="label">Cari nama</label><input name="q" defaultValue={q} placeholder="Nama…" className="input input-rapat" /></div>
            <div className="w-full sm:w-64"><label className="label">Keluarga (KK)</label>
              <select name="kk" defaultValue={kkDipilih?.id ?? ""} className="input input-rapat">
                <option value="">Semua keluarga</option>
                {kks.map((k) => <option key={k.id} value={k.id}>{k.nama} ({k.anggota + 1} orang)</option>)}
              </select></div>
            <div className="w-32"><label className="label">Status zakat</label>
              <select name="s" defaultValue={sFilter} className="input input-rapat"><option value="">Semua</option>{BAYAR.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            {(q || kkDipilih || sFilter) && <a href={`/muzaki?k=${dipilih.id}`} className="text-sm text-slate-500 underline pb-1.5">Hapus filter</a>}
          </FormOtomatis>
          <div className="text-sm text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
            <span>{rows.length} orang{kkDipilih ? ` di keluarga ${kkDipilih.nama}` : ""}</span>
            <span><span className={`lencana ${WARNA_BAYAR.daftar}`}>Daftar {hit("daftar")}</span> <span className={`lencana ${WARNA_BAYAR.titip}`}>Titip {hit("titip")}</span> <span className={`lencana ${WARNA_BAYAR.ikror}`}>Ikror {hit("ikror")}</span></span>
            <span>Dihitung (titip + ikror): beras {angka(beras)} So' · uang {angka(uangSo)} So' ({rupiah(uang)})</span>
          </div>
        </div>
        <div className="hidden md:block overflow-x-auto">
          <table className="tabel">
            <thead><tr><th>No</th><th>Nama</th><th>Keluarga</th><th>Status kel.</th><th>Umur</th><th>JM/SP</th><th className="num">Beras</th><th className="num">Uang</th><th className="num">Rp</th><th>{edit ? "Aksi" : "Status zakat"}</th></tr></thead>
            <tbody>
              {rows.map((m, i) => (
                <tr key={m.id} className={m.status_bayar === "daftar" ? "text-slate-500" : `baris-${m.status_bayar}`}>
                  <td>{i + 1}</td><td className="font-medium">{m.nama}</td>
                  <td>{m.status_keluarga === "KK"
                    ? <a href={url({ kk: m.id })} className="text-tosca-700 hover:underline text-xs">Lihat keluarga</a>
                    : m.kk_id ? <a href={url({ kk: m.kk_id })} className="text-tosca-700 hover:underline">{m.nama_kk}</a> : <span className="text-slate-400">-</span>}</td>
                  <td>{m.status_keluarga}</td><td>{umurTampil(m) ?? "-"}</td>
                  <td>{m.kategori === "jamaah" ? "JM" : "SP"}</td>
                  <td className="num">{m.bentuk === "beras" ? `${angka(Number(m.jumlah_so))} So'` : ""}</td>
                  <td className="num">{m.bentuk === "uang" ? `${angka(Number(m.jumlah_so))} So'` : ""}</td>
                  <td className="num">{m.nominal_uang ? rupiah(m.nominal_uang) : ""}</td>
                  <td className="whitespace-nowrap"><TombolBayar m={m} kid={dipilih.id} edit={edit} />{edit && <a href={url({ edit: m.id }) + "#ubah"} className="text-tosca-600 text-xs ml-2">Ubah</a>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="md:hidden divide-y divide-tosca-100">
          {rows.map((m, i) => (
            <li key={m.id} className="p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><div className="font-medium">{i + 1}. {m.nama}</div>
                  <div className="text-xs text-slate-500">{m.status_keluarga}{m.kk_id ? <> · KK <a href={url({ kk: m.kk_id })} className="text-tosca-700 underline">{m.nama_kk}</a></> : m.status_keluarga === "KK" ? <> · <a href={url({ kk: m.id })} className="text-tosca-700 underline">lihat keluarga</a></> : null} · {m.kategori === "jamaah" ? "Jamaah" : "Simpatisan"}{umurTampil(m) != null ? ` · ${umurTampil(m)} th` : ""}</div></div>
                <div className="text-right text-sm shrink-0"><span className={`lencana ${m.bentuk === "beras" ? "bg-tosca-100 text-tosca-800" : "bg-amber-100 text-amber-800"}`}>{m.bentuk === "beras" ? "Beras" : "Uang"} {angka(Number(m.jumlah_so))} So'</span>
                  {m.nominal_uang ? <div className="text-xs text-slate-500">{rupiah(m.nominal_uang)}</div> : null}</div>
              </div>
              <div className="flex items-center justify-between gap-2"><TombolBayar m={m} kid={dipilih.id} edit={edit} />{edit && <a href={url({ edit: m.id }) + "#ubah"} className="text-tosca-600 text-xs">Ubah</a>}</div>
            </li>
          ))}
        </ul>
        {rows.length === 0 && <p className="p-6 text-center text-slate-500 text-sm">Belum ada data.</p>}
      </div>
    </>
  );
}
