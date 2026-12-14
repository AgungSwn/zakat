import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { sql } from "@/lib/db";
import { wajibLogin, catatLog } from "@/lib/auth";
import { periodeAktif, daftarKelompok, laporanKelompok } from "@/lib/data";
import { Peringatan } from "@/components/ui";
import { hurufJudul } from "@/lib/hitung";

const P = (v: FormDataEntryValue | null) => Number(String(v ?? "0").replace(",", ".")) / 100;
const N = (v: FormDataEntryValue | null) => Number(String(v ?? "0").replace(/\D/g, "") || 0);

async function simpanPeriode(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_desa");
  const p = await periodeAktif();
  const k = [P(f.get("sb")), P(f.get("mus")), P(f.get("ak")), P(f.get("ade")), P(f.get("ada"))];
  const d = [P(f.get("dsb")), P(f.get("dmus")), P(f.get("dade")), P(f.get("dada"))];
  const sum = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) * 10000);
  if (sum(k) !== 10000 || sum(d) !== 10000) redirect("/pengaturan?e=persen");
  await sql`UPDATE periode SET harga_emas_per_gram=${N(f.get("emas"))}, nisab_gram=${Number(f.get("nisab"))}, kadar_maal=${P(f.get("kadar"))},
    pct_sb_daerah=${k[0]}, pct_mustahiq=${k[1]}, pct_amil_kelompok=${k[2]}, pct_amil_desa=${k[3]}, pct_amil_daerah=${k[4]},
    desa_pct_sb_daerah=${d[0]}, desa_pct_mustahiq=${d[1]}, desa_pct_amil_desa=${d[2]}, desa_pct_amil_daerah=${d[3]},
    nama_ki_desa=${hurufJudul(String(f.get("ki") ?? "")) || null}, dikunci=${f.get("dikunci") === "on"} WHERE id=${p.id}`;
  await catatLog(u, "ubah_periode", Object.fromEntries(f));
  revalidatePath("/", "layout");
  redirect("/pengaturan?ok=1");
}

async function simpanKelompok(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_desa");
  const p = await periodeAktif();
  const kid = Number(f.get("kid"));
  await sql`UPDATE kelompok SET nama=${String(f.get("nama")).trim()} WHERE id=${kid}`;
  await sql`UPDATE laporan_kelompok SET uang_per_so=${N(f.get("uang"))}, harga_jual_per_so=${N(f.get("jual"))} WHERE periode_id=${p.id} AND kelompok_id=${kid}`;
  await catatLog(u, "ubah_kelompok", Object.fromEntries(f));
  revalidatePath("/pengaturan");
}

async function tambahKelompok(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_desa");
  const nama = String(f.get("nama") ?? "").trim();
  if (!nama) return;
  await sql`INSERT INTO kelompok (kode, nama, urutan) VALUES (${nama.toUpperCase().replace(/\W/g, "").slice(0, 6) + Date.now() % 1000}, ${nama}, 99)`;
  await catatLog(u, "tambah_kelompok", { nama });
  revalidatePath("/pengaturan");
}

async function simpanPengguna(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_desa");
  const id = f.get("id") ? Number(f.get("id")) : null;
  const peran = String(f.get("peran"));
  const kid = f.get("kelompok_id") ? Number(f.get("kelompok_id")) : null;
  const pw = String(f.get("password") ?? "");
  if (!["admin_desa", "kelompok", "imam"].includes(peran)) return;
  if (peran === "kelompok" && !kid) redirect("/pengaturan?e=kel");
  if (pw && pw.length < 5) redirect("/pengaturan?e=pw");
  const hash = pw ? await bcrypt.hash(pw, 10) : null;
  if (id) {
    await sql`UPDATE pengguna SET nama=${String(f.get("nama"))}, peran=${peran}, kelompok_id=${peran === "admin_desa" ? null : kid}, aktif=${f.get("aktif") === "on"},
      password_hash=COALESCE(${hash}, password_hash) WHERE id=${id}`;
  } else {
    if (!hash) redirect("/pengaturan?e=pw");
    await sql`INSERT INTO pengguna (username, nama, password_hash, peran, kelompok_id) VALUES (${String(f.get("username")).trim().toLowerCase()}, ${String(f.get("nama"))}, ${hash}, ${peran}, ${peran === "admin_desa" ? null : kid})`;
  }
  await catatLog(u, "ubah_pengguna", { id, username: f.get("username"), peran, kid });
  revalidatePath("/pengaturan");
}

