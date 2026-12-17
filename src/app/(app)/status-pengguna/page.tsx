import { wajibLogin, namaTampil } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ringkasPerangkat } from "@/lib/akses";
import { Stat } from "@/components/ui";
import { Cetak } from "@/components/Cetak";

/** Batas "aktif": pernah memakai aplikasi dalam sekian hari terakhir. */
const HARI_AKTIF = 7;

const STATUS = {
  online: { teks: "Sedang online", warna: "bg-hijau-800 text-emas-300" },
  aktif: { teks: "Aktif", warna: "bg-emerald-100 text-emerald-800" },
  tidak: { teks: "Tidak aktif", warna: "bg-amber-100 text-amber-800" },
  belum: { teks: "Belum pernah masuk", warna: "bg-rose-100 text-rose-700" },
  mati: { teks: "Akun dimatikan", warna: "bg-slate-200 text-slate-600" },
} as const;
type KodeStatus = keyof typeof STATUS;

const NAMA_PERAN: Record<string, string> = { admin_daerah: "Admin Daerah", admin_desa: "Admin Desa", kelompok: "Pengurus Kelompok", imam: "Imam", operator: "Operator" };

type Baris = {
  id: number; username: string; nama: string; peran: string; aktif: boolean;
  desa_id: number | null; nama_desa: string | null; nama_kelompok: string | null;
  terakhir: string | null; terakhir_masuk: string | null; jumlah_masuk: string; perangkat: string | null; kota: string | null;
};

