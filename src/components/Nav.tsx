"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ikon, type NamaIkon } from "./Ikon";

export type ItemNav = { href: string; label: string; ikon: NamaIkon; /** label menu bawah (HP); bawaan: kata terakhir label */ pendek?: string; /** jumlah belum dibaca */ badge?: number };

export function Nav({ items, jenis }: { items: ItemNav[]; jenis: "samping" | "bawah" }) {
  const path = usePathname();
  const aktif = (h: string) => (h === "/" ? path === "/" : path === h || path.startsWith(h + "/"));
  if (jenis === "samping")
    return (
      <nav className="flex flex-col gap-1">
        {items.map((i) => (
          <Link key={i.href} href={i.href}
            className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${aktif(i.href) ? "bg-white/15 text-white font-medium shadow-inner ring-1 ring-emas-400/40" : "text-white/75 hover:bg-white/10 hover:text-white"}`}>
            <span className={aktif(i.href) ? "text-emas-400" : "text-white/60 group-hover:text-emas-400"}><Ikon n={i.ikon} /></span> {i.label}
            {!!i.badge && <span className="ml-auto grid place-items-center min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-semibold">{i.badge}</span>}
          </Link>
        ))}
      </nav>
    );
  return (
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-tosca-100 shadow-[0_-6px_20px_-10px_rgba(11,61,39,0.25)] flex overflow-x-auto">
        {items.map((i) => (
          <Link key={i.href} href={i.href}
            className={`flex-1 min-w-[68px] flex flex-col items-center gap-0.5 py-2 text-[11px] ${aktif(i.href) ? "text-hijau-800 font-semibold" : "text-slate-500"}`}>
            <span className={`relative grid place-items-center h-7 w-12 rounded-full ${aktif(i.href) ? "bg-gradient-to-r from-hijau-700 to-tosca-500 text-emas-300" : ""}`}><Ikon n={i.ikon} />{!!i.badge && <span className="absolute -top-1 right-1 grid place-items-center min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold">{i.badge}</span>}</span> {i.pendek ?? i.label.split(" ").slice(-1)[0]}
          </Link>
        ))}
      </nav>
  );
}
