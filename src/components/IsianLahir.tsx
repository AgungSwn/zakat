"use client";
import { useState } from "react";
import { hitungUmur } from "@/lib/hitung";

/** Tanggal lahir + umur. Umur terisi otomatis dari tanggal lahir; bila tanggal kosong, umur boleh diisi manual. */
export function IsianLahir({ tgl, umur }: { tgl?: string | null; umur?: number | null }) {
  const [t, setT] = useState(tgl ?? "");
  const [u, setU] = useState(umur != null ? String(umur) : "");
  const otomatis = t ? String(hitungUmur(t)) : null;
  return (
    <>
      <div className="baris-form"><label className="label-kiri">Tanggal lahir</label>
        <input name="tanggal_lahir" type="date" className="input" value={t} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setT(e.target.value)} /></div>
      <div className="baris-form"><label className="label-kiri">Umur {otomatis && <span className="text-tosca-600">(otomatis)</span>}</label>
        <input name="umur" type="number" min={0} max={130} className={`input !w-24 ${otomatis ? "bg-tosca-50" : ""}`} value={otomatis ?? u} readOnly={!!otomatis}
          placeholder="—" onChange={(e) => setU(e.target.value)} title={otomatis ? "Dihitung dari tanggal lahir" : undefined} /></div>
    </>
  );
}
