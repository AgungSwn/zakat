import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, lingkupKelompok, bolehLihatKelompok, catatLog } from "@/lib/auth";
import { periodeAktif, pilihKelompok, laporanKelompok, bolehUbah, ringkasanKelompok } from "@/lib/data";
import { angka, rupiah, hurufJudul, titik } from "@/lib/hitung";
import { PilihKelompok, Peringatan } from "@/components/ui";

const KAT = { 1: "Tanggungan ringan", 2: "Tanggungan sedang", 3: "Tanggungan berat" } as Record<number, string>;
type M = { id: number; nama: string; kategori: number; bagian_fitrah_so: string; bagian_maal_rp: string };

async function izin(kid: number) {
  const u = await wajibLogin("admin_desa", "kelompok");
  if (!(await bolehLihatKelompok(u, kid))) throw new Error("Tidak berhak");
  const p = await periodeAktif();
  const lk = await laporanKelompok(p.id, kid);
  // bagian maal ditetapkan desa, jadi admin tetap boleh mengubah selama periode belum dikunci
  if (!(bolehUbah(u, p, lk) || (u.peran === "admin_desa" && !p.dikunci))) throw new Error("Data sudah dikunci");
  return { u, p };
}

async function simpan(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p } = await izin(kid);
  const id = f.get("id") ? Number(f.get("id")) : null;
  const nama = hurufJudul(String(f.get("nama") ?? ""));
  const kat = [1, 2, 3].includes(Number(f.get("kategori"))) ? Number(f.get("kategori")) : 1;
  const so = Number(f.get("bagian_fitrah_so") || 0);
  const rp = Number(String(f.get("bagian_maal_rp") ?? "").replace(/\D/g, "") || 0);
  if (!nama) return;
  if (id) await sql`UPDATE mustahiq SET nama=${nama}, kategori=${kat}, bagian_fitrah_so=${so}, bagian_maal_rp=${rp} WHERE id=${id} AND kelompok_id=${kid} AND periode_id=${p.id}`;
  else await sql`INSERT INTO mustahiq (periode_id, kelompok_id, nama, kategori, bagian_fitrah_so, bagian_maal_rp) VALUES (${p.id}, ${kid}, ${nama}, ${kat}, ${so}, ${rp})`;
  await catatLog(u, id ? "ubah_mustahiq" : "tambah_mustahiq", { kid, nama });
  revalidatePath("/mustahiq");
}

async function hapus(f: FormData) {
  "use server";
  const kid = Number(f.get("kelompok_id"));
  const { u, p } = await izin(kid);
  await sql`DELETE FROM mustahiq WHERE id=${Number(f.get("id"))} AND kelompok_id=${kid} AND periode_id=${p.id}`;
  await catatLog(u, "hapus_mustahiq", { id: f.get("id") });
  revalidatePath("/mustahiq");
}

function Baris({ m, kid, edit }: { m?: M; kid: number; edit: boolean }) {
  return (
    <form action={simpan} className="grid grid-cols-2 md:grid-cols-12 gap-2 items-end py-2">
      <input type="hidden" name="kelompok_id" value={kid} />
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="col-span-2 md:col-span-4"><label className="label md:sr-only">Nama</label><input name="nama" defaultValue={m?.nama} className="input" disabled={!edit} required /></div>
      <div className="md:col-span-3"><label className="label md:sr-only">Kategori</label>
        <select name="kategori" defaultValue={m?.kategori ?? 1} className="input" disabled={!edit}>{[1, 2, 3].map((k) => <option key={k} value={k}>{k} · {KAT[k]}</option>)}</select></div>
      <div className="md:col-span-2"><label className="label md:sr-only">Fitrah (So')</label><input name="bagian_fitrah_so" type="number" step="0.25" min={0} defaultValue={m ? Number(m.bagian_fitrah_so) : 0} className="input" disabled={!edit} /></div>
      <div className="md:col-span-2"><label className="label md:sr-only">Maal (Rp)</label><input name="bagian_maal_rp" inputMode="numeric" defaultValue={m ? titik(m.bagian_maal_rp) : 0} className="input" disabled={!edit} /></div>
      {edit && <div className="col-span-2 md:col-span-1 flex gap-1"><button className="btn-utama !px-3 flex-1">{m ? "Simpan" : "Tambah"}</button></div>}
    </form>
  );
}

export default async function HalamanMustahiq({ searchParams }: { searchParams: Promise<{ d?: string; k?: string }> }) {
  const u = await wajibLogin();
  const sp = await searchParams;
  const p = await periodeAktif();
  const { ks, dipilih, desas, desaDipilih } = await pilihKelompok(lingkupKelompok(u), sp.k, sp.d);
  if (!dipilih) return <><PilihKelompok ks={ks} path="/mustahiq" desas={desas} desaDipilih={desaDipilih} /><Peringatan>{desas ? "Desa ini belum punya kelompok." : "Akun belum terhubung ke kelompok."}</Peringatan></>;
  const { lk, fitrah } = await ringkasanKelompok(p, dipilih);
  const edit = bolehUbah(u, p, lk) || (u.peran === "admin_desa" && !p.dikunci);
  const rows = (await sql`SELECT * FROM mustahiq WHERE periode_id=${p.id} AND kelompok_id=${dipilih.id} ORDER BY id`) as M[];
  const totSo = rows.reduce((a, r) => a + Number(r.bagian_fitrah_so), 0);
  const totRp = rows.reduce((a, r) => a + Number(r.bagian_maal_rp), 0);
  const hak = fitrah.konversi.mustahiq;
  return (
    <>
      <h1 className="judul">Mustahiq · {dipilih.nama}</h1>
      <PilihKelompok ks={ks} dipilih={dipilih} path="/mustahiq" desas={desas} desaDipilih={desaDipilih} />
      <Peringatan jenis={totSo === hak ? "hijau" : "kuning"}>
        Hak mustahiq kelompok dari zakat fitrah: <b>{hak} So'</b>. Sudah dibagikan: <b>{angka(totSo)} So'</b>
        {totSo !== hak && <> · selisih {angka(hak - totSo)} So'</>}. Total bagian maal: <b>{rupiah(totRp)}</b> (ditetapkan desa).
      </Peringatan>
      <div className="kartu">
        <div className="hidden md:grid grid-cols-12 gap-2 text-xs font-medium text-tosca-800 border-b border-tosca-100 pb-2">
          <div className="col-span-4">Nama</div><div className="col-span-3">Kategori</div><div className="col-span-2">Fitrah (So')</div><div className="col-span-2">Maal (Rp)</div>
        </div>
        <div className="divide-y divide-tosca-100">
          {rows.map((m) => (
            <div key={m.id} className="relative">
              <Baris m={m} kid={dipilih.id} edit={edit} />
              {edit && <form action={hapus} className="text-right -mt-1 mb-1"><input type="hidden" name="kelompok_id" value={dipilih.id} /><input type="hidden" name="id" value={m.id} /><button className="text-xs text-rose-600">Hapus</button></form>}
            </div>
          ))}
          {edit && <div className="pt-2"><div className="text-xs text-tosca-700 font-medium">Tambah mustahiq</div><Baris kid={dipilih.id} edit /></div>}
        </div>
      </div>
    </>
  );
}
