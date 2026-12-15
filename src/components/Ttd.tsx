import { jam } from "@/lib/hitung";

/** Kolom tanda tangan cetak: label + jabatan, ruang tanda tangan, lalu nama, dapukan dan jam. */
export function Ttd({ label, jabatan, nama, dapukan, pada }: {
  label: string; jabatan: string; nama?: string | null; dapukan?: string | null; pada?: string | null;
}) {
  return (
    <div className="text-center text-sm leading-snug">
      <div>{label}</div>
      <div>{jabatan}</div>
      <div className="h-16" />
      <div className="font-semibold">{nama || "………………………"}</div>
      {dapukan && <div>{dapukan}</div>}
      {pada && <div>Jam : {jam(pada)}</div>}
    </div>
  );
}
