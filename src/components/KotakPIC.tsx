import { jam } from "@/lib/hitung";

/** Kotak serah terima: "Telah diserahkan/diterima oleh", nama, jabatan amil, dapukan, jam. */
export function KotakPIC({ jenis, nama, jabatan, dapukan, pada, menunggu }: {
  jenis: "serah" | "terima"; nama?: string | null; jabatan: string; dapukan?: string | null; pada?: string | null; menunggu?: string;
}) {
  const serah = jenis === "serah";
  return (
    <div className={`rounded-xl border p-3 ${serah ? "border-amber-200 bg-amber-50/60" : "border-tosca-200 bg-tosca-50/60"}`}>
      <div className={`text-xs font-semibold tracking-wide ${serah ? "text-amber-800" : "text-tosca-800"}`}>{serah ? "Telah diserahkan oleh" : "Telah diterima oleh"}</div>
      {pada ? (
        <div className="mt-1 leading-snug">
          <div className="font-semibold text-hijau-900">{nama ?? "-"}</div>
          <div className="text-sm text-slate-700">{jabatan}</div>
          {dapukan && <div className="text-sm text-slate-700">{dapukan}</div>}
          <div className="text-xs text-slate-600 mt-0.5">{serah ? "Disetor" : "Diterima"} jam : {jam(pada)}</div>
        </div>
      ) : <div className="mt-1 text-sm text-slate-500">{menunggu ?? "Belum"}</div>}
    </div>
  );
}
