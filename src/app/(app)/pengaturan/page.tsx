import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { sql } from "@/lib/db";
import { wajibLogin, catatLog, lingkupKelompok, bolehLihatKelompok, namaTampil, type Pengguna } from "@/lib/auth";
import { periodeTerbaru as periodeAktif, daftarKelompok, laporanKelompok, daftarDesa } from "@/lib/data";
import { Peringatan } from "@/components/ui";
import { hurufJudul, titik } from "@/lib/hitung";
import { TabAmil } from "./Amil";

const TAB = [["aturan", "Aturan zakat"], ["desa", "Desa"], ["kelompok", "Kelompok"], ["pengguna", "Pengguna"], ["amil", "Amil"], ["tahun", "Tahun baru"]] as const;

const P = (v: FormDataEntryValue | null) => Number(String(v ?? "0").replace(",", ".")) / 100;
const N = (v: FormDataEntryValue | null) => Number(String(v ?? "0").replace(/\D/g, "") || 0);

async function simpanPeriode(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_daerah");
  const p = await periodeAktif();
  const k = [P(f.get("sb")), P(f.get("mus")), P(f.get("ak")), P(f.get("ade")), P(f.get("ada"))];
  const d = [P(f.get("dsb")), P(f.get("dmus")), P(f.get("dade")), P(f.get("dada"))];
  const sum = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) * 10000);
  if (sum(k) !== 10000 || sum(d) !== 10000) redirect("/pengaturan?tab=aturan&e=persen");
  await sql`UPDATE periode SET harga_emas_per_gram=${N(f.get("emas"))}, nisab_gram=${Number(String(f.get("nisab") ?? "85").replace(",", "."))}, kadar_maal=${P(f.get("kadar"))},
    pct_sb_daerah=${k[0]}, pct_mustahiq=${k[1]}, pct_amil_kelompok=${k[2]}, pct_amil_desa=${k[3]}, pct_amil_daerah=${k[4]},
    desa_pct_sb_daerah=${d[0]}, desa_pct_mustahiq=${d[1]}, desa_pct_amil_desa=${d[2]}, desa_pct_amil_daerah=${d[3]},
    dikunci=${f.get("dikunci") === "on"} WHERE id=${p.id}`;
  await catatLog(u, "ubah_periode", Object.fromEntries(f));
  revalidatePath("/", "layout");
  redirect("/pengaturan?tab=aturan&ok=1");
}

/** Simpan semua desa sekaligus (isian bernama ki_<id> / nama_<id>). */
async function simpanDesa(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_daerah");
  const daerah = u.peran === "admin_daerah";
  for (const [key, val] of f.entries()) {
    const m = /^ki_(\d+)$/.exec(key);
    if (!m) continue;
    const did = Number(m[1]);
    if (!daerah && did !== u.desa_id) continue;
    await sql`UPDATE desa SET nama_ki_desa=${hurufJudul(String(val ?? "")) || null} WHERE id=${did}`;
    const nama = String(f.get(`nama_${did}`) ?? "").trim();
    if (daerah && nama) await sql`UPDATE desa SET nama=${nama} WHERE id=${did}`;
  }
  await catatLog(u, "ubah_desa", Object.fromEntries(f));
  revalidatePath("/", "layout");
  redirect("/pengaturan?tab=desa&ok=1");
}

/** Nama KI (imam) tiap kelompok, diatur admin daerah seperti Nama KI Desa. */
async function simpanKiKelompok(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_daerah");
  const p = await periodeAktif();
  for (const [key, val] of f.entries()) {
    const m = /^kik_(\d+)$/.exec(key);
    if (!m) continue;
    const kid = Number(m[1]);
    await laporanKelompok(p.id, kid);
    await sql`UPDATE laporan_kelompok SET nama_ki_kelompok=${hurufJudul(String(val ?? "")) || null} WHERE periode_id=${p.id} AND kelompok_id=${kid}`;
  }
  await catatLog(u, "ubah_ki_kelompok", Object.fromEntries(f));
  revalidatePath("/", "layout");
  redirect("/pengaturan?tab=kelompok&ok=1");
}

