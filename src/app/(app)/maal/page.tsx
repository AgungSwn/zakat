import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, lingkupKelompok, bolehLihatKelompok, catatLog, tingkatDesa } from "@/lib/auth";
import { periodeAktif, pilihKelompok, laporanKelompok, bolehUbah } from "@/lib/data";
import { hitungMaal, persenDariPeriode, persenDesa, rupiah, pctLabel, hurufJudul, BAGIAN, LABEL_BAGIAN, type MaalRow } from "@/lib/hitung";
import { PilihKelompok, Peringatan, Stat } from "@/components/ui";

const JENIS = [["maal", "Maal"], ["tijaroh", "Tijaroh (dagang)"], ["zuru", "Zuru' (pertanian)"], ["ternak", "Ternak"]];

async function izin(kid: number | null) {
  const u = await wajibLogin("admin_desa", "kelompok");
  const p = await periodeAktif();
  if (kid == null) { if (u.peran !== "admin_desa" || p.dikunci || u.desa_id == null) throw new Error("Tidak berhak"); return { u, p, desaId: u.desa_id }; }
  if (!(await bolehLihatKelompok(u, kid))) throw new Error("Tidak berhak");
  const lk = await laporanKelompok(p.id, kid);
  if (!bolehUbah(u, p, lk)) throw new Error("Data sudah dikunci");
  const desaId = Number((await sql`SELECT desa_id FROM kelompok WHERE id = ${kid}`)[0].desa_id);
  return { u, p, desaId };
}

async function tambah(f: FormData) {
  "use server";
  const kid = f.get("kelompok_id") ? Number(f.get("kelompok_id")) : null;
  const { u, p, desaId } = await izin(kid);
  const jumlah = Number(String(f.get("jumlah")).replace(/\D/g, ""));
  const jenis = JENIS.some(([j]) => j === f.get("jenis")) ? String(f.get("jenis")) : "maal";
  const nama = hurufJudul(String(f.get("nama_muzaki") ?? ""));
  if (!nama || !jumlah) return;
  await sql`INSERT INTO zakat_maal (periode_id, kelompok_id, desa_id, nama_muzaki, jenis, jumlah) VALUES (${p.id}, ${kid}, ${desaId}, ${nama}, ${jenis}, ${jumlah})`;
  await catatLog(u, "tambah_maal", { kid, nama, jumlah });
  revalidatePath("/maal");
}

async function hapus(f: FormData) {
  "use server";
  const kid = f.get("kelompok_id") ? Number(f.get("kelompok_id")) : null;
  const { u, p, desaId } = await izin(kid);
  await sql`DELETE FROM zakat_maal WHERE id = ${Number(f.get("id"))} AND periode_id = ${p.id} AND desa_id = ${desaId} AND kelompok_id IS NOT DISTINCT FROM ${kid}`;
  await catatLog(u, "hapus_maal", { id: f.get("id") });
  revalidatePath("/maal");
}

