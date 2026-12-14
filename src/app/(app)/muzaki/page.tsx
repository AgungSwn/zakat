import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { wajibLogin, lingkupKelompok, bolehLihatKelompok, catatLog } from "@/lib/auth";
import { periodeAktif, pilihKelompok, laporanKelompok, bolehUbah } from "@/lib/data";
import { angka, rupiah, hurufJudul, titik } from "@/lib/hitung";
import { PilihKelompok, Peringatan, Status } from "@/components/ui";

const STATUS = ["KK", "ISTRI", "SUAMI", "ANAK", "IBU", "AYAH", "MANTU", "CUCU", "ADIK", "BUJANG", "JANDA", "DUDA", "JAMAAH", "MUDAMUDI", "LAINNYA"];

type Muzaki = { id: number; no_urut: number; nama: string; umur: number | null; kategori: string; status_keluarga: string; bentuk: string; jumlah_so: string; nominal_uang: number | null };

async function cekIzin(kelompokId: number) {
  const u = await wajibLogin("admin_desa", "kelompok");
  if (!(await bolehLihatKelompok(u, kelompokId))) throw new Error("Tidak berhak");
  const p = await periodeAktif();
  const lk = await laporanKelompok(p.id, kelompokId);
  if (!bolehUbah(u, p, lk)) throw new Error("Data sudah dikunci / sedang diperiksa");
  return { u, p, lk };
}

function bacaForm(f: FormData, uangPerSo: number) {
  const bentuk = f.get("bentuk") === "uang" ? "uang" : "beras";
  const so = Math.max(0.25, Number(f.get("jumlah_so") || 1));
  const nomRaw = String(f.get("nominal_uang") ?? "").replace(/\D/g, "");
  const nominal = bentuk === "uang" ? (nomRaw ? Number(nomRaw) : Math.round(so * uangPerSo)) : null;
  const umurRaw = String(f.get("umur") ?? "").trim();
  const status = String(f.get("status_keluarga"));
  return {
    nama: hurufJudul(String(f.get("nama") ?? "")),
    umur: umurRaw ? Number(umurRaw) : null,
    kategori: f.get("kategori") === "simpatisan" ? "simpatisan" : "jamaah",
    status: STATUS.includes(status) ? status : "LAINNYA",
    bentuk, so, nominal,
  };
}

async function tambah(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p, lk } = await cekIzin(kid);
  const d = bacaForm(f, lk.uang_per_so);
  if (!d.nama) redirect(`/muzaki?k=${kid}&e=nama`);
  await sql`INSERT INTO muzaki (periode_id, kelompok_id, no_urut, nama, umur, kategori, status_keluarga, bentuk, jumlah_so, nominal_uang, dibuat_oleh)
    VALUES (${p.id}, ${kid}, (SELECT COALESCE(MAX(no_urut),0)+1 FROM muzaki WHERE periode_id=${p.id} AND kelompok_id=${kid}),
      ${d.nama}, ${d.umur}, ${d.kategori}, ${d.status}, ${d.bentuk}, ${d.so}, ${d.nominal}, ${u.id})`;
  await catatLog(u, "tambah_muzaki", { kid, nama: d.nama });
  revalidatePath("/muzaki");
}

async function ubah(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p, lk } = await cekIzin(kid);
  const d = bacaForm(f, lk.uang_per_so);
  await sql`UPDATE muzaki SET nama=${d.nama}, umur=${d.umur}, kategori=${d.kategori}, status_keluarga=${d.status}, bentuk=${d.bentuk},
    jumlah_so=${d.so}, nominal_uang=${d.nominal}, diubah_pada=now() WHERE id=${Number(f.get("id"))} AND kelompok_id=${kid} AND periode_id=${p.id}`;
  await catatLog(u, "ubah_muzaki", { id: f.get("id"), ...d });
  revalidatePath("/muzaki");
  redirect(`/muzaki?k=${kid}`);
}

