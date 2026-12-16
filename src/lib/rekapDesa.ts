import "server-only";
import { tingkatDesa, type Pengguna } from "./auth";

/**
 * Model pilihan desa/kelompok di halaman data: klik nama desa (tanpa ?k) = rekap sedesa,
 * klik nama kelompok (?k=id) = data kelompok itu. Berlaku untuk admin daerah dan admin/KI desa.
 * Admin/KI desa mendapat satu pil nama desanya sendiri.
 */
export function modeRekapDesa(u: Pengguna, k: string | undefined, desas?: { id: number; nama: string }[], desaDipilih?: { id: number; nama: string }) {
  const daerah = u.peran === "admin_daerah";
  const bolehRekap = daerah || tingkatDesa(u);
  const desaSendiri = !daerah && tingkatDesa(u) && u.desa_id != null ? { id: u.desa_id, nama: u.nama_desa ?? "" } : undefined;
  const pilDesa = (desas ?? (desaSendiri ? [desaSendiri] : undefined));
  const desaAktif = desaDipilih ?? desaSendiri;
  const rekap = bolehRekap && (!k || k === "rekap") && !!desaAktif;
  return { bolehRekap, rekap, pilDesa, desaAktif };
}
