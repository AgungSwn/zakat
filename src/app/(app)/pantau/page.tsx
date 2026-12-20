import { wajibLogin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ringkasPerangkat } from "@/lib/akses";
import { Stat } from "@/components/ui";
import { Cetak } from "@/components/Cetak";

const JENIS: Record<string, { teks: string; warna: string }> = {
  buka_login: { teks: "Buka tautan", warna: "bg-slate-100 text-slate-700" },
  login: { teks: "Masuk", warna: "bg-hijau-800 text-emas-300" },
  gagal_login: { teks: "Gagal masuk", warna: "bg-rose-100 text-rose-700" },
  aktif: { teks: "Memakai", warna: "bg-sky-100 text-sky-800" },
  logout: { teks: "Keluar", warna: "bg-amber-100 text-amber-800" },
};

type Baris = { id: number; waktu: string; jenis: string; username: string | null; nama: string | null; ip: string | null; kota: string | null; wilayah: string | null; negara: string | null; perangkat: string | null };

const wib = (t: string) => new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const lokasi = (r: { kota: string | null; wilayah: string | null; negara: string | null }) => [r.kota, r.negara && r.negara !== "ID" ? r.negara : null].filter(Boolean).join(", ") || "Tidak diketahui";
/** IP disamarkan sebagian, cukup untuk membedakan perangkat. */
const samar = (ip: string | null) => (ip ? ip.replace(/(\d+\.\d+)\.\d+\.\d+$/, "$1.x.x").replace(/^([0-9a-f]+:[0-9a-f]+):.*$/i, "$1:…") : "-");

export default async function PantauAkses({ searchParams }: { searchParams: Promise<{ j?: string }> }) {
  await wajibLogin("operator");
  const { j } = await searchParams;
  const jenis = j && JENIS[j] ? j : null;
  const [ringkas] = (await sql`SELECT
      count(*) FILTER (WHERE jenis='buka_login') AS buka,
      count(*) FILTER (WHERE jenis='login') AS masuk,
      count(*) FILTER (WHERE jenis='gagal_login') AS gagal,
      count(DISTINCT pengguna_id) FILTER (WHERE pengguna_id IS NOT NULL) AS akun
    FROM akses_log WHERE waktu > now() - interval '24 hours'`) as { buka: string; masuk: string; gagal: string; akun: string }[];
  const kota = (await sql`SELECT COALESCE(kota, 'Tidak diketahui') AS kota, count(*) AS n, count(DISTINCT COALESCE(pengguna_id::text, ip)) AS orang
    FROM akses_log WHERE waktu > now() - interval '7 days' GROUP BY 1 ORDER BY n DESC LIMIT 12`) as { kota: string; n: string; orang: string }[];
  const baris = (await sql`SELECT a.id, a.waktu, a.jenis, a.username, p.nama, a.ip, a.kota, a.wilayah, a.negara, a.perangkat
    FROM akses_log a LEFT JOIN pengguna p ON p.id = a.pengguna_id
    WHERE ${jenis}::text IS NULL OR a.jenis = ${jenis}
    ORDER BY a.waktu DESC LIMIT 300`) as Baris[];
  return (
    <>
      <div><div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Pantau Akses Aplikasi</h1><Cetak /></div>
        <p className="text-sm text-slate-500">Siapa membuka aplikasi, kapan, dan dari mana. Lokasi adalah perkiraan kota dari jaringan internet, bukan GPS.</p></div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat aksen="tosca" label="Buka tautan (24 jam)" nilai={ringkas.buka} />
        <Stat aksen="hijau" label="Masuk (24 jam)" nilai={ringkas.masuk} />
        <Stat aksen="biru" label="Akun aktif (24 jam)" nilai={ringkas.akun} />
        <Stat aksen="emas" label="Gagal masuk (24 jam)" nilai={ringkas.gagal} />
      </div>
      <section className="kartu space-y-2">
        <h2 className="font-semibold text-tosca-800">Dibuka dari kota mana (7 hari)</h2>
        {kota.length === 0 ? <p className="text-sm text-slate-500">Belum ada catatan.</p> : (
          <div className="flex flex-wrap gap-2">{kota.map((k) => (
            <span key={k.kota} className="lencana bg-tosca-50 text-tosca-800 ring-1 ring-tosca-200">{k.kota} · {k.n}× · {k.orang} orang/perangkat</span>
          ))}</div>
        )}
      </section>
      <section className="kartu space-y-3">
        <div className="flex flex-wrap gap-2 text-sm print:hidden">
          <a href="/pantau" className={`rounded-full px-3 py-1 border ${!jenis ? "bg-hijau-700 text-white border-hijau-700" : "bg-white border-tosca-200 text-tosca-800"}`}>Semua</a>
          {Object.entries(JENIS).map(([k, v]) => <a key={k} href={`/pantau?j=${k}`} className={`rounded-full px-3 py-1 border ${jenis === k ? "bg-hijau-700 text-white border-hijau-700" : "bg-white border-tosca-200 text-tosca-800"}`}>{v.teks}</a>)}
        </div>
        {jenis && <p className="hidden print:block text-sm">Kejadian: {JENIS[jenis]?.teks ?? jenis}</p>}
        <div className="overflow-x-auto"><table className="tabel tabel-ringkas">
          <thead><tr><th>Waktu (WIB)</th><th>Kejadian</th><th>Akun</th><th>Lokasi</th><th>Perangkat</th><th>IP</th></tr></thead>
          <tbody>
            {baris.length === 0 && <tr><td colSpan={6} className="text-slate-500">Belum ada catatan.</td></tr>}
            {baris.map((r) => (
              <tr key={r.id}>
                <td>{wib(r.waktu)}</td>
                <td><span className={`lencana ${JENIS[r.jenis]?.warna ?? ""}`}>{JENIS[r.jenis]?.teks ?? r.jenis}</span></td>
                <td>{r.username ? <><div className="font-medium">{r.username}</div>{r.nama && r.nama !== r.username && <div className="text-xs text-slate-500">{r.nama}</div>}</> : <span className="text-slate-400">-</span>}</td>
                <td>{lokasi(r)}</td>
                <td>{ringkasPerangkat(r.perangkat)}</td>
                <td className="text-xs text-slate-500">{samar(r.ip)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="text-xs text-slate-500">"Memakai" dicatat paling banyak sekali per 30 menit per akun; "Buka tautan" sekali per 30 menit per jaringan. Menampilkan 300 catatan terakhir.</p>
      </section>
    </>
  );
}
