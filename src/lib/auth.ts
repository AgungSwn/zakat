import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { sql } from "./db";

export type Peran = "admin_daerah" | "admin_desa" | "kelompok" | "imam" | "operator";
export type Pengguna = {
  id: number;
  username: string;
  nama: string;
  peran: Peran;
  kelompok_id: number | null;
  desa_id: number | null;
  nama_desa: string | null;
};

/** Lingkup data: desa null = semua desa (daerah); kelompok null = semua kelompok di lingkup desa. */
export type Lingkup = { desa: number | null; kelompok: number | null };

/** Nama yang ditampilkan: akun KI desa (imam tanpa kelompok) memakai "Nama KI Desa" dari Pengaturan desa.
 *  Pakai di query yang menggabungkan pengguna p dengan desa d. */
// Nama tampil akun otomatis: KI desa dari desa.nama_ki_desa, KI kelompok dari nama KI kelompok tahun terbaru,
// admin desa = "Amil Desa <desa>", pengurus kelompok = "Amil Kelompok <kelompok>".
export const namaTampil = sql.unsafe(`COALESCE(CASE WHEN p.peran = 'imam' AND p.kelompok_id IS NULL THEN NULLIF(TRIM(d.nama_ki_desa), '')
  WHEN p.peran = 'imam' THEN (SELECT NULLIF(TRIM(l.nama_ki_kelompok), '') FROM laporan_kelompok l WHERE l.kelompok_id = p.kelompok_id ORDER BY l.periode_id DESC LIMIT 1)
  WHEN p.peran = 'admin_desa' AND d.nama IS NOT NULL THEN 'Amil Desa ' || d.nama
  WHEN p.peran = 'kelompok' THEN (SELECT 'Amil Kelompok ' || kx.nama FROM kelompok kx WHERE kx.id = p.kelompok_id) END, p.nama) AS nama`);

const COOKIE = "zakat_sesi";
const key = () => new TextEncoder().encode(process.env.SESSION_SECRET ?? "dev-secret-ganti");

export async function buatSesi(userId: number) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(key());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function hapusSesi() {
  (await cookies()).delete(COOKIE);
}

export async function penggunaSaatIni(): Promise<Pengguna | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    const rows = (await sql`
      SELECT p.id, p.username, ${namaTampil}, p.peran, p.kelompok_id, p.desa_id, d.nama AS nama_desa
      FROM pengguna p LEFT JOIN desa d ON d.id = p.desa_id
      WHERE p.id = ${payload.uid as number} AND p.aktif`) as Pengguna[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function wajibLogin(...peran: Peran[]): Promise<Pengguna> {
  const u = await penggunaSaatIni();
  if (!u) redirect("/login");
  // operator hanya boleh membuka halaman yang menyebut perannya (Pantau Akses)
  if (u.peran === "operator" && !peran.includes("operator")) redirect("/pantau");
  if (peran.length && !peran.includes(u.peran)) redirect("/?e=akses");
  return u;
}

/** Data mana yang boleh dilihat pengguna ini. */
export function lingkupKelompok(u: Pengguna): Lingkup {
  if (u.peran === "admin_daerah") return { desa: null, kelompok: null };
  if (u.peran === "admin_desa" || (u.peran === "imam" && u.kelompok_id == null)) return { desa: u.desa_id, kelompok: null };
  return { desa: u.desa_id, kelompok: u.kelompok_id };
}

export async function bolehLihatKelompok(u: Pengguna, kelompokId: number) {
  const l = lingkupKelompok(u);
  if (l.kelompok != null) return l.kelompok === kelompokId;
  if (l.desa == null) return true;
  const r = await sql`SELECT 1 FROM kelompok WHERE id = ${kelompokId} AND desa_id = ${l.desa}`;
  return r.length > 0;
}

/** Pengguna tingkat desa (admin desa / KI desa)? */
export const tingkatDesa = (u: Pengguna) => u.peran === "admin_desa" || (u.peran === "imam" && u.kelompok_id == null);

export async function catatLog(u: Pengguna, aksi: string, detail: unknown) {
  await sql`INSERT INTO log_aktivitas (pengguna_id, aksi, detail) VALUES (${u.id}, ${aksi}, ${JSON.stringify(detail)})`;
}
