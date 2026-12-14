import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, lingkupKelompok, bolehLihatKelompok, catatLog, type Pengguna } from "@/lib/auth";
import { periodeAktif, pilihKelompok, laporanKelompok, bolehUbah, ringkasanKelompok, setoranDesa, type Periode, type LapKel } from "@/lib/data";
import { angka, rupiah, hurufJudul, titik } from "@/lib/hitung";
import { PilihKelompok, Peringatan, Stat } from "@/components/ui";

const KAT = { 1: "Ringan", 2: "Sedang", 3: "Berat" } as Record<number, string>;
const WARNA_KAT: Record<number, string> = {
  1: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
  2: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  3: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
};
type M = { id: number; nama: string; kategori: number; bagian_fitrah_so: string; bagian_maal_rp: string; diserahkan: boolean; diserahkan_pada: string | null };

const hariIni = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // WIB
const tgl = (d: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "");

/** Boleh mengubah daftar & bagian mustahiq? Admin desa tetap boleh (bagian maal ditetapkan desa) sampai desa setor ke daerah. */
async function bolehUbahMustahiq(u: Pengguna, p: Periode, lk: LapKel, desaId: number) {
  if (bolehUbah(u, p, lk)) return true;
  return u.peran === "admin_desa" && !p.dikunci && !(await setoranDesa(p, desaId));
}

async function desaKelompok(kid: number) {
  return Number((await sql`SELECT desa_id FROM kelompok WHERE id=${kid}`)[0].desa_id);
}

async function izin(kid: number) {
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok");
  if (!(await bolehLihatKelompok(u, kid))) throw new Error("Tidak berhak");
  const p = await periodeAktif();
  const lk = await laporanKelompok(p.id, kid);
  if (!(await bolehUbahMustahiq(u, p, lk, await desaKelompok(kid)))) throw new Error("Data sudah dikunci");
  return { u, p };
}

async function simpan(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p } = await izin(kid);
  const id = f.get("id") ? Number(f.get("id")) : null;
  const nama = hurufJudul(String(f.get("nama") ?? ""));
  const kat = [1, 2, 3].includes(Number(f.get("kategori"))) ? Number(f.get("kategori")) : 1;
  const so = Number(String(f.get("bagian_fitrah_so") || 0).replace(",", "."));
  const rp = Number(String(f.get("bagian_maal_rp") ?? "").replace(/\D/g, "") || 0);
  if (!nama) return;
  if (id) await sql`UPDATE mustahiq SET nama=${nama}, kategori=${kat}, bagian_fitrah_so=${so}, bagian_maal_rp=${rp} WHERE id=${id} AND kelompok_id=${kid} AND periode_id=${p.id}`;
  else await sql`INSERT INTO mustahiq (periode_id, kelompok_id, nama, kategori, bagian_fitrah_so, bagian_maal_rp) VALUES (${p.id}, ${kid}, ${nama}, ${kat}, ${so}, ${rp})`;
  await catatLog(u, id ? "ubah_mustahiq" : "tambah_mustahiq", { kid, nama, so, rp });
  revalidatePath("/mustahiq");
}

async function hapus(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p } = await izin(kid);
  await sql`DELETE FROM mustahiq WHERE id=${Number(f.get("id"))} AND kelompok_id=${kid} AND periode_id=${p.id}`;
  await catatLog(u, "hapus_mustahiq", { id: f.get("id") });
  revalidatePath("/mustahiq");
}

/** Catat zakat sudah / belum diserahkan ke mustahiq. Boleh kapan saja selama periode belum dikunci. */
async function serahkan(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok");
  const p = await periodeAktif();
  if (p.dikunci || !(await bolehLihatKelompok(u, kid))) throw new Error("Tidak berhak");
  const sudah = f.get("aksi") === "serahkan";
  const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(f.get("tanggal"))) ? String(f.get("tanggal")) : hariIni();
  await sql`UPDATE mustahiq SET diserahkan=${sudah}, diserahkan_pada=${sudah ? tanggal : null} WHERE id=${Number(f.get("id"))} AND kelompok_id=${kid} AND periode_id=${p.id}`;
  await catatLog(u, sudah ? "mustahiq_diserahkan" : "mustahiq_batal_serah", { id: f.get("id"), tanggal });
  revalidatePath("/mustahiq");
}

