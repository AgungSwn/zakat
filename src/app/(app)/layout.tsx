import { PantauSetoran } from "@/components/PantauSetoran";
import { NotifChat } from "@/components/NotifChat";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { wajibLogin, hapusSesi, penggunaSaatIni } from "@/lib/auth";
import { Nav, type ItemNav } from "@/components/Nav";
import { sql } from "@/lib/db";
import { catatAkses } from "@/lib/akses";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { periodeAktif, daftarTahun, COOKIE_TAHUN } from "@/lib/data";
import { ruangUntuk, belumDibaca } from "@/lib/chat";

async function keluar() {
  "use server";
  const u = await penggunaSaatIni();
  if (u) await catatAkses("logout", u);
  await hapusSesi();
  redirect("/login");
}

/** Pilih tahun yang dilihat. Tahun lampau hanya-baca; tahun terbaru menghapus pilihan. */
async function pilihTahun(f: FormData) {
  "use server";
  await wajibLogin();
  const t = Number(f.get("tahun"));
  const ada = await daftarTahun();
  const c = await cookies();
  if (!ada.includes(t) || t === ada[0]) c.delete(COOKIE_TAHUN);
  else c.set(COOKIE_TAHUN, String(t), { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 12 });
  revalidatePath("/", "layout");
}

