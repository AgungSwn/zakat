import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, catatLog } from "@/lib/auth";
import { periodeAktif, ringkasanDesa } from "@/lib/data";
import { rupiah, hurufJudul, titik } from "@/lib/hitung";
import { Peringatan, Stat } from "@/components/ui";
import { Cetak } from "@/components/Cetak";

type A = { id: number; nama: string; dibayar: string | null; lunas: boolean };

async function simpan(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_desa");
  const p = await periodeAktif();
  if (p.dikunci) throw new Error("Periode dikunci");
  const d = u.desa_id!;
  const id = f.get("id") ? Number(f.get("id")) : null;
  const nama = hurufJudul(String(f.get("nama") ?? ""));
  const raw = String(f.get("dibayar") ?? "").replace(/\D/g, "");
  const dibayar = raw ? Number(raw) : null;
  const lunas = f.get("lunas") === "on";
  if (!nama) return;
  if (id) await sql`UPDATE amil_desa SET nama=${nama}, dibayar=${dibayar}, lunas=${lunas} WHERE id=${id} AND periode_id=${p.id} AND desa_id=${d}`;
  else await sql`INSERT INTO amil_desa (periode_id, desa_id, nama, dibayar, lunas) VALUES (${p.id}, ${d}, ${nama}, ${dibayar}, ${lunas})`;
  await catatLog(u, "amil_desa", { id, nama, dibayar, lunas });
  revalidatePath("/amil");
}
async function hapus(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_desa");
  const p = await periodeAktif();
  if (p.dikunci) throw new Error("Periode dikunci");
  await sql`DELETE FROM amil_desa WHERE id=${Number(f.get("id"))} AND desa_id=${u.desa_id} AND periode_id=${p.id}`;
  await catatLog(u, "hapus_amil", { id: f.get("id") });
  revalidatePath("/amil");
}

export default async function AmilDesa() {
  const u = await wajibLogin("admin_desa");
  const p = await periodeAktif();
  const D = await ringkasanDesa(p, u.desa_id!);
  const rows = (await sql`SELECT * FROM amil_desa WHERE periode_id=${p.id} AND desa_id=${u.desa_id} ORDER BY id`) as A[];
  const per = rows.length ? D.amilDesaPool / rows.length : 0;
  const dibayar = rows.reduce((a, r) => a + Number(r.dibayar ?? 0), 0);
  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="judul">Bagian Amil Zakat Desa {u.nama_desa} {p.tahun}</h1><Cetak /></div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Dari zakat maal" nilai={rupiah(D.maal.amilDesa)} />
        <Stat label="Dari zakat fitrah" nilai={rupiah(D.fitrah.amilDesaRp)} />
        <Stat label="Jumlah" nilai={rupiah(D.amilDesaPool)} />
        <Stat label={`Per orang (${rows.length} amil)`} nilai={rupiah(per)} sub={`dibulatkan ${rupiah(Math.round(per / 1000) * 1000)}`} />
      </div>
      <Peringatan jenis={Math.abs(D.amilDesaPool - dibayar) < 1 ? "hijau" : "kuning"}>Sudah diserahkan {rupiah(dibayar)} dari {rupiah(D.amilDesaPool)} · selisih pembulatan {rupiah(D.amilDesaPool - dibayar)}.</Peringatan>
      {/* Versi cetak: daftar amil sebagai tabel (isian di bawah disembunyikan saat dicetak) */}
      <div className="kartu !p-0 overflow-x-auto hidden print:block">
        <table className="tabel tabel-ringkas tabel-angka">
          <thead><tr><th>No</th><th>Nama amil desa</th><th className="num">Diserahkan (Rp)</th><th>Keterangan</th></tr></thead>
          <tbody>
            {rows.map((a, i) => (
              <tr key={a.id}><td className="text-slate-500">{i + 1}</td><td className="font-medium">{a.nama}</td><td className="num">{a.dibayar != null ? rupiah(Number(a.dibayar)) : "-"}</td><td>{a.lunas ? "Lunas" : "Belum lunas"}</td></tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={4} className="text-slate-500">Belum ada amil desa.</td></tr>}
            <tr className="font-semibold bg-tosca-50"><td colSpan={2}>Jumlah</td><td className="num">{rupiah(dibayar)}</td><td></td></tr>
          </tbody>
        </table>
      </div>
      <div className="kartu divide-y divide-tosca-100 print:hidden">
        {rows.map((a) => (
          <div key={a.id} className="py-2 flex flex-wrap gap-2 items-end">
            <form action={simpan} className="flex flex-wrap gap-2 items-end flex-1">
              <input type="hidden" name="id" value={a.id} />
              <div className="flex-1 min-w-40"><label className="label">Nama</label><input name="nama" defaultValue={a.nama} className="input" /></div>
              <div><label className="label">Diserahkan (Rp)</label><input inputMode="numeric" name="dibayar" defaultValue={titik(a.dibayar)} placeholder={rupiah(Math.round(per / 1000) * 1000)} className="input !w-36" /></div>
              <label className="flex items-center gap-1 text-sm pb-2"><input type="checkbox" name="lunas" defaultChecked={a.lunas} /> Lunas</label>
              <button className="btn-utama">Simpan</button>
            </form>
            <form action={hapus}><input type="hidden" name="id" value={a.id} /><button className="btn-bahaya">Hapus</button></form>
          </div>
        ))}
        <form action={simpan} className="pt-3 flex gap-2 items-end">
          <div className="flex-1"><label className="label">Tambah amil desa</label><input name="nama" className="input" /></div>
          <button className="btn-garis">Tambah</button>
        </form>
      </div>
    </>
  );
}