export default async function HalamanMustahiq({ searchParams }: { searchParams: Promise<{ d?: string; k?: string }> }) {
  const u = await wajibLogin();
  const sp = await searchParams;
  const p = await periodeAktif();
  const { ks, dipilih, desas, desaDipilih } = await pilihKelompok(lingkupKelompok(u), sp.k, sp.d);
  if (!dipilih) return <><PilihKelompok ks={ks} path="/mustahiq" desas={desas} desaDipilih={desaDipilih} /><Peringatan>{desas ? "Desa ini belum punya kelompok." : "Akun belum terhubung ke kelompok."}</Peringatan></>;
  const { lk, fitrah } = await ringkasanKelompok(p, dipilih);
  const edit = await bolehUbahMustahiq(u, p, lk, dipilih.desa_id);
  const bisaSerah = ["admin_daerah", "admin_desa", "kelompok"].includes(u.peran) && !p.dikunci;
  const rows = (await sql`SELECT id, nama, kategori, bagian_fitrah_so, bagian_maal_rp, diserahkan, to_char(diserahkan_pada, 'YYYY-MM-DD') AS diserahkan_pada
    FROM mustahiq WHERE periode_id=${p.id} AND kelompok_id=${dipilih.id} ORDER BY lower(nama), id`) as M[];
  const totSo = rows.reduce((a, r) => a + Number(r.bagian_fitrah_so), 0);
  const totRp = rows.reduce((a, r) => a + Number(r.bagian_maal_rp), 0);
  const hak = fitrah.konversi.mustahiq;
  const pas = Math.abs(totSo - hak) < 0.001;
  const sudah = rows.filter((r) => r.diserahkan).length;
  const kid = dipilih.id;
  return (
    <>
      <h1 className="judul">Mustahiq · {dipilih.nama} {p.tahun}</h1>
      <PilihKelompok ks={ks} dipilih={dipilih} path="/mustahiq" desas={desas} desaDipilih={desaDipilih} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat ikon="beras" aksen="tosca" label="Hak mustahiq (fitrah)" nilai={`${angka(hak)} So'`} sub={`${rows.length} mustahiq`} />
        <Stat ikon="tangan" aksen={pas ? "hijau" : "emas"} label="Sudah dibagi (fitrah)" nilai={`${angka(totSo)} So'`} sub={pas ? "pas dengan hak" : `selisih ${angka(hak - totSo)} So'`} />
        <Stat ikon="koin" aksen="emas" label="Bagian maal (dari desa)" nilai={rupiah(totRp)} />
        <Stat ikon="orang" aksen={sudah === rows.length && rows.length > 0 ? "hijau" : "tosca"} label="Sudah diserahkan" nilai={`${sudah} / ${rows.length}`} sub={rows.length - sudah > 0 ? `${rows.length - sudah} belum` : rows.length ? "semua sudah" : ""} />
      </div>
      {!pas && <Peringatan>Bagian fitrah mustahiq harus tepat <b>{angka(hak)} So'</b> sebelum laporan kelompok bisa diajukan dan disetujui. Sekarang {angka(totSo)} So'.</Peringatan>}
      {!edit && <Peringatan jenis="hijau">Daftar dan bagian mustahiq hanya bisa dilihat.{bisaSerah ? " Penyerahan zakat tetap bisa dicatat." : ""}</Peringatan>}

      {rows.map((m) => <form key={m.id} id={`m${m.id}`} action={simpan}><input type="hidden" name="kelompok_id" value={kid} /><input type="hidden" name="id" value={m.id} /></form>)}
      <form id="m-baru" action={simpan}><input type="hidden" name="kelompok_id" value={kid} /></form>

      <div className="kartu !p-0 overflow-x-auto">
        <table className="tabel tabel-isian">
          <thead><tr><th className="w-10">No</th><th>Nama</th><th>Tanggungan</th><th className="num">Fitrah (So&apos;)</th><th className="num">Maal (Rp)</th>{edit && <th></th>}<th>Penyerahan</th></tr></thead>
          <tbody>
            {rows.map((m, i) => (
              <tr key={m.id}>
                <td className="text-slate-500 text-center">{i + 1}</td>
                {edit ? <>
                  <td><input form={`m${m.id}`} name="nama" defaultValue={m.nama} className="input input-rapat min-w-44" required /></td>
                  <td><select form={`m${m.id}`} name="kategori" defaultValue={m.kategori} className="input input-rapat !w-28">{[1, 2, 3].map((k) => <option key={k} value={k}>{k} · {KAT[k]}</option>)}</select></td>
                  <td className="num"><input form={`m${m.id}`} name="bagian_fitrah_so" type="number" step="0.25" min={0} defaultValue={Number(m.bagian_fitrah_so)} className="input input-rapat !w-20" /></td>
                  <td className="num"><input form={`m${m.id}`} name="bagian_maal_rp" inputMode="numeric" defaultValue={titik(m.bagian_maal_rp)} className="input input-rapat !w-28" /></td>
                  <td className="whitespace-nowrap"><button form={`m${m.id}`} className="btn-garis !py-1 !px-3">Simpan</button>
                    <form action={hapus} className="inline"><input type="hidden" name="kelompok_id" value={kid} /><input type="hidden" name="id" value={m.id} /><button className="text-xs text-rose-600 ml-2">Hapus</button></form></td>
                </> : <>
                  <td className="font-medium">{m.nama}</td>
                  <td><span className={`lencana ${WARNA_KAT[m.kategori]}`}>{m.kategori} · {KAT[m.kategori]}</span></td>
                  <td className="num">{angka(Number(m.bagian_fitrah_so))}</td>
                  <td className="num">{rupiah(Number(m.bagian_maal_rp))}</td>
                </>}
                <td className="whitespace-nowrap">
                  {m.diserahkan
                    ? <form action={serahkan} className="flex items-center gap-2"><input type="hidden" name="kelompok_id" value={kid} /><input type="hidden" name="id" value={m.id} />
                        <span className="lencana bg-hijau-800 text-emas-300">✓ {tgl(m.diserahkan_pada)}</span>
                        {bisaSerah && <button name="aksi" value="batal" className="text-xs text-slate-500 underline">batal</button>}</form>
                    : bisaSerah
                      ? <form action={serahkan} className="flex items-center gap-1"><input type="hidden" name="kelompok_id" value={kid} /><input type="hidden" name="id" value={m.id} />
                          <input type="date" name="tanggal" defaultValue={hariIni()} className="input input-rapat !w-36" />
                          <button name="aksi" value="serahkan" className="btn-utama !py-1 !px-3">Diserahkan</button></form>
                      : <span className="lencana bg-slate-100 text-slate-500">Belum</span>}
                </td>
              </tr>
            ))}
            {edit && (
              <tr className="bg-emas-300/10">
                <td className="text-center text-tosca-600">+</td>
                <td><input form="m-baru" name="nama" placeholder="Nama mustahiq baru" className="input input-rapat min-w-44" required /></td>
                <td><select form="m-baru" name="kategori" defaultValue={1} className="input input-rapat !w-28">{[1, 2, 3].map((k) => <option key={k} value={k}>{k} · {KAT[k]}</option>)}</select></td>
                <td className="num"><input form="m-baru" name="bagian_fitrah_so" type="number" step="0.25" min={0} defaultValue={0} className="input input-rapat !w-20" /></td>
                <td className="num"><input form="m-baru" name="bagian_maal_rp" inputMode="numeric" defaultValue={0} className="input input-rapat !w-28" /></td>
                <td><button form="m-baru" className="btn-utama !py-1 !px-3">Tambah</button></td>
                <td></td>
              </tr>
            )}
            <tr className="font-semibold bg-tosca-50"><td></td><td colSpan={2}>Jumlah</td><td className="num">{angka(totSo)}</td><td className="num">{rupiah(totRp)}</td>{edit && <td></td>}<td>{sudah} dari {rows.length} diserahkan</td></tr>
          </tbody>
        </table>
        {rows.length === 0 && !edit && <p className="p-6 text-center text-slate-500 text-sm">Belum ada mustahiq.</p>}
      </div>
      <p className="text-xs text-slate-500">Tanggungan: 1 ringan, 2 sedang, 3 berat. Bagian maal per mustahiq ditetapkan desa dari hak mustahiq maal desa.</p>
    </>
  );
}
