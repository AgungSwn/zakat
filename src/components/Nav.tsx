"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type ItemNav = { href: string; label: string; ikon: keyof typeof IKON };

const IKON = {
  rumah: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  orang: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0",
  koin: "M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zm-8 3v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6m-16 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6",
  tangan: "M7 11V6a2 2 0 1 1 4 0v5m0-1V4a2 2 0 1 1 4 0v7m0-2a2 2 0 1 1 4 0v4a8 8 0 0 1-8 8h-1a6 6 0 0 1-6-6v-2a2 2 0 1 1 4 0",
  dokumen: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  desa: "M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6",
  amil: "M12 2l3 6 6 .9-4.5 4.3 1 6.3L12 16.6 6.5 19.5l1-6.3L3 8.9 9 8z",
  gir: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
};

function Ikon({ n }: { n: keyof typeof IKON }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={IKON[n]} />
    </svg>
  );
}

export function Nav({ items, jenis }: { items: ItemNav[]; jenis: "samping" | "bawah" }) {
  const path = usePathname();
  const aktif = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  if (jenis === "samping")
    return (
      <nav className="flex flex-col gap-1">
        {items.map((i) => (
          <Link key={i.href} href={i.href}
            className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${aktif(i.href) ? "bg-tosca-400 text-white" : "text-tosca-900 hover:bg-tosca-100"}`}>
            <Ikon n={i.ikon} /> {i.label}
          </Link>
        ))}
      </nav>
    );
  return (
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-tosca-100 flex overflow-x-auto">
        {items.map((i) => (
          <Link key={i.href} href={i.href}
            className={`flex-1 min-w-[68px] flex flex-col items-center gap-0.5 py-2 text-[11px] ${aktif(i.href) ? "text-tosca-600 font-semibold" : "text-slate-500"}`}>
            <Ikon n={i.ikon} /> {i.label.split(" ").slice(-1)[0]}
          </Link>
        ))}
      </nav>
  );
}
