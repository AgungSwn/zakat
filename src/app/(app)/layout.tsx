import { redirect } from "next/navigation";
import { wajibLogin, hapusSesi } from "@/lib/auth";
import { Nav, type ItemNav } from "@/components/Nav";
import { sql } from "@/lib/db";

async function keluar() {
  "use server";
  await hapusSesi();
  redirect("/login");
}

const NAMA_PERAN = { admin_desa: "Admin Desa", kelompok: "Pengurus Kelompok", imam: "Imam" } as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await wajibLogin();
  const imamDesa = u.peran === "imam" && u.kelompok_id == null;
  const items: ItemNav[] = [
    { href: "/", label: "Beranda", ikon: "rumah" },
    { href: "/muzaki", label: "Daftar Muzaki", ikon: "orang" },
    { href: "/maal", label: "Zakat Maal", ikon: "koin" },
    { href: "/mustahiq", label: "Mustahiq", ikon: "tangan" },
    { href: "/laporan", label: "Lap. Kelompok", ikon: "dokumen" },
  ];
  if (u.peran === "admin_desa" || imamDesa) items.push({ href: "/desa", label: "Lap. Desa", ikon: "desa" });
  if (u.peran === "admin_desa") {
    items.push({ href: "/amil", label: "Amil Desa", ikon: "amil" });
    items.push({ href: "/pengaturan", label: "Pengaturan", ikon: "gir" });
  }
  const kel = u.kelompok_id ? (await sql`SELECT nama FROM kelompok WHERE id = ${u.kelompok_id}`)[0]?.nama : null;
  return (
    <div className="md:flex min-h-screen">
      <aside className="hidden md:flex md:w-60 flex-col gap-6 p-4 bg-white border-r border-tosca-100 sticky top-0 h-screen">
        <div className="flex items-center gap-2">
          <div className="h-10 w-10 rounded-xl bg-tosca-400 text-white grid place-items-center font-bold">Z</div>
          <div className="leading-tight"><div className="font-semibold text-tosca-800">Zakat</div><div className="text-xs text-slate-500">Desa Candi Badut</div></div>
        </div>
        <Nav items={items} jenis="samping" />
      </aside>
      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-10 bg-tosca-50/90 backdrop-blur border-b border-tosca-100 px-4 md:px-8 py-3 flex items-center justify-between">
          <div className="md:hidden font-semibold text-tosca-800">Zakat Candi Badut</div>
          <div className="hidden md:block text-sm text-slate-500">{NAMA_PERAN[u.peran]}{kel ? ` · ${kel}` : imamDesa ? " · Desa" : ""}</div>
          <form action={keluar} className="flex items-center gap-3">
            <span className="text-sm text-slate-600 hidden sm:inline">{u.nama}</span>
            <button className="btn-garis !py-1 !px-3">Keluar</button>
          </form>
        </header>
        <main className="p-4 md:p-8 pb-24 md:pb-8 space-y-4 max-w-6xl">{children}</main>
      </div>
      <Nav items={items} jenis="bawah" />
    </div>
  );
}
