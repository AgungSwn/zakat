import Link from "next/link";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, catatLog, lingkupKelompok, bolehLihatKelompok, type Pengguna } from "@/lib/auth";
import { periodeAktif, pilihKelompok, ringkasanKelompok, ringkasanDesa, amilBagian, type Periode } from "@/lib/data";
import { modeRekapDesa } from "@/lib/rekapDesa";
import { simpanAmilBagian, hapusAmilBagian, isiDariPengaturan, catatSesuaiHak, belumMasukDaftar } from "@/lib/amilBagian";
import { angka, rupiah } from "@/lib/hitung";
import { PilihKelompok, Peringatan, Stat } from "@/components/ui";
import { BagianAmil } from "@/components/BagianAmil";
import { Cetak } from "@/components/Cetak";

const PATH = "/amil-kelompok";

/** Pengurus kelompok mengatur kelompoknya; admin desa kelompok di desanya; admin daerah semua. Imam hanya melihat. */
function bolehAtur(u: Pengguna, p: Periode, kelompokId: number) {
  if (p.dikunci) return false;
  if (u.peran === "kelompok") return u.kelompok_id === kelompokId;
  return u.peran === "admin_desa" || u.peran === "admin_daerah";
}

async function lingkup(f: FormData) {
  const u = await wajibLogin("kelompok", "admin_desa", "admin_daerah");
  const p = await periodeAktif();
  const k = Number(f.get("kelompok_id"));
  if (!k || !bolehAtur(u, p, k) || !(await bolehLihatKelompok(u, k))) throw new Error("Tidak boleh mengubah bagian amil kelompok ini");
  return { u, l: { periodeId: p.id, tingkat: "kelompok" as const, kelompokId: k } };
}
async function simpan(f: FormData) {
  "use server";
  const { u, l } = await lingkup(f);
  const r = await simpanAmilBagian(l, f);
  await catatLog(u, "amil_kelompok", { kelompok_id: l.kelompokId, ...r });
  revalidatePath(PATH);
}
async function hapus(f: FormData) {
  "use server";
  const { u, l } = await lingkup(f);
  await hapusAmilBagian(l, Number(f.get("id")));
  await catatLog(u, "hapus_amil_kelompok", { kelompok_id: l.kelompokId, id: f.get("id") });
  revalidatePath(PATH);
}
async function isiDaftar(f: FormData) {
  "use server";
  const { u, l } = await lingkup(f);
  await isiDariPengaturan(l);
  await catatLog(u, "amil_kelompok_dari_pengaturan", { kelompok_id: l.kelompokId });
  revalidatePath(PATH);
}
async function catatSemua(f: FormData) {
  "use server";
  const { u, l } = await lingkup(f);
  const n = await catatSesuaiHak(l, f);
  await catatLog(u, "amil_kelompok_catat_semua", { kelompok_id: l.kelompokId, n });
  revalidatePath(PATH);
}

