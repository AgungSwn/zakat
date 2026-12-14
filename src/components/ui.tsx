import Link from "next/link";
import type { Kelompok } from "@/lib/data";

const WARNA: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  diajukan: "bg-amber-100 text-amber-800",
  disetujui: "bg-sky-100 text-sky-800",
  diterima: "bg-tosca-200 text-tosca-900",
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
          className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm border ${k.id === dipilih?.id ? "bg-tosca-500 text-white border-tosca-500" : "bg-white border-tosca-200 text-tosca-800 hover:bg-tosca-100"}`}>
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

export function Stat({ label, nilai, sub }: { label: string; nilai: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="kartu !p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-xl font-semibold text-tosca-800 tabular-nums">{nilai}</div>
      {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
    </div>
  );
}
