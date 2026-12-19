import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { sql } from "@/lib/db";
import { buatSesi, penggunaSaatIni } from "@/lib/auth";
import { catatAkses } from "@/lib/akses";

async function masuk(form: FormData) {
  "use server";
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const rows = await sql`SELECT id, password_hash FROM pengguna WHERE username = ${username} AND aktif AND peran <> 'imam'`;
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash))) {
    await catatAkses("gagal_login", null, { username });
    redirect("/login?e=1");
  }
  await buatSesi(u.id);
  await catatAkses("login", { id: u.id, username });
  redirect("/");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (await penggunaSaatIni()) redirect("/");
  const { e } = await searchParams;
  if (!e) await catatAkses("buka_login", null, { jedaMenit: 30 });
  return (
    <main className="min-h-screen grid place-items-center p-4 latar-hijau relative overflow-hidden">
      <div className="absolute inset-0 pola-gelap" />
      <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-tosca-300/20 blur-3xl" />
      <form action={masuk} className="kartu relative w-full max-w-sm space-y-4 !p-6 shadow-2xl">
        <div className="garis-emas h-1 w-16 rounded-full mx-auto -mt-2" />
        <div className="text-center space-y-1">
          <img src="/logo.png" alt="Logo Zakat" className="mx-auto h-28 w-28" />
          <h1 className="judul-3d text-[27.5px] leading-none font-extrabold tracking-wide">AMIL ZAKAT</h1>
          <div className="sub-emas text-base tracking-wide mt-1">Daerah Malang Kota</div>
          <p className="text-sm text-slate-500">Masuk untuk mengelola data zakat</p>
        </div>
        {e && <p className="text-sm text-rose-600 bg-rose-50 rounded-xl p-2">Nama pengguna atau kata sandi salah.</p>}
        <div><label className="label">Nama pengguna</label><input name="username" className="input" autoComplete="username" required /></div>
        <div><label className="label">Kata sandi</label><input name="password" type="password" className="input" autoComplete="current-password" required /></div>
        <button className="btn-utama w-full">Masuk</button>
      </form>
    </main>
  );
}