export default async function HalamanMaal({ searchParams }: { searchParams: Promise<{ d?: string; k?: string }> }) {
  const u = await wajibLogin();
  const sp = await searchParams;
  const p = await periodeAktif();
  const lingkup = lingkupKelompok(u);
  const { ks, dipilih: dk, desas, desaDipilih } = await pilihKelompok(lingkup, sp.k, sp.d);
  if (!dk && !(sp.k === "desa" && tingkatDesa(u))) return <><PilihKelompok ks={ks} path="/maal" desas={desas} desaDipilih={desaDipilih} /><Peringatan>{desas ? "Desa ini belum punya kelompok." : "Akun belum terhubung ke kelompok."}</Peringatan></>;
  const desa = sp.k === "desa" && tingkatDesa(u) && u.desa_id != null;
  const dipilih = desa ? undefined : dk;
  const kid = desa ? null : dipilih!.id;
  const pct = desa ? persenDesa(p) : persenDariPeriode(p);
  const edit = desa ? u.peran === "admin_desa" && !p.dikunci : bolehUbah(u, p, await laporanKelompok(p.id, kid!));
  const rows = (await sql`SELECT id, nama_muzaki, jenis, jumlah, kelompok_id FROM zakat_maal WHERE periode_id=${p.id} AND kelompok_id IS NOT DISTINCT FROM ${kid} AND (${kid}::int IS NOT NULL OR desa_id = ${u.desa_id}::int) ORDER BY id`) as MaalRow[];
  const h = hitungMaal(rows, pct);
  const nisab = Number(p.harga_emas_per_gram) * Number(p.nisab_gram);
  const bagian = BAGIAN.filter((b) => pct[b] > 0);
  return (
    <>
      <h1 className="judul">Zakat Maal, Tijaroh, Zuru' & Ternak · {desa ? `Desa ${u.nama_desa}` : dipilih!.nama}</h1>
      <div className="flex gap-2 overflow-x-auto">
        <PilihKelompok ks={ks} dipilih={dipilih} path="/maal" desas={desas} desaDipilih={desaDipilih} />
        {tingkatDesa(u) && <a href="/maal?k=desa" className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm border ${desa ? "bg-tosca-500 text-white border-tosca-500" : "bg-white border-tosca-200 text-tosca-800"}`}>Langsung ke Desa</a>}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Harga emas / gram" nilai={rupiah(Number(p.harga_emas_per_gram))} />
        <Stat label={`Nisab (${Number(p.nisab_gram)} gr)`} nilai={rupiah(nisab)} />
        <Stat label={`Zakat 2,5% atas nisab`} nilai={rupiah(nisab * Number(p.kadar_maal))} />
        <Stat label="Total maal" nilai={rupiah(h.total)} />
      </div>
      {edit && (
        <form action={tambah} className="kartu baris-isian">
          {kid && <input type="hidden" name="kelompok_id" value={kid} />}
          <div className="w-full sm:w-64"><label className="label">Nama muzaki</label><input name="nama_muzaki" className="input" required /></div>
          <div className="w-44"><label className="label">Jenis</label><select name="jenis" className="input">{JENIS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="lebar-uang"><label className="label">Jumlah</label><input name="jumlah" inputMode="numeric" className="input" required /></div>
          <button className="btn-utama">Tambah</button>
        </form>
      )}
      <div className="kartu !p-0 overflow-x-auto">
        <table className="tabel">
          <thead><tr><th>Nama</th><th>Jenis</th><th className="num">Jumlah</th>{bagian.map((b) => <th key={b} className="num">{LABEL_BAGIAN[b]} {pctLabel(pct[b])}</th>)}{edit && <th></th>}</tr></thead>
          <tbody>
            {h.baris.map((r) => (
              <tr key={r.id}>
                <td>{r.nama_muzaki}</td><td className="capitalize">{r.jenis}</td><td className="num">{rupiah(r.jumlah)}</td>
                {bagian.map((b) => <td key={b} className="num">{rupiah(r.bagian[b])}</td>)}
                {edit && <td><form action={hapus}>{kid && <input type="hidden" name="kelompok_id" value={kid} />}<input type="hidden" name="id" value={r.id} /><button className="text-rose-600 text-xs">Hapus</button></form></td>}
              </tr>
            ))}
            <tr className="font-semibold bg-tosca-50"><td colSpan={2}>Jumlah</td><td className="num">{rupiah(h.total)}</td>{bagian.map((b) => <td key={b} className="num">{rupiah(h.sum[b])}</td>)}{edit && <td></td>}</tr>
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-6 text-center text-slate-500 text-sm">Belum ada zakat maal.</p>}
      </div>
      {desa && <Peringatan jenis="hijau">Zakat maal yang diterima langsung desa dibagi tanpa amil kelompok: {BAGIAN.filter((b) => pct[b] > 0).map((b) => `${LABEL_BAGIAN[b]} ${pctLabel(pct[b])}`).join(", ")}.</Peringatan>}
    </>
  );
}
