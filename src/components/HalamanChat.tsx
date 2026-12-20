import Link from "next/link";
import { RuangChat, Toa, type RuangKlien } from "./RuangChat";

type Ruang = RuangKlien & { baca?: string[] };
const Lencana = ({ n }: { n?: number }) => (n ?? 0) > 0
  ? <span className="inline-grid place-items-center min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-semibold">{n}</span> : null;
const IKON_CHAT = "M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5";

/** Menu Chat Amil: tab Pengumuman dan tab Chat (pilih desa / kelompok lalu chat langsung). Tanpa akses database. */
export function HalamanChat({ ruangs, belum, tab, r, saya, judulPilih }: {
  ruangs: Ruang[]; belum: Record<string, number>; tab?: string; r?: string; saya: number; judulPilih: string;
}) {
  const umum = ruangs.filter((x) => x.jenis === "pengumuman");
  const chat = ruangs.filter((x) => x.jenis === "chat");
  const dipilih = ruangs.find((x) => x.kunci === r);
  const t = dipilih?.jenis ?? (tab === "chat" ? "chat" : "pengumuman");
  const jumlah = (xs: Ruang[]) => xs.reduce((a, x) => a + (belum[x.kunci] ?? 0), 0);
  const klien = (x: Ruang): RuangKlien => ({ kunci: x.kunci, jenis: x.jenis, nama: x.nama, ket: x.ket, tulis: x.tulis });
  const aktifUmum = t === "pengumuman" ? (dipilih ?? umum[0]) : undefined;
  // Chat: satu tujuan langsung dibuka (akun kelompok); lebih dari satu → pilih dulu
  const aktifChat = t === "chat" ? (dipilih ?? (chat.length === 1 ? chat[0] : undefined)) : undefined;
  const tabCls = (on: boolean) => `flex-1 md:flex-none inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold transition ${on ? "bg-gradient-to-r from-hijau-700 to-tosca-500 text-white shadow-md" : "text-tosca-800 hover:bg-tosca-50"}`;
  return (
    <>
      <h1 className="judul">Chat Amil</h1>
      <div className="flex gap-1 p-1 rounded-2xl bg-white ring-1 ring-tosca-100 shadow-sm md:w-fit">
        <Link href="/chat?t=pengumuman" className={tabCls(t === "pengumuman")}><Toa />Pengumuman<Lencana n={jumlah(umum)} /></Link>
        <Link href="/chat?t=chat" className={tabCls(t === "chat")}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={IKON_CHAT} /></svg>Chat<Lencana n={jumlah(chat)} />
        </Link>
      </div>

      {t === "pengumuman" && umum.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {umum.map((x) => (
            <Link key={x.kunci} href={`/chat?r=${x.kunci}`}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-sm border ${x.kunci === aktifUmum?.kunci ? "bg-gradient-to-r from-emas-500 to-emas-400 text-hijau-900 border-transparent shadow-md font-medium" : "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"}`}>
              {x.nama}<Lencana n={belum[x.kunci]} />
            </Link>
          ))}
        </div>
      )}
      {aktifUmum && <RuangChat key={aktifUmum.kunci} ruang={klien(aktifUmum)} saya={saya} />}

      {t === "chat" && !aktifChat && (
        <div className="kartu space-y-3">
          <div className="font-semibold text-hijau-900">{judulPilih}</div>
          {!chat.length && <div className="text-sm text-slate-500">Belum ada tujuan chat.</div>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {chat.map((x) => (
              <Link key={x.kunci} href={`/chat?r=${x.kunci}`}
                className="min-w-0 flex items-center gap-3 rounded-xl border border-tosca-100 bg-white px-3 py-2.5 hover:bg-tosca-50 hover:border-tosca-300 transition">
                <span className="grid place-items-center h-10 w-10 shrink-0 rounded-full bg-gradient-to-br from-hijau-700 to-tosca-500 text-emas-300 font-semibold text-sm">
                  {x.nama.replace(/^(Desa|Kelompok|Amil Desa|Amil) /, "").slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1"><span className="block font-medium text-hijau-900 truncate">{x.nama}</span><span className="block text-xs text-slate-500 truncate">{x.ket}</span></span>
                <Lencana n={belum[x.kunci]} />
              </Link>
            ))}
          </div>
        </div>
      )}
      {aktifChat && (
        <>
          {chat.length > 1 && <Link href="/chat?t=chat" className="inline-flex items-center gap-1 text-sm text-tosca-700 hover:underline">← {judulPilih}</Link>}
          <RuangChat key={aktifChat.kunci} ruang={klien(aktifChat)} saya={saya} />
        </>
      )}
    </>
  );
}