const wib = (t: string) => new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** "5 menit lalu", "3 jam lalu", "2 hari lalu". */
function lalu(t: string) {
  const m = Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 60000));
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} menit lalu`;
  const j = Math.floor(m / 60);
  if (j < 24) return `${j} jam lalu`;
  return `${Math.floor(j / 24)} hari lalu`;
}

function statusOf(r: Baris): KodeStatus {
  if (!r.aktif) return "mati";
  if (!r.terakhir) return "belum";
  const menit = (Date.now() - new Date(r.terakhir).getTime()) / 60000;
  if (menit <= 30) return "online";
  if (menit <= HARI_AKTIF * 24 * 60) return "aktif";
  return "tidak";
}

export default async function StatusPengguna({ searchParams }: { searchParams: Promise<{ s?: string; d?: string }> }) {
  await wajibLogin("admin_daerah");
  const sp = await searchParams;
  const desa = (await sql`SELECT id, nama FROM desa ORDER BY urutan, id`) as { id: number; nama: string }[];
  const rows = (await sql`SELECT p.id, p.username, ${namaTampil}, p.peran, p.aktif, p.desa_id, d.nama AS nama_desa, k.nama AS nama_kelompok,
      a.terakhir, a.terakhir_masuk, COALESCE(a.jumlah_masuk, 0) AS jumlah_masuk, b.perangkat, b.kota
    FROM pengguna p
    LEFT JOIN desa d ON d.id = p.desa_id
    LEFT JOIN kelompok k ON k.id = p.kelompok_id
    LEFT JOIN (SELECT pengguna_id, max(waktu) AS terakhir, max(waktu) FILTER (WHERE jenis = 'login') AS terakhir_masuk,
        count(*) FILTER (WHERE jenis = 'login') AS jumlah_masuk
      FROM akses_log WHERE pengguna_id IS NOT NULL GROUP BY pengguna_id) a ON a.pengguna_id = p.id
    LEFT JOIN LATERAL (SELECT perangkat, kota FROM akses_log x WHERE x.pengguna_id = p.id ORDER BY waktu DESC LIMIT 1) b ON true
    WHERE p.peran <> 'operator'
    ORDER BY d.urutan NULLS FIRST, p.peran, k.urutan NULLS FIRST, p.username`) as Baris[];

  const semua = rows.map((r) => ({ ...r, st: statusOf(r) }));
  const desaPilih = sp.d === "daerah" ? "daerah" : desa.find((x) => String(x.id) === sp.d) ? sp.d! : null;
  const lingkup = semua.filter((r) => !desaPilih || (desaPilih === "daerah" ? r.desa_id == null : String(r.desa_id) === desaPilih));
  const hitung = (k: KodeStatus) => lingkup.filter((r) => r.st === k).length;
  const stPilih = sp.s && sp.s in STATUS ? (sp.s as KodeStatus) : sp.s === "aktif7" ? "aktif7" : null;
  const tampil = lingkup.filter((r) => !stPilih || (stPilih === "aktif7" ? r.st === "online" || r.st === "aktif" : r.st === stPilih));

  const url = (s: string | null, d: string | null) => {
    const q = new URLSearchParams();
    if (s) q.set("s", s);
    if (d) q.set("d", d);
    const t = q.toString();
    return `/status-pengguna${t ? `?${t}` : ""}`;
  };
  const pil = (on: boolean) => `rounded-full px-3 py-1 border ${on ? "bg-hijau-700 text-white border-hijau-700" : "bg-white border-tosca-200 text-tosca-800"}`;
  const namaLingkup = desaPilih === "daerah" ? "Akun daerah" : desaPilih ? `Desa ${desa.find((x) => String(x.id) === desaPilih)?.nama}` : "Semua desa";

  return (
    <>
      <div><div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Status Pengguna</h1><Cetak /></div>
        <p className="text-sm text-slate-500">Akun mana yang sudah memakai aplikasi dan mana yang belum. Aktif = membuka aplikasi dalam {HARI_AKTIF} hari terakhir.</p></div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat aksen="hijau" ikon="orang" label="Sedang online (30 menit)" nilai={hitung("online")} />
        <Stat aksen="tosca" ikon="centang" label={`Aktif (${HARI_AKTIF} hari)`} nilai={hitung("online") + hitung("aktif")} sub={`dari ${lingkup.length} akun`} />
        <Stat aksen="emas" ikon="orang" label={`Tidak aktif > ${HARI_AKTIF} hari`} nilai={hitung("tidak")} />
        <Stat aksen="pink" ikon="orang" label="Belum pernah masuk" nilai={hitung("belum")} sub={hitung("mati") ? `${hitung("mati")} akun dimatikan` : undefined} />
      </div>
      <section className="kartu space-y-3">
        <div className="flex flex-wrap gap-2 text-sm print:hidden">
          <a href={url(stPilih, null)} className={pil(!desaPilih)}>Semua desa</a>
          <a href={url(stPilih, "daerah")} className={pil(desaPilih === "daerah")}>Daerah</a>
          {desa.map((x) => <a key={x.id} href={url(stPilih, String(x.id))} className={pil(desaPilih === String(x.id))}>{x.nama}</a>)}
        </div>
        <div className="flex flex-wrap gap-2 text-sm print:hidden">
          <a href={url(null, desaPilih)} className={pil(!stPilih)}>Semua status · {lingkup.length}</a>
          <a href={url("aktif7", desaPilih)} className={pil(stPilih === "aktif7")}>Aktif · {hitung("online") + hitung("aktif")}</a>
          {(Object.keys(STATUS) as KodeStatus[]).filter((k) => k !== "aktif" && k !== "online").map((k) => (
            <a key={k} href={url(k, desaPilih)} className={pil(stPilih === k)}>{STATUS[k].teks} · {hitung(k)}</a>))}
        </div>
        <p className="hidden print:block text-sm">{namaLingkup}{stPilih ? ` · ${stPilih === "aktif7" ? "Aktif" : STATUS[stPilih].teks}` : ""}</p>
        <div className="overflow-x-auto"><table className="tabel tabel-ringkas">
          <thead><tr><th className="w-10">No</th><th>Akun</th><th>Desa</th><th>Peran / kelompok</th><th>Status</th><th>Terakhir membuka</th><th>Terakhir masuk</th><th className="num">Jml masuk</th><th>Perangkat terakhir</th></tr></thead>
          <tbody>
            {tampil.length === 0 && <tr><td colSpan={9} className="text-slate-500">Tidak ada akun.</td></tr>}
            {tampil.map((r, i) => (
              <tr key={r.id}>
                <td className="text-slate-500">{i + 1}</td>
                <td><div className="font-medium">{r.username}</div>{r.nama && r.nama !== r.username && <div className="text-xs text-slate-500">{r.nama}</div>}</td>
                <td>{r.nama_desa ?? <span className="text-slate-400">Daerah</span>}</td>
                <td>{NAMA_PERAN[r.peran] ?? r.peran}{r.nama_kelompok && <div className="text-xs text-slate-500">{r.nama_kelompok}</div>}</td>
                <td><span className={`lencana ${STATUS[r.st].warna}`}>{STATUS[r.st].teks}</span></td>
                <td>{r.terakhir ? <><div>{lalu(r.terakhir)}</div><div className="text-xs text-slate-500">{wib(r.terakhir)}</div></> : <span className="text-slate-400">-</span>}</td>
                <td>{r.terakhir_masuk ? wib(r.terakhir_masuk) : <span className="text-slate-400">-</span>}</td>
                <td className="num">{Number(r.jumlah_masuk) || <span className="text-slate-400">0</span>}</td>
                <td>{r.perangkat ? <>{ringkasPerangkat(r.perangkat)}{r.kota && <div className="text-xs text-slate-500">{r.kota}</div>}</> : <span className="text-slate-400">-</span>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="text-xs text-slate-500">Catatan pemakaian dimulai 15 Desember 2026; akun yang hanya dipakai sebelum itu terhitung belum pernah masuk. &quot;Akun dimatikan&quot; = centang Aktif dilepas di Pengaturan › Pengguna (tidak bisa masuk). Akun operator tidak ditampilkan.</p>
      </section>
    </>
  );
}
