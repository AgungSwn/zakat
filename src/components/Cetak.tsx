"use client";
export function Cetak() {
  return <button type="button" onClick={() => window.print()} className="btn-garis print:hidden">Cetak</button>;
}