async function periodeBaru(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_desa");
  const p = await periodeAktif();
  const tahun = p.tahun + 1;
  const salin = f.get("salin") === "on";
  const baru = (await sql`INSERT INTO periode (tahun, harga_emas_per_gram, nisab_gram, kadar_maal, pct_sb_daerah, pct_mustahiq, pct_amil_kelompok, pct_amil_desa, pct_amil_daerah,
      desa_pct_sb_daerah, desa_pct_mustahiq, desa_pct_amil_desa, desa_pct_amil_daerah, nama_ki_desa)
    SELECT ${tahun}, harga_emas_per_gram, nisab_gram, kadar_maal, pct_sb_daerah, pct_mustahiq, pct_amil_kelompok, pct_amil_desa, pct_amil_daerah,
      desa_pct_sb_daerah, desa_pct_mustahiq, desa_pct_amil_desa, desa_pct_amil_daerah, nama_ki_desa FROM periode WHERE id=${p.id}
    ON CONFLICT (tahun) DO NOTHING RETURNING id`)[0];
  if (!baru) redirect("/pengaturan?e=ada");
  await sql`INSERT INTO laporan_kelompok (periode_id, kelompok_id, uang_per_so, harga_jual_per_so, nama_ki_kelompok)
    SELECT ${baru.id}, kelompok_id, uang_per_so, harga_jual_per_so, nama_ki_kelompok FROM laporan_kelompok WHERE periode_id=${p.id}`;
  if (salin) await sql`INSERT INTO muzaki (periode_id, kelompok_id, no_urut, nama, umur, kategori, status_keluarga, bentuk, jumlah_so, nominal_uang)
    SELECT ${baru.id}, kelompok_id, no_urut, nama, CASE WHEN umur IS NULL THEN NULL ELSE umur+1 END, kategori, status_keluarga, bentuk, jumlah_so, nominal_uang FROM muzaki WHERE periode_id=${p.id}`;
  await sql`UPDATE periode SET dikunci = true WHERE id=${p.id}`;
  await catatLog(u, "periode_baru", { tahun, salin });
  revalidatePath("/", "layout");
  redirect("/pengaturan?ok=1");
}

const pc = (v: unknown) => Math.round(Number(v) * 10000) / 100;