/** Rekap sedesa: bagian amil kelompok tiap kelompok dan yang sudah diserahkan. */
async function RekapSedesa({ p, desa }: { p: Periode; desa: { id: number; nama: string } }) {
  const D = await ringkasanDesa(p, desa.id);
  const r = (await sql`SELECT b.kelompok_id, count(*)::int AS n, count(*) FILTER (WHERE b.lunas)::int AS lunas,
      COALESCE(sum(b.diserahkan_so),0)::float AS so, COALESCE(sum(b.diserahkan_rp),0)::float AS rp
    FROM amil_bagian b JOIN kelompok k ON k.id=b.kelompok_id
    WHERE b.periode_id=${p.id} AND b.tingkat='kelompok' AND k.desa_id=${desa.id} GROUP BY b.kelompok_id`) as { kelompok_id: number; n: number; lunas: number; so: number; rp: number }[];
  const baris = D.kel.map((x) => {
    const v = r.find((y) => y.kelompok_id === x.k.id);
    return { k: x.k, hakSo: x.fitrah.konversi.amilKel, hakRp: x.maal.sum.amilKel, n: v?.n ?? 0, lunas: v?.lunas ?? 0, so: v?.so ?? 0, rp: v?.rp ?? 0 };
  });
  const t = (f: (b: (typeof baris)[number]) => number) => baris.reduce((a, b) => a + f(b), 0);
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat aksen="emas" label="Bagian fitrah amil kelompok" nilai={`${angka(t((b) => b.hakSo))} So'`} />
        <Stat aksen="hijau" label="Bagian maal amil kelompok" nilai={rupiah(t((b) => b.hakRp))} />
        <Stat aksen="biru" label="Amil kelompok sedesa" nilai={`${t((b) => b.n)} orang`} />
        <Stat aksen="ungu" label="Sudah lunas" nilai={`${t((b) => b.lunas)} / ${t((b) => b.n)}`} />
      </div>
      <div className="kartu !p-0 overflow-x-auto">
        <table className="tabel tabel-ringkas tabel-angka">
          <thead><tr><th>No</th><th>Kelompok</th><th className="num">Hak (So&apos;)</th><th className="num">Hak (Rp)</th><th className="num">Amil</th><th className="num">Diserahkan (So&apos;)</th><th className="num">Diserahkan (Rp)</th><th className="num">Lunas</th></tr></thead>
          <tbody>
            {baris.map((b, i) => (
              <tr key={b.k.id}>
                <td className="text-slate-500">{i + 1}</td>
                <td><Link href={`${PATH}?k=${b.k.id}`} className="font-medium text-tosca-800 hover:underline">{b.k.nama}</Link></td>
                <td className="num">{angka(b.hakSo)}</td><td className="num">{rupiah(b.hakRp)}</td><td className="num">{b.n}</td>
                <td className="num">{angka(b.so)}</td><td className="num">{rupiah(b.rp)}</td><td className="num">{b.lunas}/{b.n}</td>
              </tr>
            ))}
            {baris.length === 0 && <tr><td colSpan={8} className="text-slate-500">Desa ini belum punya kelompok.</td></tr>}
            <tr className="font-semibold bg-tosca-50">
              <td colSpan={2}>Jumlah</td><td className="num">{angka(t((b) => b.hakSo))}</td><td className="num">{rupiah(t((b) => b.hakRp))}</td><td className="num">{t((b) => b.n)}</td>
              <td className="num">{angka(t((b) => b.so))}</td><td className="num">{rupiah(t((b) => b.rp))}</td><td className="num">{t((b) => b.lunas)}/{t((b) => b.n)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500 px-1 print:hidden">Klik nama kelompok untuk melihat pembagian per orang.</p>
    </>
  );
}

export default async function AmilKelompok({ searchParams }: { searchParams: Promise<{ d?: string; k?: string }> }) {
  const u = await wajibLogin("kelompok", "imam", "admin_desa", "admin_daerah");
  const sp = await searchParams;
  const p = await periodeAktif();
  const { ks, dipilih, desas, desaDipilih } = await pilihKelompok(lingkupKelompok(u), sp.k, sp.d);
  const R = modeRekapDesa(u, sp.k, desas, desaDipilih);
  if (R.rekap) return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Bagian Amil Kelompok Sedesa · Desa {R.desaAktif!.nama} {p.tahun}</h1><Cetak /></div>
      <PilihKelompok ks={ks} path={PATH} desas={R.pilDesa} desaDipilih={R.desaAktif} />
      <RekapSedesa p={p} desa={R.desaAktif!} />
    </>
  );
  if (!dipilih) return <><PilihKelompok ks={ks} path={PATH} desas={R.pilDesa} desaDipilih={R.desaAktif} /><Peringatan>{desas ? "Desa ini belum punya kelompok." : "Akun belum terhubung ke kelompok."}</Peringatan></>;
  const { lk, fitrah: F, maal: M } = await ringkasanKelompok(p, dipilih);
  const l = { periodeId: p.id, tingkat: "kelompok" as const, kelompokId: dipilih.id };
  const [rows, belum] = await Promise.all([amilBagian(p, "kelompok", dipilih.id), belumMasukDaftar(l)]);
  const edit = bolehAtur(u, p, dipilih.id);
  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Bagian Amil Kelompok {dipilih.nama} {p.tahun}</h1><Cetak /></div>
      <div className="print:hidden"><PilihKelompok ks={ks} dipilih={dipilih} path={PATH} desas={R.pilDesa} desaDipilih={R.desaAktif} /></div>
      <BagianAmil rows={rows} so={F.konversi.amilKel} harga={Number(lk.harga_jual_per_so) || undefined} rp={M.sum.amilKel}
        rincianRp={[{ label: "dari zakat maal", nilai: M.sum.amilKel }]} edit={edit}
        simpan={simpan} hapus={hapus} isiDaftar={isiDaftar} catatSemua={catatSemua}
        tersembunyi={{ kelompok_id: dipilih.id }} sebutan="amil kelompok" daftarPengaturan={belum} />
    </>
  );
}