async function tambahKelompok(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_daerah");
  const nama = String(f.get("nama") ?? "").trim();
  const did = u.peran === "admin_daerah" ? Number(f.get("did")) : u.desa_id!;
  if (!nama || !did) return;
  await sql`INSERT INTO kelompok (kode, nama, urutan, desa_id) VALUES (${nama.toUpperCase().replace(/\W/g, "").slice(0, 6) + Date.now() % 1000}, ${nama},
    (SELECT COALESCE(MAX(urutan), 0) + 1 FROM kelompok WHERE desa_id = ${did}), ${did})`;
  await catatLog(u, "tambah_kelompok", { nama });
  revalidatePath("/pengaturan");
}

async function simpanPengguna(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_daerah");
  const daerah = u.peran === "admin_daerah";
  const id = f.get("id") ? Number(f.get("id")) : null;
  const peran = String(f.get("peran"));
  const kid0 = f.get("kelompok_id") ? Number(f.get("kelompok_id")) : null;
  const kid = peran === "admin_desa" || peran === "admin_daerah" || peran === "operator" ? null : kid0;
  const pw = String(f.get("password") ?? "");
  if (!["admin_desa", "kelompok", "imam", ...(daerah ? ["admin_daerah", "operator"] : [])].includes(peran)) return;
  if (peran === "kelompok" && !kid) redirect("/pengaturan?tab=pengguna&e=kel");
  if (kid && !(await bolehLihatKelompok(u, kid))) throw new Error("Tidak berhak");
  // desa pengguna: dari kelompoknya, atau pilihan desa (admin daerah), atau desa admin sendiri
  const did = peran === "admin_daerah" || peran === "operator" ? null
    : kid ? Number((await sql`SELECT desa_id FROM kelompok WHERE id=${kid}`)[0].desa_id)
    : daerah ? (f.get("desa_id") ? Number(f.get("desa_id")) : null) : u.desa_id;
  if (peran !== "admin_daerah" && peran !== "operator" && !did) redirect("/pengaturan?tab=pengguna&e=desa");
  if (id && !daerah) {
    const lama = (await sql`SELECT desa_id, peran FROM pengguna WHERE id=${id}`)[0];
    if (!lama || lama.desa_id !== u.desa_id || lama.peran === "admin_daerah") throw new Error("Tidak berhak");
  }
  if (pw && pw.length < 5) redirect("/pengaturan?tab=pengguna&e=pw");
  const hash = pw ? await bcrypt.hash(pw, 10) : null;
  if (id) {
    // akun KI desa tidak mengirim isian nama (namanya dari Pengaturan desa): nama lama dipertahankan
    await sql`UPDATE pengguna SET nama=COALESCE(NULLIF(${String(f.get("nama") ?? "").trim()}, ''), nama), peran=${peran}, kelompok_id=${kid}, desa_id=${did}, aktif=${f.get("aktif") === "on"},
      password_hash=COALESCE(${hash}, password_hash) WHERE id=${id}`;
  } else {
    if (!hash) redirect("/pengaturan?tab=pengguna&e=pw");
    await sql`INSERT INTO pengguna (username, nama, password_hash, peran, kelompok_id, desa_id) VALUES (${String(f.get("username")).trim().toLowerCase()}, ${String(f.get("nama") ?? "").trim() || String(f.get("username")).trim()}, ${hash}, ${peran}, ${kid}, ${did})`;
  }
  await catatLog(u, "ubah_pengguna", { id, username: f.get("username"), peran, kid });
  revalidatePath("/pengaturan");
}

