import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { sql } from "./db";

export type Peran = "admin_desa" | "kelompok" | "imam";
export type Pengguna = {
  id: number;
  username: string;
  nama: string;
  peran: Peran;
  kelompok_id: number | null;
};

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
      SELECT id, username, nama, peran, kelompok_id FROM pengguna
      WHERE id = ${payload.uid as number} AND aktif`) as Pengguna[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function wajibLogin(...peran: Peran[]): Promise<Pengguna> {
  const u = await penggunaSaatIni();
  if (!u) redirect("/login");
  if (peran.length && !peran.includes(u.peran)) redirect("/?e=akses");
  return u;
}

/** Kelompok mana yang boleh dilihat pengguna ini. null = semua. */
export function lingkupKelompok(u: Pengguna): number | null {
  if (u.peran === "admin_desa") return null;
  if (u.peran === "imam" && u.kelompok_id == null) return null; // KI desa
  return u.kelompok_id;
}

export function bolehLihatKelompok(u: Pengguna, kelompokId: number) {
  const l = lingkupKelompok(u);
  return l == null || l === kelompokId;
}

export async function catatLog(u: Pengguna, aksi: string, detail: unknown) {
  await sql`INSERT INTO log_aktivitas (pengguna_id, aksi, detail) VALUES (${u.id}, ${aksi}, ${JSON.stringify(detail)})`;
}
