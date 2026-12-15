import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { sql } from "@/lib/db";
import { wajibLogin, catatLog } from "@/lib/auth";
import { Peringatan } from "@/components/ui";

async function gantiSandi(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok", "imam", "operator");
  const lama = String(f.get("lama") ?? "");
  const baru = String(f.get("baru") ?? "");
  const ulang = String(f.get("ulang") ?? "");
  if (baru.length < 5) redirect("/sandi?e=pendek");
  if (baru !== ulang) redirect("/sandi?e=beda");
  const r = (await sql`SELECT password_hash FROM pengguna WHERE id = ${u.id}`)[0];
  if (!r || !(await bcrypt.compare(lama, r.password_hash))) redirect("/sandi?e=lama");
  await sql`UPDATE pengguna SET password_hash = ${await bcrypt.hash(baru, 10)} WHERE id = ${u.id}`;
  await catatLog(u, "ganti_sandi", {});
  redirect("/sandi?ok=1");
}

export default async function GantiSandi({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok", "imam", "operator");
  const sp = await searchParams;
  const err = { pendek: "Sandi baru minimal 5 karakter.", beda: "Ulangi sandi baru tidak sama.", lama: "Sandi lama salah." }[sp.e ?? ""];
  return (
    <>
      <h1 className="judul">Ganti Sandi</h1>
      {err && <Peringatan jenis="merah">{err}</Peringatan>}
      {sp.ok && <Peringatan jenis="hijau">Sandi berhasil diganti.</Peringatan>}
      <form action={gantiSandi} className="kartu space-y-3 max-w-sm">
        <div className="text-sm text-slate-500">Akun: <b className="text-hijau-900">{u.username}</b></div>
        <div><label className="label">Sandi lama</label><input name="lama" type="password" className="input" autoComplete="current-password" required /></div>
        <div><label className="label">Sandi baru</label><input name="baru" type="password" className="input" autoComplete="new-password" required minLength={5} /></div>
        <div><label className="label">Ulangi sandi baru</label><input name="ulang" type="password" className="input" autoComplete="new-password" required minLength={5} /></div>
        <button className="btn-utama">Simpan sandi</button>
      </form>
    </>
  );
}