async function periodeBaru(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_daerah");
  const p = await periodeAktif();
  const tahun = p.tahun + 1;
  const salin = f.get("salin") === "on";
  const salinMustahiq = f.get("salin_mustahiq") === "on";
  const baru = (await sql`INSERT INTO periode (tahun, harga_emas_per_gram, nisab_gram, kadar_maal, pct_sb_daerah, pct_mustahiq, pct_amil_kelompok, pct_amil_desa, pct_amil_daerah,
      desa_pct_sb_daerah, desa_pct_mustahiq, desa_pct_amil_desa, desa_pct_amil_daerah, nama_ki_desa)
    SELECT ${tahun}, harga_emas_per_gram, nisab_gram, kadar_maal, pct_sb_daerah, pct_mustahiq, pct_amil_kelompok, pct_amil_desa, pct_amil_daerah,
      desa_pct_sb_daerah, desa_pct_mustahiq, desa_pct_amil_desa, desa_pct_amil_daerah, nama_ki_desa FROM periode WHERE id=${p.id}
    ON CONFLICT (tahun) DO NOTHING RETURNING id`)[0];
  if (!baru) redirect("/pengaturan?tab=tahun&e=ada");
  await sql`INSERT INTO laporan_kelompok (periode_id, kelompok_id, uang_per_so, harga_jual_per_so, nama_ki_kelompok)
    SELECT ${baru.id}, kelompok_id, uang_per_so, harga_jual_per_so, nama_ki_kelompok FROM laporan_kelompok WHERE periode_id=${p.id}`;
  if (salin) await sql`INSERT INTO muzaki (periode_id, kelompok_id, no_urut, nama, tanggal_lahir, umur, kategori, status_keluarga, bentuk, jumlah_so, nominal_uang)
    SELECT ${baru.id}, kelompok_id, no_urut, nama, tanggal_lahir,
      CASE WHEN tanggal_lahir IS NOT NULL THEN date_part('year', age(current_date, tanggal_lahir))::int WHEN umur IS NULL THEN NULL ELSE umur+1 END, kategori, status_keluarga, bentuk, jumlah_so, nominal_uang FROM muzaki WHERE periode_id=${p.id}`;
  // salinan mulai dari status Daftar; hubungan KK ikut disalin lewat no_urut
  if (salin) await sql`UPDATE muzaki n SET kk_id = nk.id FROM muzaki o, muzaki ok, muzaki nk
    WHERE n.periode_id=${baru.id} AND o.periode_id=${p.id} AND o.kelompok_id=n.kelompok_id AND o.no_urut=n.no_urut
      AND ok.id=o.kk_id AND nk.periode_id=${baru.id} AND nk.kelompok_id=ok.kelompok_id AND nk.no_urut=ok.no_urut`;
  // mustahiq: nama & tanggungan disalin; bagian fitrah/maal dan status penyerahan mulai dari nol
  if (salinMustahiq) await sql`INSERT INTO mustahiq (periode_id, kelompok_id, nama, kategori)
    SELECT ${baru.id}, kelompok_id, nama, kategori FROM mustahiq WHERE periode_id=${p.id} ORDER BY id`;
  await sql`UPDATE periode SET dikunci = true WHERE id=${p.id}`;
  await catatLog(u, "periode_baru", { tahun, salin, salinMustahiq });
  revalidatePath("/", "layout");
  redirect("/pengaturan?tab=tahun&ok=1");
}

const pc = (v: unknown) => Math.round(Number(v) * 10000) / 100;

