"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type Ruang = { kunci: string; nama: string; ket: string; ke: string; siaran?: boolean; tulis: boolean };
const TOA = "M3 10v4h3l6 4V6L6 10zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12";
const Toa = ({ c = "h-4 w-4" }: { c?: string }) => <svg viewBox="0 0 24 24" className={c} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={TOA} /></svg>;
type Pesan = { id: number; isi: string; dibuat: string; pengirim_id: number; nama: string; dihapus: boolean };

const ZONA = "Asia/Jakarta";
const jam = (s: string) => new Date(s).toLocaleTimeString("id-ID", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" });
const hari = (s: string) => new Date(s).toLocaleDateString("id-ID", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Ruang chat amil sejalur. Pesan baru diambil tiap beberapa detik (tanpa refresh halaman). */
export function RuangChat({ ruangs, aktif, belumAwal, saya, jeda = 4000 }: { ruangs: Ruang[]; aktif: string; belumAwal: Record<string, number>; saya: number; jeda?: number }) {
  const [pesan, setPesan] = useState<Pesan[]>([]);
  const [belum, setBelum] = useState<Record<string, number>>({ ...belumAwal, [aktif]: 0 });
  const [isi, setIsi] = useState("");
  const [kirim, setKirim] = useState(false);
  const [galat, setGalat] = useState("");
  const [siap, setSiap] = useState(false);
  const akhir = useRef(0);
  const kotak = useRef<HTMLDivElement>(null);
  const diBawah = useRef(true);
  const ruang = ruangs.find((r) => r.kunci === aktif)!;

  const ambil = useCallback(async () => {
    try {
      const r = await fetch(`/api/chat?r=${encodeURIComponent(aktif)}&setelah=${akhir.current}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { pesan: Pesan[]; belum: Record<string, number> };
      if (d.pesan.length) {
        akhir.current = d.pesan[d.pesan.length - 1].id;
        setPesan((lama) => {
          const ada = new Set(lama.map((p) => p.id));
          return [...lama, ...d.pesan.filter((p) => !ada.has(p.id))];
        });
      }
      setBelum({ ...d.belum, [aktif]: 0 });
      setSiap(true);
    } catch { /* jaringan putus: coba lagi di putaran berikutnya */ }
  }, [aktif]);

  useEffect(() => {
    ambil();
    const t = setInterval(() => { if (!document.hidden) ambil(); }, jeda);
    const fokus = () => { if (!document.hidden) ambil(); };
    document.addEventListener("visibilitychange", fokus);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", fokus); };
  }, [ambil, jeda]);

  // Gulir ke bawah saat pesan baru masuk, kecuali pengguna sedang membaca pesan lama di atas.
  useEffect(() => {
    const el = kotak.current;
    if (el && diBawah.current) el.scrollTop = el.scrollHeight;
  }, [pesan]);

  async function kirimPesan(e?: React.FormEvent) {
    e?.preventDefault();
    const teks = isi.trim();
    if (!teks || kirim) return;
    setKirim(true); setGalat("");
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ r: aktif, isi: teks }) });
      if (!r.ok) throw new Error();
      setIsi("");
      diBawah.current = true;
      await ambil();
    } catch {
      setGalat("Pesan gagal terkirim. Periksa sinyal lalu coba lagi.");
    } finally { setKirim(false); }
  }

  async function hapus(id: number) {
    const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ r: aktif, hapus: id }) });
    if (r.ok) setPesan((ps) => ps.map((p) => (p.id === id ? { ...p, dihapus: true, isi: "" } : p)));
  }

  let hariSebelum = "";
  return (
    <div className="space-y-3">
      {ruangs.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {ruangs.map((r) => (
            <Link key={r.kunci} href={`/chat?r=${r.kunci}`}
              className={`relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-sm border ${r.kunci === aktif ? (r.siaran ? "bg-gradient-to-r from-emas-500 to-emas-400 text-hijau-900 border-transparent shadow-md font-medium" : "bg-gradient-to-r from-hijau-700 to-tosca-500 text-white border-transparent shadow-md") : r.siaran ? "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100" : "bg-white border-tosca-200 text-tosca-800 hover:bg-tosca-100"}`}>
              {r.siaran && <Toa />}{r.nama}
              {(belum[r.kunci] ?? 0) > 0 && <span className="ml-1.5 inline-grid place-items-center min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-semibold">{belum[r.kunci]}</span>}
            </Link>
          ))}
        </div>
      )}
      <div className="kartu !p-0 overflow-hidden flex flex-col h-[calc(100dvh-15rem)] md:h-[calc(100dvh-12rem)] min-h-80">
        <div className={`px-4 py-2.5 border-b ${ruang.siaran ? "border-amber-200 bg-amber-50" : "border-tosca-100 bg-tosca-50/70"}`}>
          <div className="font-semibold text-hijau-900 flex items-center gap-1.5">{ruang.siaran && <span className="text-amber-600"><Toa c="h-5 w-5" /></span>}{ruang.nama}</div>
          <div className="text-xs"><span className="text-slate-500">Ke:</span> <span className="font-medium text-hijau-800">{ruang.ke}</span></div>
          <div className="text-[11px] text-slate-500">{ruang.ket}</div>
        </div>
        <div ref={kotak} onScroll={(e) => { const el = e.currentTarget; diBawah.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
          className="flex-1 overflow-y-auto gulir-tipis px-3 md:px-4 py-3 space-y-2 bg-[linear-gradient(180deg,#f3fbf9,#fff)]">
          {!siap && <div className="text-center text-sm text-slate-400 py-8">Memuat pesan…</div>}
          {siap && !pesan.length && <div className="text-center text-sm text-slate-400 py-8">{ruang.siaran ? "Belum ada siaran." : "Belum ada pesan. Mulai percakapan di sini."}</div>}
          {pesan.map((p) => {
            const h = hari(p.dibuat);
            const pemisah = h !== hariSebelum ? (hariSebelum = h) : null;
            const milik = p.pengirim_id === saya;
            return (
              <div key={p.id}>
                {pemisah && <div className="text-center my-2"><span className="text-[11px] text-slate-500 bg-white/90 ring-1 ring-tosca-100 rounded-full px-3 py-0.5">{pemisah}</span></div>}
                {ruang.siaran ? (
                  <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-white ring-1 ring-amber-200 px-4 py-3 shadow-sm">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 uppercase tracking-wide"><Toa />Siaran</div>
                    <div className="text-xs mt-0.5"><span className="text-slate-500">Dari:</span> <b className="text-amber-800">{p.nama}</b> <span className="text-slate-300 mx-1">|</span> <span className="text-slate-500">Ke:</span> <span className="font-medium text-amber-800">{ruang.ke}</span></div>
                    {p.dihapus ? <i className="text-sm text-slate-400">Siaran dihapus</i>
                      : <div className="mt-1 text-sm text-slate-800 whitespace-pre-wrap break-words">{p.isi}</div>}
                    <div className="flex items-center justify-end gap-2 text-[10px] mt-1 text-slate-400">
                      {milik && !p.dihapus && <button type="button" onClick={() => { if (confirm("Hapus siaran ini?")) hapus(p.id); }} className="underline underline-offset-2 hover:text-slate-600">hapus</button>}
                      {jam(p.dibuat)}
                    </div>
                  </div>
                ) : (
                <div className={`flex ${milik ? "justify-end" : "justify-start"}`}>
                    <div className={`group max-w-[85%] md:max-w-[70%] rounded-2xl px-3 py-2 text-sm shadow-sm ${milik ? "bg-gradient-to-br from-hijau-700 to-tosca-600 text-white rounded-br-md" : "bg-white ring-1 ring-tosca-100 text-slate-800 rounded-bl-md"}`}>
                      {!milik && <div className="text-[11px] mb-0.5"><span className="text-slate-400">Dari:</span> <b className="text-tosca-700">{p.nama}</b></div>}
                      {p.dihapus ? <i className={milik ? "text-white/70" : "text-slate-400"}>Pesan dihapus</i>
                        : <div className="whitespace-pre-wrap break-words">{p.isi}</div>}
                      <div className={`flex items-center justify-end gap-2 text-[10px] mt-0.5 ${milik ? "text-white/70" : "text-slate-400"}`}>
                        {milik && !p.dihapus && <button type="button" onClick={() => { if (confirm("Hapus pesan ini?")) hapus(p.id); }} className="underline underline-offset-2 opacity-70 hover:opacity-100">hapus</button>}
                        {jam(p.dibuat)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {!ruang.tulis ? (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 flex items-center gap-2"><span className="shrink-0"><Toa /></span>Ruang siaran hanya untuk menerima pengumuman. Untuk membalas, pakai ruang chat biasa.</div>
        ) : (
        <form onSubmit={kirimPesan} className="border-t border-tosca-100 p-2 md:p-3 flex items-end gap-2 bg-white">
          <textarea value={isi} onChange={(e) => setIsi(e.target.value)} rows={1} maxLength={2000} placeholder={ruang.siaran ? "Tulis siaran untuk semua amil di bawah…" : "Tulis pesan…"}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !("ontouchstart" in window)) { e.preventDefault(); kirimPesan(); } }}
            className="input flex-1 resize-none max-h-32 field-sizing-content" />
          <button className="btn-utama shrink-0" disabled={kirim || !isi.trim()}>{kirim ? "Mengirim…" : ruang.siaran ? "Kirim siaran" : "Kirim"}</button>
        </form>
        )}
        {galat && <div className="px-3 pb-2 text-xs text-rose-600 bg-white">{galat}</div>}
      </div>
    </div>
  );
}
