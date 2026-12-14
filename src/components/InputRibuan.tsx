"use client";
import { useEffect, useRef, useState } from "react";

/** Isian angka rupiah yang langsung diberi pemisah ribuan "." saat diketik (1.250.000). */
export function InputRibuan({ name, className, required, placeholder, awal }: {
  name: string; className?: string; required?: boolean; placeholder?: string; awal?: number | null;
}) {
  const fmt = (d: string) => (d ? Number(d).toLocaleString("id-ID") : "");
  const [nilai, setNilai] = useState(fmt(awal ? String(awal) : ""));
  const ref = useRef<HTMLInputElement>(null);
  // form dikosongkan setelah tersimpan: ikut kosongkan angka
  useEffect(() => {
    const form = ref.current?.form;
    const kosong = () => setNilai("");
    form?.addEventListener("reset", kosong);
    return () => form?.removeEventListener("reset", kosong);
  }, []);
  return (
    <input ref={ref} name={name} inputMode="numeric" autoComplete="off" required={required} placeholder={placeholder}
      className={className} value={nilai}
      onChange={(e) => setNilai(fmt(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 15)))} />
  );
}
