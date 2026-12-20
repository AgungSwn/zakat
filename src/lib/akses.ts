import "server-only";
import { headers } from "next/headers";
import { sql } from "./db";

type Jenis = "buka_login" | "login" | "gagal_login" | "aktif" | "logout";

/** Catat akses aplikasi. Lokasi = perkiraan dari IP (header geolokasi Vercel), bukan GPS.
 *  `jedaMenit` > 0: lewati bila sudah ada catatan jenis sama dari akun / IP yang sama dalam jeda itu. */
export async function catatAkses(jenis: Jenis, u: { id: number; username: string } | null, opsi: { username?: string; jedaMenit?: number } = {}) {
  try {
    const h = await headers();
    const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
    const dek = (v: string | null) => { try { return v ? decodeURIComponent(v) : null; } catch { return v; } };
    const kota = dek(h.get("x-vercel-ip-city"));
    const wilayah = dek(h.get("x-vercel-ip-country-region"));
    const negara = h.get("x-vercel-ip-country");
    const perangkat = h.get("user-agent")?.slice(0, 300) ?? null;
    const jeda = opsi.jedaMenit ?? 0;
    if (jeda > 0) {
      const ada = u
        ? await sql`SELECT 1 FROM akses_log WHERE jenis=${jenis} AND pengguna_id=${u.id} AND waktu > now() - make_interval(mins => ${jeda}) LIMIT 1`
        : await sql`SELECT 1 FROM akses_log WHERE jenis=${jenis} AND ip IS NOT DISTINCT FROM ${ip} AND waktu > now() - make_interval(mins => ${jeda}) LIMIT 1`;
      if (ada.length) return;
    }
    await sql`INSERT INTO akses_log (jenis, pengguna_id, username, ip, kota, wilayah, negara, perangkat)
      VALUES (${jenis}, ${u?.id ?? null}, ${u?.username ?? opsi.username ?? null}, ${ip}, ${kota}, ${wilayah}, ${negara}, ${perangkat})`;
  } catch {
    // pencatatan tidak boleh mengganggu pemakaian aplikasi
  }
}

/** Ringkas user-agent: "HP · Chrome" / "Komputer · Edge". */
export function ringkasPerangkat(ua: string | null): string {
  if (!ua) return "-";
  const hp = /Android|iPhone|iPad|Mobile/i.test(ua);
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /WhatsApp/i.test(ua) ? "WhatsApp" : "Lainnya";
  return `${hp ? "HP" : "Komputer"}${os ? ` ${os}` : ""} · ${br}`;
}
