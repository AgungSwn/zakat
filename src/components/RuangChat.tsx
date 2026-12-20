"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export type RuangKlien = { kunci: string; jenis: "pengumuman" | "chat"; nama: string; ket: string; tulis: { kunci: string; label: string }[] };
type Pesan = { id: number; ruang: string; isi: string; dibuat: string; pengirim_id: number; nama: string; ke: string; dihapus: boolean };

const ZONA = "Asia/Jakarta";
const jam = (s: string) => new Date(s).toLocaleTimeString("id-ID", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" });
const hari = (s: string) => new Date(s).toLocaleDateString("id-ID", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const TOA = "M3 10v4h3l6 4V6L6 10zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12";
export const Toa = ({ c = "h-4 w-4" }: { c?: string }) => <svg viewBox="0 0 24 24" className={c} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={TOA} /></svg>;

/** Isi satu tampilan Chat Amil: pengumuman (satu arah) atau chat langsung. Pesan baru diambil tiap beberapa detik. */
export function RuangChat({ ruang, saya, jeda = 4000 }: { ruang: RuangKlien; saya: number; jeda?: number }) {
  const [pesan, setPesan] = useState<Pesan[]>([]);
  const [isi, setIsi] = useState("");
  const [tujuan, setTujuan] = useState(ruang.tulis[0]?.kunci ?? "");
  const [kirim, setKirim] = useState(false);
  const [galat, setGalat] = useState("");
  const [siap, setSiap] = useState(false);
  const akhir = useRef(0);
  const kotak = useRef<HTMLDivElement>(null);
  const diBawah = useRef(true);
  const umum = ruang.jenis === "pengumuman";
  const router = useRouter();

  const ambil = useCallback(async () => {
    try {
      const r = await fetch(`/api/chat?r=${encodeURIComponent(ruang.kunci)}&setelah=${akhir.current}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { pesan: Pesan[] };
      // Server sudah menandai pesan ini dibaca: muat ulang angka merah di menu & tab bila ada pesan dari akun lain
      if (d.pesan.some((p) => p.pengirim_id !== saya)) router.refresh();
      if (d.pesan.length) {
        akhir.current = d.pesan[d.pesan.length - 1].id;
        setPesan((lama) => {
          const ada = new Set(lama.map((p) => p.id));
          return [...lama, ...d.pesan.filter((p) => !ada.has(p.id))];
        });
      }
      setSiap(true);
    } catch { /* jaringan putus: coba lagi di putaran berikutnya */ }
  }, [ruang.kunci, saya, router]);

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
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ r: ruang.kunci, ke: tujuan, isi: teks }) });
      if (!r.ok) throw new Error();
      setIsi("");
      diBawah.current = true;
      await ambil();
    } catch {
      setGalat("Pesan gagal terkirim. Periksa sinyal lalu coba lagi.");
    } finally { setKirim(false); }
  }

  async function hapus(id: number) {
    const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ r: ruang.kunci, hapus: id }) });
    if (r.ok) setPesan((ps) => ps.map((p) => (p.id === id ? { ...p, dihapus: true, isi: "" } : p)));
  }

  let hariSebelum = "";
  return (
    <div className="kartu !p-0 overflow-hidden flex flex-col h-[calc(100dvh-17rem)] md:h-[calc(100dvh-14rem)] min-h-80">
      <div className={`px-4 py-2.5 border-b ${umum ? "border-amber-200 bg-amber-50" : "border-tosca-100 bg-tosca-50/70"}`}>
        <div className="font-semibold text-hijau-900 flex items-center gap-1.5">{umum && <span className="text-amber-600"><Toa c="h-5 w-5" /></span>}{ruang.nama}</div>
        <div className="text-xs text-slate-500">{ruang.ket}</div>
      </div>
      <div ref={kotak} onScroll={(e) => { const el = e.currentTarget; diBawah.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        className="flex-1 overflow-y-auto gulir-tipis px-3 md:px-4 py-3 space-y-2 bg-[linear-gradient(180deg,#f3fbf9,#fff)]">
        {!siap && <div className="text-center text-sm text-slate-400 py-8">Memuat…</div>}
        {siap && !pesan.length && <div className="text-center text-sm text-slate-400 py-8">{umum ? "Belum ada pengumuman." : "Belum ada pesan. Mulai percakapan di sini."}</div>}
        {pesan.map((p) => {
          const h = hari(p.dibuat);
          const pemisah = h !== hariSebelum ? (hariSebelum = h) : null;
          const milik = p.pengirim_id === saya;
          return (
            <div key={p.id}>
              {pemisah && <div className="text-center my-2"><span className="text-[11px] text-slate-500 bg-white/90 ring-1 ring-tosca-100 rounded-full px-3 py-0.5">{pemisah}</span></div>}
              {umum ? (
                <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-white ring-1 ring-amber-200 px-4 py-3 shadow-sm">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 uppercase tracking-wide"><Toa />Pengumuman</div>
                  <div className="text-xs mt-0.5"><span className="text-slate-500">Dari:</span> <b className="text-amber-800">{p.nama}</b> <span className="text-slate-300 mx-1">|</span> <span className="text-slate-500">Ke:</span> <span className="font-medium text-amber-800">{p.ke}</span></div>
                  {p.dihapus ? <i className="text-sm text-slate-400">Pengumuman dihapus</i>
                    : <div className="mt-1 text-sm text-slate-800 whitespace-pre-wrap break-words">{p.isi}</div>}
                  <div className="flex items-center justify-end gap-2 text-[10px] mt-1 text-slate-400">
                    {milik && !p.dihapus && <button type="button" onClick={() => { if (confirm("Hapus pengumuman ini?")) hapus(p.id); }} className="underline underline-offset-2 hover:text-slate-600">hapus</button>}
                    {jam(p.dibuat)}
                  </div>
                </div>
              ) : (
                <div className={`flex ${milik ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] md:max-w-[70%] rounded-2xl px-3 py-2 text-sm shadow-sm ${milik ? "bg-gradient-to-br from-hijau-700 to-tosca-600 text-white rounded-br-md" : "bg-white ring-1 ring-tosca-100 text-slate-800 rounded-bl-md"}`}>
                    <div className={`text-[11px] mb-0.5 ${milik ? "text-white/75" : ""}`}>
                      {milik ? <>Ke: <b>{p.ke}</b></> : <><span className="text-slate-400">Dari:</span> <b className="text-tosca-700">{p.nama}</b></>}
                    </div>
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
      {!ruang.tulis.length ? (
        <div className="border-t border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 flex items-center gap-2"><span className="shrink-0"><Toa /></span>Pengumuman hanya untuk dibaca. Untuk membalas, pakai tab Chat.</div>
      ) : (
        <form onSubmit={kirimPesan} className="border-t border-tosca-100 p-2 md:p-3 bg-white space-y-2">
          {umum && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Kirim ke:</span>
              {ruang.tulis.map((t) => (
                <button key={t.kunci} type="button" onClick={() => setTujuan(t.kunci)} aria-pressed={tujuan === t.kunci}
                  className={`rounded-full px-3 py-1 ring-1 transition ${tujuan === t.kunci ? "bg-gradient-to-r from-emas-500 to-emas-400 text-hijau-900 ring-transparent font-semibold shadow" : "bg-white text-amber-800 ring-amber-200 hover:bg-amber-50"}`}>
                  {tujuan === t.kunci ? "● " : "○ "}{t.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea value={isi} onChange={(e) => setIsi(e.target.value)} rows={1} maxLength={2000} placeholder={umum ? "Tulis pengumuman…" : "Tulis pesan…"}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !("ontouchstart" in window)) { e.preventDefault(); kirimPesan(); } }}
              className="input flex-1 resize-none max-h-32 field-sizing-content" />
            <button className="btn-utama shrink-0" disabled={kirim || !isi.trim()}>{kirim ? "Mengirim…" : umum ? "Umumkan" : "Kirim"}</button>
          </div>
        </form>
      )}
      {galat && <div className="px-3 pb-2 text-xs text-rose-600 bg-white">{galat}</div>}
    </div>
  );
}