export default async function Pengaturan({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string; tab?: string; a?: string; d?: string }> }) {
  const u = await wajibLogin("admin_daerah");
  const daerah = u.peran === "admin_daerah";
  const sp = await searchParams;
  const tab = TAB.find(([t]) => t === sp.tab)?.[0] ?? "aturan";
  const p = await periodeAktif();
  const ks = await daftarKelompok(lingkupKelompok(u));
  const lks = await Promise.all(ks.map((k) => laporanKelompok(p.id, k.id)));
  const ds = daerah ? await daftarDesa() : ((await sql`SELECT id, kode, nama, nama_ki_desa FROM desa WHERE id=${u.desa_id}`) as Awaited<ReturnType<typeof daftarDesa>>);
  const users = (await sql`SELECT p.id, p.username, ${namaTampil}, p.peran, p.kelompok_id, p.desa_id, p.aktif FROM pengguna p
    LEFT JOIN desa d ON d.id = p.desa_id LEFT JOIN kelompok k ON k.id = p.kelompok_id
    WHERE ${daerah}::boolean OR (p.desa_id = ${u.desa_id}::int AND p.peran <> 'admin_daerah')
    ORDER BY d.urutan NULLS FIRST, p.peran, k.urutan NULLS FIRST, p.username`) as any[];
  const namaDesa = (id: number | null) => ds.find((d) => d.id === id)?.nama ?? "Daerah";
  const err = { persen: "Jumlah persentase harus tepat 100%.", kel: "Pengguna kelompok wajib memilih kelompok.", pw: "Kata sandi minimal 5 karakter.", ada: "Periode tahun berikutnya sudah ada.", desa: "Pilih desa untuk pengguna ini." }[sp.e ?? ""];
  const kOpt = daerah
    ? <>{ds.filter((d) => ks.some((k) => k.desa_id === d.id)).map((d) => <optgroup key={d.id} label={`Desa ${d.nama}`}>{ks.filter((k) => k.desa_id === d.id).map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}</optgroup>)}</>
    : <>{ks.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}</>;
  const dOpt = <>{ds.map((d) => <option key={d.id} value={d.id}>{d.nama}</option>)}</>;
  const pOpt = <><option value="kelompok">Kelompok</option><option value="imam">Imam</option><option value="admin_desa">Admin desa</option>{daerah && <option value="admin_daerah">Admin daerah</option>}{daerah && <option value="operator">Operator (pantau akses)</option>}</>;
  return (
    <>
      <h1 className="judul">Pengaturan · Tahun {p.tahun}</h1>
      {err && <Peringatan jenis="merah">{err}</Peringatan>}
      {sp.ok && <Peringatan jenis="hijau">Tersimpan.</Peringatan>}
      <nav className="tab-bar">
        {TAB.map(([t, l]) => <a key={t} href={`/pengaturan?tab=${t}`} className={tab === t ? "aktif" : ""}>{l}</a>)}
      </nav>

      {tab === "aturan" && daerah && <form action={simpanPeriode} className="kartu space-y-4">
        <h2 className="font-semibold text-tosca-800">Aturan zakat (berlaku untuk semua kelompok)</h2>
        <div className="baris-isian">
          <div className="w-40"><label className="label whitespace-nowrap">Harga emas 24K / gram</label><input inputMode="numeric" name="emas" defaultValue={titik(p.harga_emas_per_gram)} className="input" /></div>
          <div className="lebar-angka akhiran"><label className="label">Nisab</label><input inputMode="decimal" name="nisab" defaultValue={String(Number(p.nisab_gram)).replace(".", ",")} className="input" /><span>gr</span></div>
          <div className="lebar-persen akhiran"><label className="label">Kadar maal</label><input inputMode="decimal" name="kadar" defaultValue={String(pc(p.kadar_maal)).replace(".", ",")} className="input" /><span>%</span></div>
        </div>
        <div>
          <div className="text-sm font-medium text-tosca-700 mb-1">Pembagian zakat lewat kelompok (fitrah & maal) · total 100%</div>
          <div className="baris-isian">
            {[["sb", "SB Daerah", p.pct_sb_daerah], ["mus", "Mustahiq", p.pct_mustahiq], ["ak", "Amil Kelompok", p.pct_amil_kelompok], ["ade", "Amil Desa", p.pct_amil_desa], ["ada", "Amil Daerah", p.pct_amil_daerah]].map(([n, l, v]) => (
              <div key={n} className="lebar-persen akhiran"><label className="label whitespace-nowrap">{l}</label><input inputMode="decimal" name={n} defaultValue={String(pc(v)).replace(".", ",")} className="input" /><span>%</span></div>))}
          </div>
        </div>
        <div>
          <div className="text-sm font-medium text-tosca-700 mb-1">Pembagian maal yang masuk langsung ke desa · total 100%</div>
          <div className="baris-isian">
            {[["dsb", "SB Daerah", p.desa_pct_sb_daerah], ["dmus", "Mustahiq", p.desa_pct_mustahiq], ["dade", "Amil Desa", p.desa_pct_amil_desa], ["dada", "Amil Daerah", p.desa_pct_amil_daerah]].map(([n, l, v]) => (
              <div key={n} className="lebar-persen akhiran"><label className="label whitespace-nowrap">{l}</label><input inputMode="decimal" name={n} defaultValue={String(pc(v)).replace(".", ",")} className="input" /><span>%</span></div>))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="dikunci" defaultChecked={p.dikunci} /> Kunci periode (semua data jadi hanya-baca)</label>
        <button className="btn-utama">Simpan aturan</button>
      </form>}

      {tab === "desa" && <form action={simpanDesa} className="kartu space-y-3">
        <div className="flex items-center justify-between gap-2"><h2 className="font-semibold text-tosca-800">{daerah ? "Desa" : `Desa ${u.nama_desa}`}</h2><button className="btn-utama !py-1.5">Simpan semua</button></div>
        <div className="overflow-x-auto"><table className="tabel tabel-isian">
          <thead><tr><th className="w-10">No</th><th>Nama desa</th><th>Nama KI Desa</th></tr></thead>
          <tbody>{ds.map((d, i) => (
            <tr key={d.id}><td className="text-slate-500">{i + 1}</td>
              <td>{daerah ? <input name={`nama_${d.id}`} defaultValue={d.nama} className="input input-rapat !w-56" /> : d.nama}</td>
              <td><input name={`ki_${d.id}`} defaultValue={d.nama_ki_desa ?? ""} placeholder="—" className="input input-rapat !w-64" /></td></tr>
          ))}</tbody>
        </table></div>
      </form>}

      {tab === "kelompok" && <section className="kartu space-y-3">
        <form id="f-ki-kelompok" action={simpanKiKelompok} />
        <div className="flex items-center justify-between gap-2"><h2 className="font-semibold text-tosca-800">Kelompok</h2>{ks.length > 0 && <button form="f-ki-kelompok" className="btn-utama !py-1.5">Simpan nama KI</button>}</div>
        {ks.length === 0 ? <p className="text-sm text-slate-500">Belum ada kelompok.</p> : (
          <div className="overflow-x-auto"><table className="tabel">
            <thead><tr><th className="w-10">No</th><th>Kelompok</th>{daerah && <th>Desa</th>}<th>Nama KI Kelompok</th><th className="num">Nominal min. uang / So&apos;</th><th className="num">Harga jual beras akhir / So&apos;</th></tr></thead>
            <tbody>{ks.map((k, i) => (
              <tr key={k.id}><td className="text-slate-500">{i + 1}</td><td className="font-medium">{k.nama}</td>{daerah && <td className="text-slate-500">{k.nama_desa}</td>}
                <td><input form="f-ki-kelompok" name={`kik_${k.id}`} defaultValue={lks[i].nama_ki_kelompok ?? ""} placeholder="—" className="input input-rapat !w-56" /></td>
                <td className="num text-slate-600">{lks[i].uang_per_so ? titik(lks[i].uang_per_so) : <span className="text-rose-500 italic">belum diisi</span>}</td>
                <td className="num text-slate-600">{titik(lks[i].harga_jual_per_so)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        <p className="text-xs text-slate-500">Nama KI kelompok diatur di sini oleh admin daerah, dan jadi nama akun imam kelompok itu (seperti KI desa). Angka di tabel otomatis dan tidak bisa diubah dari daerah: nominal minimum uang dan harga jual beras akhir per So&apos; diatur oleh kelompok masing-masing di menu Lap. Kelompok.</p>
        <form action={tambahKelompok} className="baris-isian pt-1">{daerah && <select name="did" className="input input-rapat lebar-pilih">{dOpt}</select>}<input name="nama" placeholder="Nama kelompok baru" className="input input-rapat lebar-nama" /><button className="btn-garis !py-1.5 whitespace-nowrap">Tambah kelompok</button></form>
      </section>}

      {tab === "pengguna" && <section className="kartu space-y-3">
        <h2 className="font-semibold text-tosca-800">Pengguna</h2>
        <p className="text-xs text-slate-500">Imam dengan kelompok = KI kelompok (menyetujui laporan kelompoknya); namanya mengikuti Nama KI Kelompok di tab Kelompok. Imam tanpa kelompok = KI desa (melihat semua kelompok di desanya dan laporan desa); namanya mengikuti Nama KI Desa di tab Desa. Admin desa otomatis bernama "Amil Desa &lt;desa&gt;" dan pengurus kelompok "Amil Kelompok &lt;kelompok&gt;". Kosongkan kata sandi bila tidak ingin mengganti.</p>
        {users.map((x) => <form key={x.id} id={`f-u${x.id}`} action={simpanPengguna}><input type="hidden" name="id" value={x.id} /></form>)}
        <div className="overflow-x-auto"><table className="tabel tabel-isian">
          <thead><tr><th>Username</th>{daerah && <th>Desa</th>}<th>Nama</th><th>Peran</th><th>Kelompok</th><th>Sandi baru</th><th>Aktif</th><th></th></tr></thead>
          <tbody>{users.map((x) => {
            const f = `f-u${x.id}`;
            return (
              <tr key={x.id}>
                <td className="font-medium">{x.username}</td>
                {daerah && <td><select form={f} name="desa_id" defaultValue={x.desa_id ?? ""} className="input input-rapat !w-32"><option value="">— daerah</option>{dOpt}</select></td>}
                <td>{x.peran !== "admin_daerah"
                  ? <span className="inline-block w-36 text-slate-600" title="Nama otomatis: Amil Desa / Amil Kelompok / Nama KI">{x.nama}</span>
                  : <input form={f} name="nama" defaultValue={x.nama} className="input input-rapat !w-36" />}</td>
                <td><select form={f} name="peran" defaultValue={x.peran} className="input input-rapat !w-32">{pOpt}</select></td>
                <td><select form={f} name="kelompok_id" defaultValue={x.kelompok_id ?? ""} className="input input-rapat !w-36"><option value="">—</option>{kOpt}</select></td>
                <td><input form={f} name="password" type="password" className="input input-rapat !w-24" autoComplete="new-password" /></td>
                <td className="text-center"><input form={f} type="checkbox" name="aktif" defaultChecked={x.aktif} /></td>
                <td><button form={f} className="btn-garis !py-1 !px-3">Simpan</button></td>
              </tr>
            );
          })}</tbody>
        </table></div>
        <form action={simpanPengguna} className="baris-isian border-t border-tosca-200 pt-3">
          <div className="w-32"><label className="label">Username baru</label><input name="username" className="input input-rapat" required /></div>
          <div className="lebar-nama"><label className="label">Nama</label><input name="nama" className="input input-rapat" placeholder="otomatis kecuali admin daerah" /></div>
          <div className="w-36"><label className="label">Peran</label><select name="peran" className="input input-rapat">{pOpt}</select></div>
          {daerah && <div className="w-40"><label className="label">Desa</label><select name="desa_id" className="input input-rapat"><option value="">— daerah</option>{dOpt}</select></div>}
          <div className="w-44"><label className="label">Kelompok</label><select name="kelompok_id" className="input input-rapat"><option value="">—</option>{kOpt}</select></div>
          <div className="w-32"><label className="label">Kata sandi</label><input name="password" type="password" className="input input-rapat" required minLength={5} /></div>
          <button className="btn-utama !py-1.5">Tambah pengguna</button>
        </form>
      </section>}

      {tab === "amil" && <TabAmil a={sp.a} d={sp.d} />}

      {tab === "tahun" && daerah && <form action={periodeBaru} className="kartu space-y-2">
        <h2 className="font-semibold text-tosca-800">Buka tahun {p.tahun + 1}</h2>
        <p className="text-sm text-slate-600">Tahun {p.tahun} akan dikunci. Aturan dan harga ikut disalin.</p>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="salin" defaultChecked /> Salin daftar muzaki sebagai awal (umur +1)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="salin_mustahiq" defaultChecked /> Salin daftar mustahiq sebagai awal (nama &amp; tanggungan; bagian fitrah diisi lagi)</label>
        <p className="text-xs text-slate-500">Semua data yang disalin tetap bisa diubah dan dihapus di tahun baru. Data tahun {p.tahun} tetap bisa dilihat lewat pilihan tahun di atas.</p>
        <button className="btn-garis">Buka tahun baru</button>
      </form>}
    </>
  );
}
