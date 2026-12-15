"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/** Memperbarui halaman otomatis (tanpa refresh) saat status laporan / setoran berubah di akun lain. */
export function PantauSetoran({ jeda = 5000 }: { jeda?: number }) {
  const router = useRouter();
  const versi = useRef<string | null>(null);
  useEffect(() => {
    let hidup = true;
    const cek = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/versi-setoran", { cache: "no-store" });
        if (!r.ok) return;
        const { v } = await r.json();
        if (versi.current !== null && v !== versi.current && hidup) router.refresh();
        versi.current = v;
      } catch { /* jaringan putus: coba lagi di putaran berikutnya */ }
    };
    cek();
    const t = setInterval(cek, jeda);
    const fokus = () => cek();
    document.addEventListener("visibilitychange", fokus);
    return () => { hidup = false; clearInterval(t); document.removeEventListener("visibilitychange", fokus); };
  }, [router, jeda]);
  return null;
}
