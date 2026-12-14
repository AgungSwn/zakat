"use client";
import { useRef } from "react";

/** Form filter yang langsung dikirim saat pilihan berubah; isian teks dikirim setelah berhenti mengetik. */
export function FormOtomatis({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const jeda = useRef<ReturnType<typeof setTimeout> | null>(null);
  const kirim = () => ref.current?.requestSubmit();
  return (
    <form ref={ref} className={className}
      onChange={(e) => {
        const t = e.target as HTMLElement;
        if (jeda.current) clearTimeout(jeda.current);
        if (t.tagName === "INPUT") jeda.current = setTimeout(kirim, 500);
        else kirim();
      }}>
      {children}
    </form>
  );
}
