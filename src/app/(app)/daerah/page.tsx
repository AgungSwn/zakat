import { wajibLogin } from "@/lib/auth";
import { periodeAktif } from "@/lib/data";
import { RekapDaerah } from "@/components/RekapDaerah";
import { Cetak } from "@/components/Cetak";

export default async function HalamanDaerah() {
  await wajibLogin("admin_daerah");
  const p = await periodeAktif();
  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Rekap Daerah Malang Kota {p.tahun}</h1><Cetak /></div>
      <RekapDaerah p={p} />
    </>
  );
}