async function hapus(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p } = await cekIzin(kid);
  await sql`DELETE FROM muzaki WHERE id=${Number(f.get("id"))} AND kelompok_id=${kid} AND periode_id=${p.id}`;
  await sql`UPDATE muzaki m SET no_urut = x.n FROM (SELECT id, row_number() OVER (ORDER BY no_urut) n FROM muzaki WHERE periode_id=${p.id} AND kelompok_id=${kid}) x WHERE m.id = x.id`;
  await catatLog(u, "hapus_muzaki", { id: f.get("id") });
  revalidatePath("/muzaki");
  redirect(`/muzaki?k=${kid}`);
}

function FormMuzaki({ m, kid, uangPerSo, aksi, tombol }: { m?: Muzaki; kid: number; uangPerSo: number; aksi: (f: FormData) => Promise<void>; tombol: string }) {
  return (
    <form action={aksi} className="baris-isian">
      <input type="hidden" name="kelompok_id" value={kid} />
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="w-full sm:w-64"><label className="label">Nama</label><input name="nama" className="input" defaultValue={m?.nama} required /></div>
      <div className="w-20"><label className="label">Umur</label><input name="umur" type="number" min={0} max={130} className="input" defaultValue={m?.umur ?? ""} /></div>
      <div className="w-36"><label className="label">Jamaah/Simpatisan</label>
        <select name="kategori" className="input" defaultValue={m?.kategori ?? "jamaah"}><option value="jamaah">Jamaah</option><option value="simpatisan">Simpatisan</option></select></div>
      <div className="w-32"><label className="label">Status</label>
        <select name="status_keluarga" className="input" defaultValue={m?.status_keluarga ?? "KK"}>{STATUS.map((s) => <option key={s}>{s}</option>)}</select></div>
      <div className="w-28"><label className="label">Titipan</label>
        <select name="bentuk" className="input" defaultValue={m?.bentuk ?? "beras"}><option value="beras">Beras</option><option value="uang">Uang</option></select></div>
      <div className="w-24"><label className="label">Jumlah So'</label><input name="jumlah_so" type="number" step="0.25" min={0.25} className="input" defaultValue={m ? Number(m.jumlah_so) : 1} /></div>
      <div className="lebar-uang"><label className="label">Uang</label><input name="nominal_uang" inputMode="numeric" className="input" placeholder={rupiah(uangPerSo)} defaultValue={titik(m?.nominal_uang)} /></div>
      <div className="w-full"><button className="btn-utama w-full md:w-auto">{tombol}</button></div>
    </form>
  );
}