const NAMA_PERAN = { admin_daerah: "Admin Daerah", admin_desa: "Admin Desa", kelompok: "Pengurus Kelompok", operator: "Operator" } as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok", "operator");
  await catatAkses("aktif", u, { jedaMenit: 30 });
  const operator = u.peran === "operator";
  const items: ItemNav[] = operator ? [{ href: "/pantau", label: "Pantau Akses", ikon: "dokumen" }] : [
    { href: "/", label: "Beranda", ikon: "rumah" },
    { href: "/muzaki", label: "Daftar Muzaki", ikon: "orang" },
    { href: "/maal", label: "Zakat Maal", ikon: "koin" },
    { href: "/mustahiq", label: "Mustahiq", ikon: "tangan" },
    { href: "/laporan", label: "Lap. Kelompok", ikon: "dokumen" },
  ];
  const daerah = u.peran === "admin_daerah";
  if (u.peran === "admin_desa" || daerah) items.push({ href: "/desa", label: "Lap. Desa", ikon: "desa" });
  if (daerah) items.splice(1, 0, { href: "/daerah", label: "Rekap Daerah", ikon: "dokumen" });
  // Bagian amil per orang: kelompok (pengurus, desa, daerah), desa (admin desa), daerah (admin daerah)
  if (u.peran === "kelompok") items.push({ href: "/amil-kelompok", label: "Bagian Amil", ikon: "amil", pendek: "Amil" });
  else items.push({ href: "/amil-kelompok", label: "Amil Kelompok", ikon: "amil", pendek: "Amil Kel." });
  if (u.peran === "admin_desa") items.push({ href: "/amil", label: "Amil Desa", ikon: "amil", pendek: "Amil Desa" });
  if (daerah) items.push({ href: "/amil-daerah", label: "Amil Daerah", ikon: "amil", pendek: "Amil Daerah" });
  if (daerah) items.push({ href: "/daftar-amil", label: "Daftar Amil", ikon: "amil", pendek: "Daftar Amil" });
  if (daerah) items.push({ href: "/distribusi", label: "Distribusi Maal", ikon: "koin" });
  if (!operator) {
    // Chat antar amil sejalur (kelompok ↔ desa ↔ daerah), dengan jumlah pesan belum dibaca. Ditaruh di depan supaya terlihat di menu bawah HP.
    const belum = await belumDibaca(u, await ruangUntuk(u)).catch(() => ({} as Record<string, number>));
    items.splice(1, 0, { href: "/chat", label: "Chat Amil", ikon: "chat", pendek: "Chat", badge: Object.values(belum).reduce((a, b) => a + b, 0) });
  }
  if (daerah) items.push({ href: "/status-pengguna", label: "Pantau User", ikon: "orang", pendek: "Pantau" });
  if (daerah) items.push({ href: "/pengaturan", label: "Pengaturan", ikon: "gir" });
  const wilayah = u.nama_desa ? `Desa ${u.nama_desa}` : "Tingkat Daerah";
  const DAERAH = "Daerah Malang Kota";
  // Baris di bawah judul sesuai tingkat akun
  const tingkat = u.kelompok_id != null ? "Tingkat Kelompok" : u.nama_desa ? "Tingkat Desa" : "Tingkat Daerah";
  const [p, tahuns] = operator ? [null, [] as number[]] : await Promise.all([periodeAktif(), daftarTahun()]);
  const PilihTahun = ({ gelap }: { gelap?: boolean }) => tahuns.length > 1 && p ? (
    <form action={pilihTahun} className="flex items-center gap-1 text-xs" aria-label="Pilih tahun">
      {tahuns.map((t) => (
        <button key={t} name="tahun" value={t} aria-pressed={t === Number(p.tahun)}
          className={`rounded-full px-2.5 py-0.5 font-semibold ring-1 transition ${t === Number(p.tahun)
            ? (gelap ? "bg-emas-300 text-hijau-900 ring-emas-300" : "bg-tosca-600 text-white ring-tosca-600")
            : (gelap ? "text-white/80 ring-white/30 hover:bg-white/10" : "text-tosca-700 ring-tosca-200 hover:bg-tosca-50")}`}>{t}</button>
      ))}
    </form>
  ) : null;
  const kel = u.kelompok_id ? (await sql`SELECT nama FROM kelompok WHERE id = ${u.kelompok_id}`)[0]?.nama : null;
  return (
    <div className="md:flex min-h-screen">
      <aside className="teks-3d hidden md:flex md:w-64 flex-col gap-4 p-4 latar-hijau text-white sticky top-0 h-screen shrink-0 overflow-hidden">
        <div className="absolute inset-0 pola-gelap pointer-events-none" />
        <div className="relative shrink-0 flex items-center gap-3 pb-4 border-b border-white/10">
          <img src="/logo.png" alt="Logo Zakat" className="h-12 w-12 drop-shadow-lg" />
          <div className="leading-tight"><div className="judul-3d font-extrabold text-white text-[24px] leading-none tracking-wide whitespace-nowrap">AMIL ZAKAT</div><div className="sub-emas text-sm tracking-wide mt-1 whitespace-nowrap">{DAERAH}</div>{tingkat && <div className="text-[11px] text-white/70">{tingkat}</div>}</div>
        </div>
        <div className="relative flex-1 min-h-0 overflow-y-auto gulir-tipis -mr-2 pr-2"><Nav items={items} jenis="samping" /></div>
        <div className="relative shrink-0 rounded-xl bg-white/10 p-3 text-xs text-white/80"><div className="garis-emas h-0.5 w-10 rounded mb-2" />{u.nama}<br /><span className="text-emas-300">{NAMA_PERAN[u.peran]}</span><br /><a href="/sandi" className="inline-block mt-2 text-white/70 underline underline-offset-2 hover:text-white">Ganti sandi</a></div>
      </aside>
      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-10 max-md:latar-hijau md:bg-white/70 backdrop-blur border-b border-tosca-100 max-md:border-emas-400/40 px-4 md:px-8 py-3 flex items-center justify-between">
          <div className="md:hidden flex items-center gap-2 font-semibold text-white"><img src="/logo.png" alt="" className="h-10 w-10" /><span className="leading-tight min-w-0"><span className="judul-3d block font-extrabold text-[19px] leading-none tracking-wide whitespace-nowrap">AMIL ZAKAT</span><span className="sub-emas block text-[11px] tracking-wide mt-0.5 whitespace-nowrap">{DAERAH}</span>{tingkat && <span className="block text-[10px] font-normal text-white/70 truncate">{tingkat}</span>}</span></div>
          <div className="hidden md:flex items-center gap-3 text-sm text-slate-500"><span>{NAMA_PERAN[u.peran]}{kel ? ` · ${kel}` : ""} · {wilayah}</span><PilihTahun /></div>
          <form action={keluar} className="flex items-center gap-3">
            <a href="/sandi" className="md:hidden text-xs text-white/80 underline underline-offset-2">Sandi</a>
            <span className="text-sm text-slate-600 hidden md:inline">{u.nama}</span>
            <button className="btn-garis !py-1 !px-3 max-md:!border-white/40 max-md:!text-white">Keluar</button>
          </form>
        </header>
        {tahuns.length > 1 && <div className="md:hidden latar-hijau px-4 pb-2 -mt-px flex justify-end"><PilihTahun gelap /></div>}
        <main className="p-4 md:p-8 pb-24 md:pb-8 space-y-4 max-w-6xl">
          {p?.lampau && (
            <form action={pilihTahun} className="kartu nuansa-ungu flex flex-wrap items-center gap-3 text-sm">
              <div className="flex-1 min-w-56">Sedang melihat data <b>tahun {p.tahun}</b>. Data tahun lampau hanya bisa dilihat dan dicetak, tidak bisa diubah.</div>
              <button name="tahun" value={tahuns[0]} className="btn-utama !py-1.5">Kembali ke tahun {tahuns[0]}</button>
            </form>
          )}
          {children}{!operator && <PantauSetoran />}{!operator && <Suspense><NotifChat pantauAkses={daerah} /></Suspense>}</main>
      </div>
      <Nav items={items} jenis="bawah" />
    </div>
  );
}