export default async function Pengaturan({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  await wajibLogin("admin_desa");
  const sp = await searchParams;
  const p = await periodeAktif();
  const ks = await daftarKelompok(null);
  const lks = await Promise.all(ks.map((k) => laporanKelompok(p.id, k.id)));
  const users = (await sql`SELECT id, username, nama, peran, kelompok_id, aktif FROM pengguna p ORDER BY peran, (SELECT urutan FROM kelompok k WHERE k.id = p.kelompok_id) NULLS FIRST, username`) as any[];
  const err = { persen: "Jumlah persentase harus tepat 100%.", kel: "Pengguna kelompok wajib memilih kelompok.", pw: "Kata sandi minimal 5 karakter.", ada: "Periode tahun berikutnya sudah ada." }[sp.e ?? ""];
  const kOpt = <>{ks.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}</>;
  return (
    <>
      <h1 className="judul">Pengaturan · Tahun {p.tahun}</h1>
      {err && <Peringatan jenis="merah">{err}</Peringatan>}
      {sp.ok && <Peringatan jenis="hijau">Tersimpan.</Peringatan>}

      <form action={simpanPeriode} className="kartu space-y-4">
        <h2 className="font-semibold text-tosca-800">Aturan zakat (berlaku untuk semua kelompok)</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div><label className="label">Harga emas 24K / gram (Rp)</label><input name="emas" defaultValue={p.harga_emas_per_gram} className="input" /></div>
          <div><label className="label">Nisab (gram)</label><input name="nisab" defaultValue={Number(p.nisab_gram)} className="input" /></div>
          <div><label className="label">Kadar zakat maal (%)</label><input name="kadar" defaultValue={pc(p.kadar_maal)} className="input" /></div>
          <div><label className="label">Nama KI Desa</label><input name="ki" defaultValue={p.nama_ki_desa ?? ""} className="input" /></div>
        </div>
        <div>
          <div className="text-sm font-medium text-tosca-700 mb-1">Pembagian zakat lewat kelompok (fitrah & maal) · total 100%</div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[["sb", "SB Daerah", p.pct_sb_daerah], ["mus", "Mustahiq", p.pct_mustahiq], ["ak", "Amil Kelompok", p.pct_amil_kelompok], ["ade", "Amil Desa", p.pct_amil_desa], ["ada", "Amil Daerah", p.pct_amil_daerah]].map(([n, l, v]) => (
              <div key={n}><label className="label">{l} (%)</label><input name={n} defaultValue={pc(v)} className="input" /></div>))}
          </div>
        </div>
        <div>
          <div className="text-sm font-medium text-tosca-700 mb-1">Pembagian maal yang masuk langsung ke desa · total 100%</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[["dsb", "SB Daerah", p.desa_pct_sb_daerah], ["dmus", "Mustahiq", p.desa_pct_mustahiq], ["dade", "Amil Desa", p.desa_pct_amil_desa], ["dada", "Amil Daerah", p.desa_pct_amil_daerah]].map(([n, l, v]) => (
              <div key={n}><label className="label">{l} (%)</label><input name={n} defaultValue={pc(v)} className="input" /></div>))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="dikunci" defaultChecked={p.dikunci} /> Kunci periode (semua data jadi hanya-baca)</label>
        <button className="btn-utama">Simpan aturan</button>
      </form>

      <section className="kartu space-y-3">
        <h2 className="font-semibold text-tosca-800">Kelompok</h2>
        <div className="divide-y divide-tosca-100">
          {ks.map((k, i) => (
            <form key={k.id} action={simpanKelompok} className="py-2 grid grid-cols-2 md:grid-cols-4 gap-2 items-end">
              <input type="hidden" name="kid" value={k.id} />
              <div><label className="label">Nama</label><input name="nama" defaultValue={k.nama} className="input" /></div>
              <div><label className="label">Titipan uang / So' (Rp)</label><input name="uang" defaultValue={lks[i].uang_per_so} className="input" /></div>
              <div><label className="label">Harga jual beras / So' (Rp)</label><input name="jual" defaultValue={lks[i].harga_jual_per_so} className="input" /></div>
              <button className="btn-garis">Simpan</button>
            </form>
          ))}
        </div>
        <form action={tambahKelompok} className="flex gap-2"><input name="nama" placeholder="Nama kelompok baru" className="input" /><button className="btn-garis whitespace-nowrap">Tambah kelompok</button></form>
      </section>

      <section className="kartu space-y-3">
        <h2 className="font-semibold text-tosca-800">Pengguna</h2>
        <p className="text-xs text-slate-500">Imam dengan kelompok = KI kelompok (menyetujui laporan kelompoknya). Imam tanpa kelompok = KI desa (melihat semua dan laporan desa). Kosongkan kata sandi bila tidak ingin mengganti.</p>
        <div className="divide-y divide-tosca-100">
          {users.map((x) => (
            <form key={x.id} action={simpanPengguna} className="py-2 grid grid-cols-2 md:grid-cols-7 gap-2 items-end">
              <input type="hidden" name="id" value={x.id} />
              <div><label className="label">Username</label><div className="text-sm py-2 font-mono">{x.username}</div></div>
              <div><label className="label">Nama</label><input name="nama" defaultValue={x.nama} className="input" /></div>
              <div><label className="label">Peran</label><select name="peran" defaultValue={x.peran} className="input"><option value="admin_desa">Admin desa</option><option value="kelompok">Kelompok</option><option value="imam">Imam</option></select></div>
              <div><label className="label">Kelompok</label><select name="kelompok_id" defaultValue={x.kelompok_id ?? ""} className="input"><option value="">— (desa)</option>{kOpt}</select></div>
              <div><label className="label">Sandi baru</label><input name="password" type="password" className="input" autoComplete="new-password" /></div>
              <label className="flex items-center gap-1 text-sm pb-2"><input type="checkbox" name="aktif" defaultChecked={x.aktif} /> Aktif</label>
              <button className="btn-garis">Simpan</button>
            </form>
          ))}
        </div>
        <form action={simpanPengguna} className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end border-t border-tosca-200 pt-3">
          <div><label className="label">Username baru</label><input name="username" className="input" required /></div>
          <div><label className="label">Nama</label><input name="nama" className="input" required /></div>
          <div><label className="label">Peran</label><select name="peran" className="input"><option value="kelompok">Kelompok</option><option value="imam">Imam</option><option value="admin_desa">Admin desa</option></select></div>
          <div><label className="label">Kelompok</label><select name="kelompok_id" className="input"><option value="">— (desa)</option>{kOpt}</select></div>
          <div><label className="label">Kata sandi</label><input name="password" type="password" className="input" required minLength={5} /></div>
          <button className="btn-utama">Tambah pengguna</button>
        </form>
      </section>

      <form action={periodeBaru} className="kartu space-y-2">
        <h2 className="font-semibold text-tosca-800">Buka tahun {p.tahun + 1}</h2>
        <p className="text-sm text-slate-600">Tahun {p.tahun} akan dikunci. Aturan dan harga ikut disalin.</p>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="salin" defaultChecked /> Salin daftar muzaki sebagai awal (umur +1)</label>
        <button className="btn-garis">Buka tahun baru</button>
      </form>
    </>
  );
}
