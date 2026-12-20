"use client";
import { useState } from "react";
import { cariMirip } from "@/lib/namaMirip";

export type NamaAda = { id: number; nama: string; ket: string };

/**
 * Isian nama muzaki dengan peringatan langsung bila nama sudah ada / mirip di kelompok ini.
 * Bila ada yang mirip, amil wajib mencentang "Tetap simpan" sebelum bisa menyimpan.
 */
export function IsianNama({ daftar, awal, kecuali, autoFocus }: { daftar: NamaAda[]; awal?: string; kecuali?: number; autoFocus?: boolean }) {
  const [nama, setNama] = useState(awal ?? "");
  // saat mengubah muzaki, nama yang tidak diganti tidak perlu diperingatkan
  const diganti = nama.trim() !== (awal ?? "").trim();
  const mirip = nama.trim().length >= 3 && diganti ? cariMirip(nama, daftar, kecuali).slice(0, 5) : [];
  const ada = mirip.some((m) => m.tingkat === "sama");
  return (
    <div className="space-y-1.5">
      <input name="nama" className="input" value={nama} onChange={(e) => setNama(e.target.value)} required autoFocus={autoFocus} placeholder="Nama lengkap" autoComplete="off" />
      {mirip.length > 0 && (
        <div className={`rounded-lg border px-2.5 py-2 text-xs space-y-1 ${ada ? "border-red-300 bg-red-50 text-red-800" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
          <div className="font-semibold">{ada ? "⚠ Nama ini sudah tercatat di kelompok ini:" : "⚠ Ada nama yang mirip di kelompok ini:"}</div>
          <ul className="list-disc pl-4">
            {mirip.map((m) => <li key={m.id}><b>{m.nama}</b>{m.ket && <span className="opacity-75"> · {m.ket}</span>}{m.tingkat === "sama" ? "" : " (mirip)"}</li>)}
          </ul>
          <label className="flex items-start gap-1.5 pt-1 cursor-pointer font-medium">
            <input type="checkbox" name="tetap" value="1" required className="mt-0.5" />
            <span>Ini orang yang berbeda, tetap simpan</span>
          </label>
        </div>
      )}
    </div>
  );
}