export default async function HalamanMuzaki({ searchParams }: { searchParams: Promise<{ d?: string; k?: string; q?: string; e?: string; edit?: string }> }) {
  const u = await wajibLogin();
  const sp = await searchParams;
  const p = await periodeAktif();
  const { ks, dipilih, desas, desaDipilih } = await pilihKelompok(lingkupKelompok(u), sp.k, sp.d);
  if (!dipilih) return <><PilihKelompok ks={ks} path="/muzaki" desas={desas} desaDipilih={desaDipilih} /><Peringatan>{desas ? "Desa ini belum punya kelompok." : "Akun belum terhubung ke kelompok."}</Peringatan></>;
  const lk = await laporanKelompok(p.id, dipilih.id);
  const edit = bolehUbah(u, p, lk);
  const q = (sp.q ?? "").trim();
  const rows = (await sql`SELECT * FROM muzaki WHERE periode_id=${p.id} AND kelompok_id=${dipilih.id}
     AND (${q} = '' OR nama ILIKE ${"%" + q + "%"}) ORDER BY no_urut`) as Muzaki[];
  const beras = rows.filter((r) => r.bentuk === "beras").reduce((a, r) => a + Number(r.jumlah_so), 0);
  const uangSo = rows.filter((r) => r.bentuk === "uang").reduce((a, r) => a + Number(r.jumlah_so), 0);
  const uang = rows.reduce((a, r) => a + (r.nominal_uang ?? 0), 0);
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
        <details className="kartu" open={rows.length === 0}>
          <summary className="cursor-pointer font-medium text-tosca-700">+ Tambah muzaki</summary>
          <div className="mt-3"><FormMuzaki kid={dipilih.id} uangPerSo={lk.uang_per_so} aksi={tambah} tombol="Simpan" /></div>
          <p className="text-xs text-slate-500 mt-2">Jika titipan uang dan nominal dikosongkan, otomatis {rupiah(lk.uang_per_so)} per So'.</p>
        </details>
      )}
      {edit && sp.edit && (() => {
        const m = rows.find((r) => String(r.id) === sp.edit);
        if (!m) return null;
        return (
          <div className="kartu hidden md:block border-tosca-300 space-y-2">
            <div className="flex justify-between"><div className="font-medium text-tosca-800">Ubah: {m.nama}</div><a href={`/muzaki?k=${dipilih.id}`} className="text-sm text-slate-500">Tutup</a></div>
            <FormMuzaki m={m} kid={dipilih.id} uangPerSo={lk.uang_per_so} aksi={ubah} tombol="Simpan perubahan" />
            <form action={hapus}><input type="hidden" name="kelompok_id" value={dipilih.id} /><input type="hidden" name="id" value={m.id} /><button className="btn-bahaya">Hapus {m.nama}</button></form>
          </div>
        );
      })()}
      <div className="kartu !p-0 overflow-hidden">
        <div className="p-3 flex flex-wrap gap-3 items-center justify-between border-b border-tosca-100">
          <form className="flex gap-2"><input type="hidden" name="k" value={dipilih.id} /><input name="q" defaultValue={q} placeholder="Cari nama…" className="input !w-48" /><button className="btn-garis">Cari</button></form>
          <div className="text-sm text-slate-600">{rows.length} orang · Beras {angka(beras)} So' · Uang {angka(uangSo)} So' ({rupiah(uang)})</div>
        </div>
        <div className="hidden md:block overflow-x-auto">
          <table className="tabel">
            <thead><tr><th>No</th><th>Nama</th><th>Umur</th><th>JM/SP</th><th>Status</th><th className="num">Beras</th><th className="num">Uang</th><th className="num">Rp</th>{edit && <th></th>}</tr></thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id}>
                  <td>{m.no_urut}</td><td>{m.nama}</td><td>{m.umur ?? "-"}</td>
                  <td>{m.kategori === "jamaah" ? "JM" : "SP"}</td><td>{m.status_keluarga}</td>
                  <td className="num">{m.bentuk === "beras" ? `${angka(Number(m.jumlah_so))} So'` : ""}</td>
                  <td className="num">{m.bentuk === "uang" ? `${angka(Number(m.jumlah_so))} So'` : ""}</td>
                  <td className="num">{m.nominal_uang ? rupiah(m.nominal_uang) : ""}</td>
                  {edit && <td><a href={`/muzaki?k=${dipilih.id}&edit=${m.id}`} className="text-tosca-600 text-xs">Ubah</a></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="md:hidden divide-y divide-tosca-100">
          {rows.map((m) => (
            <li key={m.id} className="p-3">
              <details>
                <summary className="flex items-center justify-between gap-2 list-none cursor-pointer">
                  <div><div className="font-medium">{m.no_urut}. {m.nama}</div>
                    <div className="text-xs text-slate-500">{m.status_keluarga} · {m.kategori === "jamaah" ? "Jamaah" : "Simpatisan"}{m.umur ? ` · ${m.umur} th` : ""}</div></div>
                  <div className="text-right text-sm"><span className={`lencana ${m.bentuk === "beras" ? "bg-tosca-100 text-tosca-800" : "bg-amber-100 text-amber-800"}`}>{m.bentuk === "beras" ? "Beras" : "Uang"} {angka(Number(m.jumlah_so))} So'</span>
                    {m.nominal_uang ? <div className="text-xs text-slate-500">{rupiah(m.nominal_uang)}</div> : null}</div>
                </summary>
                {edit && <div className="mt-3 space-y-2">
                  <FormMuzaki m={m} kid={dipilih.id} uangPerSo={lk.uang_per_so} aksi={ubah} tombol="Simpan perubahan" />
                  <form action={hapus}><input type="hidden" name="kelompok_id" value={dipilih.id} /><input type="hidden" name="id" value={m.id} /><button className="btn-bahaya w-full">Hapus</button></form>
                </div>}
              </details>
            </li>
          ))}
        </ul>
        {rows.length === 0 && <p className="p-6 text-center text-slate-500 text-sm">Belum ada data.</p>}
      </div>
    </>
  );
}
