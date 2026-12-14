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
      <div><label className="label">Tanggal lahir</label>
        <input name="tanggal_lahir" type="date" className="input" value={t} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setT(e.target.value)} /></div>
      <div><label className="label">Umur {otomatis && <span className="text-tosca-600">(otomatis)</span>}</label>
        <input name="umur" type="number" min={0} max={130} className={`input ${otomatis ? "bg-tosca-50" : ""}`} value={otomatis ?? u} readOnly={!!otomatis}
          placeholder="otomatis" onChange={(e) => setU(e.target.value)} title={otomatis ? "Dihitung dari tanggal lahir" : undefined} /></div>
    </>
  );
}
