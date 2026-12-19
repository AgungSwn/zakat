import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { wajibLogin, catatLog } from "@/lib/auth";
import { daftarDesa, daftarKelompok } from "@/lib/data";
import { hurufJudul } from "@/lib/hitung";

type Tingkat = "daerah" | "desa" | "kelompok";
type Amil = { id: number; tingkat: Tingkat; desa_id: number | null; kelompok_id: number | null; nama: string; keterangan: string | null; hp: string | null; aktif: boolean };

const TINGKAT: [Tingkat, string, string][] = [
  ["daerah", "Amil Daerah", "bg-emerald-50 text-emerald-800 ring-emerald-200"],
  ["desa", "Amil Desa", "bg-sky-50 text-sky-800 ring-sky-200"],
  ["kelompok", "Amil Kelompok", "bg-amber-50 text-amber-800 ring-amber-200"],
];

async function simpanAmil(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_daerah");
  const id = f.get("id") ? Number(f.get("id")) : null;
  const tingkat = (["daerah", "desa", "kelompok"].includes(String(f.get("tingkat"))) ? String(f.get("tingkat")) : "daerah") as Tingkat;
  const nama = hurufJudul(String(f.get("nama") ?? ""));
  const ket = String(f.get("keterangan") ?? "").trim() || null;
  const hp = String(f.get("hp") ?? "").replace(/[^\d+]/g, "") || null;
  if (!nama) return;
  let desa: number | null = null, kel: number | null = null;
  if (tingkat === "kelompok") {
    kel = Number(f.get("kelompok_id")) || null;
    if (!kel) return;
    desa = Number((await sql`SELECT desa_id FROM kelompok WHERE id=${kel}`)[0]?.desa_id) || null;
  } else if (tingkat === "desa") {
    desa = Number(f.get("desa_id")) || null;
    if (!desa) return;
  }
  if (id) await sql`UPDATE amil SET nama=${nama}, keterangan=${ket}, hp=${hp}, desa_id=${desa}, kelompok_id=${kel}, aktif=${f.get("aktif") === "on"} WHERE id=${id}`;
  else await sql`INSERT INTO amil (tingkat, desa_id, kelompok_id, nama, keterangan, hp) VALUES (${tingkat}, ${desa}, ${kel}, ${nama}, ${ket}, ${hp})`;
  await catatLog(u, id ? "ubah_amil" : "tambah_amil", { id, tingkat, nama });
  revalidatePath("/pengaturan");
}

async function hapusAmil(f: FormData) {
  "use server";
  const u = await wajibLogin("admin_daerah");
  await sql`DELETE FROM amil WHERE id=${Number(f.get("id"))}`;
  await catatLog(u, "hapus_amil", { id: f.get("id") });
  revalidatePath("/pengaturan");
}

