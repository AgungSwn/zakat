import Link from "next/link";
import type { Kelompok } from "@/lib/data";
import { Ikon, type NamaIkon } from "./Ikon";

const WARNA: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
  diajukan: "bg-amber-100 text-amber-800 ring-1 ring-amber-200",
  disetujui: "bg-sky-100 text-sky-800 ring-1 ring-sky-200",
  disetor: "bg-violet-100 text-violet-800 ring-1 ring-violet-200",
  diterima: "bg-hijau-800 text-emas-300 ring-1 ring-emas-400/50",
};
const TEKS: Record<string, string> = {
  draft: "Draft", diajukan: "Belum disetor", disetujui: "Belum disetor", disetor: "Disetor ke desa", diterima: "Diterima desa",
};

/** Status laporan kelompok untuk tampilan: "disetor" bila kelompok sudah klik Setor ke desa.
 *  "diajukan"/"disetujui" tanpa setoran hanya ada di data lama (sebelum persetujuan imam dimatikan). */
export const statusLk = (lk: { status: string; disetor_pada?: unknown }) => (lk.status === "disetujui" && lk.disetor_pada ? "disetor" : lk.status);

export function Status({ s }: { s: string }) {
  return <span className={`lencana ${WARNA[s] ?? ""}`}>{TEKS[s] ?? s}</span>;
}

const PIL_AKTIF = "bg-gradient-to-r from-hijau-700 to-tosca-500 text-white border-transparent shadow-md";
const PIL_BIASA = "bg-white border-tosca-200 text-tosca-800 hover:bg-tosca-100";
/** Warna lembut bergantian untuk pilihan kelompok yang tidak aktif. */
const PIL_WARNA = [
  "bg-tosca-50 border-tosca-200 text-tosca-800 hover:bg-tosca-100",
  "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100",
  "bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100",
  "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100",
  "bg-violet-50 border-violet-200 text-violet-800 hover:bg-violet-100",
  "bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100",
];

/** Pilihan kelompok. Bila `desas` diisi (tingkat daerah), tampil pilihan desa dulu, lalu kelompok di desa itu. */
export function PilihKelompok({ ks, dipilih, path, desas, desaDipilih }: { ks: Kelompok[]; dipilih?: Kelompok; path: string; desas?: { id: number; nama: string }[]; desaDipilih?: { id: number } }) {
  return (
    <div className="space-y-2 print:hidden">
      {desas && (
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {desas.map((d) => (
            <Link key={d.id} href={`${path}?d=${d.id}`} className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium border ${d.id === desaDipilih?.id ? "bg-hijau-900 text-emas-300 border-emas-400/60 shadow-md" : PIL_BIASA}`}>
              Desa {d.nama}
            </Link>
          ))}
        </div>
      )}
      {(ks.length > 1 || desas) && ks.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {ks.map((k, i) => (
            <Link key={k.id} href={`${path}?k=${k.id}`} className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm border ${k.id === dipilih?.id ? PIL_AKTIF : PIL_WARNA[i % PIL_WARNA.length]}`}>
              {k.nama}
            </Link>
          ))}
        </div>
      )}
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
  biru: "from-sky-600 to-sky-400 text-white",
  ungu: "from-violet-500 to-violet-300 text-white",
  pink: "from-rose-400 to-pink-300 text-white",
} as const;
/** Latar kartu angka: warna lembut sesuai aksen. */
const NUANSA = { hijau: "nuansa-hijau", emas: "nuansa-emas", tosca: "nuansa-tosca", biru: "nuansa-biru", ungu: "nuansa-ungu", pink: "nuansa-pink" } as const;

export function Stat({ label, nilai, sub, ikon, aksen = "tosca" }: { label: string; nilai: React.ReactNode; sub?: React.ReactNode; ikon?: NamaIkon; aksen?: keyof typeof AKSEN }) {
  return (
    <div className={`kartu stat !p-4 relative overflow-hidden ${NUANSA[aksen]}`}>
      <div className={`absolute -right-6 -top-6 h-20 w-20 rounded-full bg-gradient-to-br opacity-10 ${AKSEN[aksen]}`} />
      <div className="flex items-start gap-3">
        {ikon && <div className={`ikon-stat shrink-0 grid place-items-center h-10 w-10 rounded-xl bg-gradient-to-br shadow-md ${AKSEN[aksen]}`}><Ikon n={ikon} /></div>}
        <div className="min-w-0">
          <div className="text-xs text-slate-500">{label}</div>
          <div className="text-[15px] sm:text-lg md:text-xl font-semibold text-hijau-900 tabular-nums whitespace-nowrap">{nilai}</div>
          {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
        </div>
      </div>
    </div>
  );
}
