import { revalidatePath } from "next/cache";
import { wajibLogin, catatLog } from "@/lib/auth";
import { periodeAktif, ringkasanDaerah, amilBagian } from "@/lib/data";
import { simpanAmilBagian, hapusAmilBagian, isiDariPengaturan, catatSesuaiHak, belumMasukDaftar } from "@/lib/amilBagian";
import { rupiah } from "@/lib/hitung";
import { BagianAmil } from "@/components/BagianAmil";
import { Cetak } from "@/components/Cetak";

const PATH = "/amil-daerah";

async function lingkup() {
  const u = await wajibLogin("admin_daerah");
  const p = await periodeAktif();
  if (p.dikunci) throw new Error("Periode dikunci");
  return { u, l: { periodeId: p.id, tingkat: "daerah" as const, kelompokId: null } };
}
async function simpan(f: FormData) {
  "use server";
  const { u, l } = await lingkup();
  const r = await simpanAmilBagian(l, f);
  await catatLog(u, "amil_daerah", r);
  revalidatePath(PATH);
}
async function hapus(f: FormData) {
  "use server";
  const { u, l } = await lingkup();
  await hapusAmilBagian(l, Number(f.get("id")));
  await catatLog(u, "hapus_amil_daerah", { id: f.get("id") });
  revalidatePath(PATH);
}
async function isiDaftar() {
  "use server";
  const { u, l } = await lingkup();
  await isiDariPengaturan(l);
  await catatLog(u, "amil_daerah_dari_pengaturan", {});
  revalidatePath(PATH);
}
async function catatSemua(f: FormData) {
  "use server";
  const { u, l } = await lingkup();
  const n = await catatSesuaiHak(l, f);
  await catatLog(u, "amil_daerah_catat_semua", { n });
  revalidatePath(PATH);
}

export default async function AmilDaerah() {
  await wajibLogin("admin_daerah");
  const p = await periodeAktif();
  const { baris, total } = await ringkasanDaerah(p);
  const l = { periodeId: p.id, tingkat: "daerah" as const, kelompokId: null };
  const [rows, belum] = await Promise.all([amilBagian(p, "daerah"), belumMasukDaftar(l)]);
  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Bagian Amil Daerah {p.tahun}</h1><Cetak /></div>
      <BagianAmil rows={rows} rp={total.amilDaerah}
        rincianRp={[{ label: "fitrah", nilai: total.amilDaerahFitrah }, { label: "maal", nilai: total.amilDaerahMaal }]}
        edit={!p.dikunci} simpan={simpan} hapus={hapus} isiDaftar={isiDaftar} catatSemua={catatSemua}
        tersembunyi={{}} sebutan="amil daerah" daftarPengaturan={belum} />
      <details open className="kartu">
        <summary className="cursor-pointer font-semibold text-tosca-800">Asal bagian amil daerah per desa</summary>
        <div className="overflow-x-auto mt-2">
          <table className="tabel tabel-ringkas tabel-angka">
            <thead><tr><th>No</th><th>Desa</th><th className="num">Dari fitrah (Rp)</th><th className="num">Dari maal (Rp)</th><th className="num">Jumlah (Rp)</th></tr></thead>
            <tbody>
              {baris.map((b, i) => (
                <tr key={b.desa.id}><td className="text-slate-500">{i + 1}</td><td className="font-medium">{b.desa.nama}</td>
                  <td className="num">{rupiah(b.amilDaerahFitrah)}</td><td className="num">{rupiah(b.amilDaerahMaal)}</td><td className="num">{rupiah(b.amilDaerah)}</td></tr>
              ))}
              <tr className="font-semibold bg-tosca-50"><td colSpan={2}>Jumlah</td><td className="num">{rupiah(total.amilDaerahFitrah)}</td><td className="num">{rupiah(total.amilDaerahMaal)}</td><td className="num">{rupiah(total.amilDaerah)}</td></tr>
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
