import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { sql } from "@/lib/db";
import { buatSesi, penggunaSaatIni } from "@/lib/auth";

async function masuk(form: FormData) {
  "use server";
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const rows = await sql`SELECT id, password_hash FROM pengguna WHERE username = ${username} AND aktif`;
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash))) redirect("/login?e=1");
  await buatSesi(u.id);
  redirect("/");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (await penggunaSaatIni()) redirect("/");
  const { e } = await searchParams;
  return (
    <main className="min-h-screen grid place-items-center p-4 bg-gradient-to-b from-tosca-100 to-tosca-50">
      <form action={masuk} className="kartu w-full max-w-sm space-y-4">
        <div className="text-center space-y-1">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-tosca-400 text-white grid place-items-center text-2xl font-bold">Z</div>
          <h1 className="judul">Zakat Desa Candi Badut</h1>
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
