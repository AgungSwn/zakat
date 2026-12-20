"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

type NotifPesan = { id: number; r: string; jenis: "pengumuman" | "chat"; ke: string; nama: string; isi: string };
type NotifAkses = { id: number; jenis: string; waktu: string; kota: string | null; perangkat: string; nama: string; desa: string | null };
type Notif = ({ macam: "pesan" } & NotifPesan) | ({ macam: "akses" } & NotifAkses);
type Jawab = { akhir: number; pesan: NotifPesan[]; akses: { akhir: number; daftar: NotifAkses[] } | null };
const TAMPIL_MS = 16000;
const kunci = (n: Notif) => `${n.macam}-${n.id}`;
const jam = (s: string) => new Date(s).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });

/** Pop-up di pojok kanan bawah (di HP: di atas menu bawah): chat / pengumuman masuk dari amil lain,
 *  dan untuk admin daerah (pantauAkses) akun lain yang baru masuk atau keluar. Chat tidak muncul bila tampilan itu sedang dibuka. */
export function NotifChat({ jeda = 6000, pantauAkses = false }: { jeda?: number; pantauAkses?: boolean }) {
  const [daftar, setDaftar] = useState<Notif[]>([]);
  const akhir = useRef(0);
  const akhirAkses = useRef(0);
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
        const res = await fetch(`/api/chat/baru?setelah=${akhir.current}${pantauAkses ? `&a=${akhirAkses.current}` : ""}`, { cache: "no-store" });
        if (!res.ok || !hidup) return;
        const d = (await res.json()) as Jawab;
        const awal = akhir.current === 0, awalAkses = akhirAkses.current === 0;
        akhir.current = Math.max(akhir.current, d.akhir);
        if (d.akses) akhirAkses.current = Math.max(akhirAkses.current, d.akses.akhir);
        const { path: p, r } = lokasi.current;
        const pesan: Notif[] = awal ? [] : d.pesan.filter((x) => !(p === "/chat" && r === x.r)).map((x) => ({ macam: "pesan", ...x }));
        const akses: Notif[] = awalAkses || !d.akses ? [] : d.akses.daftar.map((x) => ({ macam: "akses", ...x }));
        const baru = [...akses, ...pesan];
        if (!baru.length) return;
        setDaftar((lama) => [...lama, ...baru].slice(-4));
        if (pesan.length) router.refresh(); // perbarui angka belum dibaca di menu
        baru.forEach((x) => setTimeout(() => hidup && setDaftar((l) => l.filter((y) => kunci(y) !== kunci(x))), TAMPIL_MS));
      } catch { /* coba lagi di putaran berikutnya */ }
    };
    cek();
    const t = setInterval(cek, jeda);
    document.addEventListener("visibilitychange", cek);
    return () => { hidup = false; clearInterval(t); document.removeEventListener("visibilitychange", cek); };
  }, [jeda, router, pantauAkses]);

  if (!daftar.length) return null;
  const tutup = (k: string) => setDaftar((l) => l.filter((y) => kunci(y) !== k));
  return (
    <div className="fixed z-50 bottom-20 right-3 left-3 md:left-auto md:bottom-4 md:right-4 md:w-96 space-y-2 print:hidden" aria-live="polite">
      {daftar.map((n) => {
        const k = kunci(n);
        const masuk = n.macam === "akses" && n.jenis === "login";
        const garis = n.macam === "pesan" ? "from-emas-400 to-emas-500" : masuk ? "from-emerald-400 to-emerald-600" : "from-slate-300 to-slate-400";
        return (
          <div key={k} className="notif-masuk relative overflow-hidden rounded-2xl bg-white shadow-[0_18px_40px_-12px_rgba(11,61,39,0.45)] ring-1 ring-emas-400/50">
            <div className={`absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b ${garis}`} />
            <div className="flex gap-3 p-3 pl-4">
              {n.macam === "pesan" ? (
                <>
                  <div className="shrink-0 grid place-items-center h-10 w-10 rounded-full bg-gradient-to-br from-hijau-700 to-tosca-500 text-emas-300">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5" /></svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] text-tosca-700 font-semibold uppercase tracking-wide">{n.jenis === "pengumuman" ? "📢 Pengumuman baru" : "Pesan baru"}</div>
                    <div className="text-sm truncate"><span className="text-slate-500">Dari:</span> <b className="text-hijau-900">{n.nama}</b></div>
                    <div className="text-xs truncate"><span className="text-slate-500">Ke:</span> <span className="font-medium text-tosca-800">{n.ke}</span></div>
                    <div className="mt-1 text-sm text-slate-600 line-clamp-2 break-words border-l-2 border-tosca-200 pl-2">{n.isi}</div>
                    <Link href={`/chat?r=${n.r}`} onClick={() => tutup(k)} className="inline-block mt-1.5 text-xs font-semibold text-white bg-gradient-to-r from-hijau-700 to-tosca-500 rounded-full px-3 py-1">{n.jenis === "pengumuman" ? "Buka pengumuman" : "Buka chat"}</Link>
                  </div>
                </>
              ) : (
                <>
                  <div className={`relative shrink-0 grid place-items-center h-10 w-10 rounded-full ${masuk ? "bg-gradient-to-br from-emerald-500 to-tosca-500 text-white" : "bg-slate-200 text-slate-600"}`}>
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                      <path d={masuk ? "M10 17l5-5-5-5M15 12H3M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" : "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"} />
                    </svg>
                    <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${masuk ? "bg-emerald-500" : "bg-slate-400"}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`text-[11px] font-semibold uppercase tracking-wide ${masuk ? "text-emerald-700" : "text-slate-500"}`}>{masuk ? "Akun baru masuk" : "Akun keluar"}</div>
                    <div className="text-sm font-semibold text-hijau-900 truncate">{n.nama}</div>
                    {n.desa && <div className="text-xs text-slate-500 truncate">{n.desa}</div>}
                    <div className="mt-1 text-xs text-slate-500 truncate">{jam(n.waktu)} · {n.perangkat}{n.kota ? ` · ${n.kota}` : ""}</div>
                    <Link href="/status-pengguna" onClick={() => tutup(k)} className="inline-block mt-1.5 text-xs font-semibold text-tosca-800 ring-1 ring-tosca-200 hover:bg-tosca-50 rounded-full px-3 py-1">Lihat Pantau User</Link>
                  </div>
                </>
              )}
              <button type="button" onClick={() => tutup(k)} aria-label="Tutup" className="self-start -mr-1 -mt-1 h-7 w-7 grid place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600">✕</button>
            </div>
            <div className={`notif-waktu h-0.5 ${n.macam === "pesan" ? "bg-tosca-400/70" : masuk ? "bg-emerald-400/70" : "bg-slate-300"}`} style={{ animationDuration: `${TAMPIL_MS}ms` }} />
          </div>
        );
      })}
    </div>
  );
}