/** Tab "Amil": daftar amil se-daerah, dibagi Amil Daerah / Amil Desa / Amil Kelompok. */
export async function TabAmil({ a, d }: { a?: string; d?: string }) {
  const tingkat: Tingkat = a === "desa" || a === "kelompok" ? a : "daerah";
  const desas = await daftarDesa();
  const ks = await daftarKelompok({ desa: null, kelompok: null });
  const semua = (await sql`SELECT a.* FROM amil a LEFT JOIN desa d ON d.id=a.desa_id LEFT JOIN kelompok k ON k.id=a.kelompok_id
    ORDER BY d.urutan NULLS FIRST, k.urutan NULLS FIRST, lower(a.nama), a.id`) as Amil[];
  const hit = (t: Tingkat) => semua.filter((x) => x.tingkat === t).length;
  const desaPilih = tingkat === "daerah" ? null : desas.find((x) => String(x.id) === d) ?? null;
  const rows = semua.filter((x) => x.tingkat === tingkat && (!desaPilih || x.desa_id === desaPilih.id));
  const ksPilih = ks.filter((k) => !desaPilih || k.desa_id === desaPilih.id);
  const namaDesa = (id: number | null) => desas.find((x) => x.id === id)?.nama ?? "";
  const url = (t: Tingkat, desa?: number | null) => `/pengaturan?tab=amil&a=${t}${desa ? `&d=${desa}` : ""}`;
  const pilihKel = (nilai?: number | null, form?: string) => (
    <select name="kelompok_id" form={form} defaultValue={nilai ?? ""} className="input input-rapat !w-44" required>
      <option value="">— pilih kelompok</option>
      {desas.filter((x) => ksPilih.some((k) => k.desa_id === x.id)).map((x) => (
        <optgroup key={x.id} label={`Desa ${x.nama}`}>{ksPilih.filter((k) => k.desa_id === x.id).map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}</optgroup>
      ))}
    </select>
  );
  const pilihDesa = (nilai?: number | null, form?: string) => (
    <select name="desa_id" form={form} defaultValue={nilai ?? desaPilih?.id ?? ""} className="input input-rapat !w-40" required>
      <option value="">— pilih desa</option>{desas.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}
    </select>
  );

  return (
    <section className="kartu space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold text-tosca-800 mr-2">Daftar amil se-daerah</h2>
        {TINGKAT.map(([t, l, w]) => (
          <a key={t} href={url(t, desaPilih?.id)} className={`lencana ring-1 !px-3 !py-1 ${tingkat === t ? w + " font-semibold" : "bg-white text-slate-500 ring-slate-200 hover:bg-tosca-50"}`}>{l} · {hit(t)}</a>
        ))}
      </div>
      {tingkat !== "daerah" && (
        <div className="flex flex-wrap gap-1.5 text-xs">
          <a href={url(tingkat)} className={`lencana ring-1 ${!desaPilih ? "bg-tosca-100 text-tosca-800 ring-tosca-300" : "bg-white text-slate-500 ring-slate-200"}`}>Semua desa</a>
          {desas.map((x) => <a key={x.id} href={url(tingkat, x.id)} className={`lencana ring-1 ${desaPilih?.id === x.id ? "bg-tosca-100 text-tosca-800 ring-tosca-300" : "bg-white text-slate-500 ring-slate-200"}`}>{x.nama}</a>)}
        </div>
      )}

      {rows.map((x) => (
        <form key={x.id} id={`f-amil${x.id}`} action={simpanAmil}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="tingkat" value={x.tingkat} /></form>
      ))}
      <form id="f-amil-baru" action={simpanAmil}><input type="hidden" name="tingkat" value={tingkat} /></form>
      <div className="overflow-x-auto"><table className="tabel tabel-isian">
        <thead><tr><th className="w-10">No</th>{tingkat !== "daerah" && <th>Desa</th>}{tingkat === "kelompok" && <th>Kelompok</th>}<th>Nama</th><th>Dapukan</th><th>HP</th><th>Aktif</th><th></th></tr></thead>
        <tbody>
          {rows.map((x, i) => {
            const f = `f-amil${x.id}`;
            return (
              <tr key={`${x.id}-${x.nama}-${x.keterangan}-${x.hp}-${x.desa_id}-${x.kelompok_id}-${x.aktif}`} className={x.aktif ? "" : "opacity-60"}>
                <td className="text-slate-500">{i + 1}</td>
                {tingkat === "desa" && <td>{pilihDesa(x.desa_id, f)}</td>}
                {tingkat === "kelompok" && <><td className="text-slate-500">{namaDesa(x.desa_id)}</td><td>{pilihKel(x.kelompok_id, f)}</td></>}
                <td><input form={f} name="nama" defaultValue={x.nama} className="input input-rapat !w-56" required /></td>
                <td><input form={f} name="keterangan" defaultValue={x.keterangan ?? ""} placeholder="mis. Ketua, Bendahara" className="input input-rapat !w-48" /></td>
                <td><input form={f} name="hp" type="tel" inputMode="tel" defaultValue={x.hp ?? ""} placeholder="08…" className="input input-rapat !w-36" /></td>
                <td className="text-center"><input form={f} type="checkbox" name="aktif" defaultChecked={x.aktif} /></td>
                <td className="whitespace-nowrap"><button form={f} className="btn-garis !py-1 !px-3">Simpan</button>
                  <form action={hapusAmil} className="inline"><input type="hidden" name="id" value={x.id} /><button className="text-xs text-rose-600 ml-2">Hapus</button></form></td>
              </tr>
            );
          })}
          <tr className="bg-emas-300/10">
            <td className="text-center text-tosca-600">+</td>
            {tingkat === "desa" && <td>{pilihDesa(undefined, "f-amil-baru")}</td>}
            {tingkat === "kelompok" && <><td></td><td>{pilihKel(undefined, "f-amil-baru")}</td></>}
            <td><input form="f-amil-baru" name="nama" placeholder={`Nama ${TINGKAT.find(([t]) => t === tingkat)![1].toLowerCase()} baru`} className="input input-rapat !w-56" required /></td>
            <td><input form="f-amil-baru" name="keterangan" placeholder="mis. Ketua, Bendahara" className="input input-rapat !w-48" /></td>
            <td><input form="f-amil-baru" name="hp" type="tel" inputMode="tel" placeholder="08…" className="input input-rapat !w-36" /></td>
            <td></td>
            <td><button form="f-amil-baru" className="btn-utama !py-1 !px-3">Tambah</button></td>
          </tr>
        </tbody>
      </table></div>
      {rows.length === 0 && <p className="text-sm text-slate-500">Belum ada {TINGKAT.find(([t]) => t === tingkat)![1].toLowerCase()}{desaPilih ? ` di Desa ${desaPilih.nama}` : ""}.</p>}
      {tingkat === "kelompok" && !desaPilih && rows.length > 0 && <p className="text-xs text-slate-500">Pilih desa di atas untuk mempersempit daftar dan pilihan kelompok.</p>}
    </section>
  );
}
