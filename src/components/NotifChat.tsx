"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

type Notif = { id: number; r: string; jenis: "pengumuman" | "chat"; ke: string; nama: string; isi: string };
const TAMPIL_MS = 16000;

/** Pop-up di pojok kanan bawah (di HP: di atas menu bawah) setiap ada chat masuk dari amil lain. Tidak muncul bila tampilan itu sedang dibuka. */
export function NotifChat({ jeda = 6000 }: { jeda?: number }) {
  const [daftar, setDaftar] = useState<Notif[]>([]);
  const akhir = useRef(0);
  const path = usePathname();
  const sp = useSearchParams();
  const router = useRouter();
  const lokasi = useRef({ path, r: sp.get("r") });
  lokasi.current = { path, r: sp.get("r") };

  useEffect(() => {
    let hidup = true;
    const cek = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/chat/baru?setelah=${akhir.current}`, { cache: "no-store" });
        if (!res.ok || !hidup) return;
        const d = (await res.json()) as { akhir: number; pesan: Notif[] };
        const awal = akhir.current === 0;
        akhir.current = Math.max(akhir.current, d.akhir);
        if (awal || !d.pesan.length) return;
        const { path: p, r } = lokasi.current;
        const baru = d.pesan.filter((x) => !(p === "/chat" && r === x.r));
        if (!baru.length) return;
        setDaftar((lama) => [...lama, ...baru].slice(-3));
        router.refresh(); // perbarui angka belum dibaca di menu
        baru.forEach((x) => setTimeout(() => hidup && setDaftar((l) => l.filter((y) => y.id !== x.id)), TAMPIL_MS));
      } catch { /* coba lagi di putaran berikutnya */ }
    };
    cek();
    const t = setInterval(cek, jeda);
    document.addEventListener("visibilitychange", cek);
    return () => { hidup = false; clearInterval(t); document.removeEventListener("visibilitychange", cek); };
  }, [jeda, router]);

  if (!daftar.length) return null;
  const tutup = (id: number) => setDaftar((l) => l.filter((y) => y.id !== id));
  return (
    <div className="fixed z-50 bottom-20 right-3 left-3 md:left-auto md:bottom-4 md:right-4 md:w-96 space-y-2 print:hidden" aria-live="polite">
      {daftar.map((n) => (
        <div key={n.id} className="notif-masuk relative overflow-hidden rounded-2xl bg-white shadow-[0_18px_40px_-12px_rgba(11,61,39,0.45)] ring-1 ring-emas-400/50">
          <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-emas-400 to-emas-500" />
          <div className="flex gap-3 p-3 pl-4">
            <div className="shrink-0 grid place-items-center h-10 w-10 rounded-full bg-gradient-to-br from-hijau-700 to-tosca-500 text-emas-300">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5" /></svg>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-tosca-700 font-semibold uppercase tracking-wide">{n.jenis === "pengumuman" ? "📢 Pengumuman baru" : "Pesan baru"}</div>
              <div className="text-sm truncate"><span className="text-slate-500">Dari:</span> <b className="text-hijau-900">{n.nama}</b></div>
              <div className="text-xs truncate"><span className="text-slate-500">Ke:</span> <span className="font-medium text-tosca-800">{n.ke}</span></div>
              <div className="mt-1 text-sm text-slate-600 line-clamp-2 break-words border-l-2 border-tosca-200 pl-2">{n.isi}</div>
              <Link href={`/chat?r=${n.r}`} onClick={() => tutup(n.id)} className="inline-block mt-1.5 text-xs font-semibold text-white bg-gradient-to-r from-hijau-700 to-tosca-500 rounded-full px-3 py-1">{n.jenis === "pengumuman" ? "Buka pengumuman" : "Buka chat"}</Link>
            </div>
            <button type="button" onClick={() => tutup(n.id)} aria-label="Tutup" className="self-start -mr-1 -mt-1 h-7 w-7 grid place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600">✕</button>
          </div>
          <div className="notif-waktu h-0.5 bg-tosca-400/70" style={{ animationDuration: `${TAMPIL_MS}ms` }} />
        </div>
      ))}
    </div>
  );
}
