import Link from "next/link";
import type { Kelompok } from "@/lib/data";
import { Ikon, type NamaIkon } from "./Ikon";

const WARNA: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
  diajukan: "bg-amber-100 text-amber-800 ring-1 ring-amber-200",
  disetujui: "bg-sky-100 text-sky-800 ring-1 ring-sky-200",
  diterima: "bg-hijau-800 text-emas-300 ring-1 ring-emas-400/50",
};
const TEKS: Record<string, string> = {
  draft: "Draft", diajukan: "Menunggu imam", disetujui: "Disetujui imam", diterima: "Diterima desa",
};

export function Status({ s }: { s: string }) {
  return <span className={`lencana ${WARNA[s] ?? ""}`}>{TEKS[s] ?? s}</span>;
}

export function PilihKelompok({ ks, dipilih, path }: { ks: Kelompok[]; dipilih?: Kelompok; path: string }) {
  if (ks.length <= 1) return null;
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
      {ks.map((k) => (
        <Link key={k.id} href={`${path}?k=${k.id}`}
          className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm border ${k.id === dipilih?.id ? "bg-gradient-to-r from-hijau-700 to-tosca-500 text-white border-transparent shadow-md" : "bg-white border-tosca-200 text-tosca-800 hover:bg-tosca-100"}`}>
          {k.nama}
        </Link>
      ))}
    </div>
  );
}

export function Peringatan({ children, jenis = "kuning" }: { children: React.ReactNode; jenis?: "kuning" | "merah" | "hijau" }) {
  const c = jenis === "merah" ? "bg-rose-50 text-rose-800 border-rose-200" : jenis === "hijau" ? "bg-tosca-50 text-tosca-800 border-tosca-200" : "bg-amber-50 text-amber-900 border-amber-200";
  return <div className={`rounded-xl border px-3 py-2 text-sm ${c}`}>{children}</div>;
}

const AKSEN = {
  hijau: "from-hijau-800 to-hijau-600 text-emas-300",
  emas: "from-emas-500 to-emas-300 text-hijau-900",
  tosca: "from-tosca-600 to-tosca-400 text-white",
} as const;

export function Stat({ label, nilai, sub, ikon, aksen = "tosca" }: { label: string; nilai: React.ReactNode; sub?: React.ReactNode; ikon?: NamaIkon; aksen?: keyof typeof AKSEN }) {
  return (
    <div className="kartu !p-4 relative overflow-hidden">
      <div className={`absolute -right-6 -top-6 h-20 w-20 rounded-full bg-gradient-to-br opacity-10 ${AKSEN[aksen]}`} />
      <div className="flex items-start gap-3">
        {ikon && <div className={`shrink-0 grid place-items-center h-10 w-10 rounded-xl bg-gradient-to-br shadow-md ${AKSEN[aksen]}`}><Ikon n={ikon} /></div>}
        <div className="min-w-0">
          <div className="text-xs text-slate-500">{label}</div>
          <div className="text-[15px] sm:text-lg md:text-xl font-semibold text-hijau-900 tabular-nums whitespace-nowrap">{nilai}</div>
          {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
        </div>
      </div>
    </div>
  );
}
