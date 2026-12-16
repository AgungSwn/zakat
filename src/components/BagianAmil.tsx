import { rupiah, angka, titik, bagiAdil } from "@/lib/hitung";
import type { AmilBagian } from "@/lib/data";
import { Peringatan, Stat } from "./ui";

type Aksi = (f: FormData) => Promise<void>;
/** Kunci baris ikut isi datanya, supaya isian (defaultValue/defaultChecked) diperbarui setelah tersimpan. */
const kunci = (a: AmilBagian) => [a.id, a.nama, a.porsi, a.diserahkan_so, a.diserahkan_rp, a.lunas].join("|");

/**
 * Pembagian bagian amil per orang (tingkat kelompok / daerah).
 * Hak tiap orang = jumlah bagian × porsi orang itu ÷ jumlah porsi; uang dibulatkan ke ribuan, fitrah ke ½ So'.
 * Pembulatan memakai metode sisa terbesar, jadi jumlah hak selalu sama persis dengan bagian amil.
 */
export function BagianAmil({ rows, so, harga, rp, rincianRp, edit, simpan, hapus, isiDaftar, catatSemua, tersembunyi, sebutan, daftarPengaturan }: {
  rows: AmilBagian[];
  /** bagian fitrah (So') — hanya amil kelompok */
  so?: number;
  /** harga jual per So', untuk keterangan setara Rp */
  harga?: number;
  /** bagian uang (Rp) */
  rp: number;
  rincianRp: { label: string; nilai: number }[];
  edit: boolean;
  simpan: Aksi; hapus: Aksi; isiDaftar: Aksi; catatSemua: Aksi;
  /** isian tersembunyi yang ikut dikirim tiap form, mis. kelompok_id */
  tersembunyi: Record<string, string | number>;
  /** "amil kelompok" / "amil daerah" */
  sebutan: string;
  /** nama amil aktif dari Pengaturan → Amil yang belum ada di daftar */
  daftarPengaturan: string[];
}) {
  const adaSo = so != null;
  const porsi = rows.map((r) => Number(r.porsi) || 1);
  const hakSo = adaSo ? bagiAdil(so!, porsi, 0.5) : [];
  const hakRp = bagiAdil(rp, porsi, 1000);
  const dsSo = rows.reduce((a, r) => a + Number(r.diserahkan_so ?? 0), 0);
  const dsRp = rows.reduce((a, r) => a + Number(r.diserahkan_rp ?? 0), 0);
  const lunas = rows.filter((r) => r.lunas).length;
  const belumDicatat = rows.filter((r) => !r.lunas).length;
  const H = () => Object.entries(tersembunyi).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />);
  const kol = 6 + (adaSo ? 2 : 0) + (edit ? 1 : 0);
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {adaSo && <Stat label="Bagian fitrah" nilai={`${angka(so!)} So'`} sub={harga ? `setara Rp ${rupiah(so! * harga)}` : undefined} aksen="emas" />}
        <Stat label="Bagian uang (Rp)" nilai={rupiah(rp)} sub={rincianRp.length < 2 ? undefined : rincianRp.map((x) => `${x.label} ${rupiah(x.nilai)}`).join(" · ")} aksen="hijau" />
        <Stat label={`Jumlah ${sebutan}`} nilai={`${rows.length} orang`} sub={`${rows.reduce((a, _, i) => a + porsi[i], 0).toString().replace(".", ",")} porsi`} aksen="biru" />
        <Stat label="Sudah lunas" nilai={`${lunas} / ${rows.length}`} aksen="ungu" />
      </div>
      <Peringatan jenis={rows.length && Math.abs(rp - dsRp) < 1 && (!adaSo || Math.abs(so! - dsSo) < 0.001) ? "hijau" : "kuning"}>
        Sudah diserahkan {adaSo && <>{angka(dsSo)} dari {angka(so!)} So' dan </>}Rp {rupiah(dsRp)} dari Rp {rupiah(rp)}
        {adaSo && Math.abs(so! - dsSo) >= 0.001 && <> · sisa {angka(so! - dsSo)} So'</>}{Math.abs(rp - dsRp) >= 1 && <> · sisa Rp {rupiah(rp - dsRp)}</>}.
      </Peringatan>

      {edit && rows.length === 0 && (
        <Peringatan>Belum ada daftar {sebutan}. Tambahkan nama di bawah{daftarPengaturan.length ? <>, atau ambil dari daftar amil di Pengaturan.</> : "."}</Peringatan>
      )}

      <div className="kartu !p-0 overflow-x-auto">
        {rows.map((a) => <form key={kunci(a)} id={`ab${a.id}`} action={simpan}><input type="hidden" name="id" value={a.id} />{H()}</form>)}
        <form id="ab-baru" action={simpan}>{H()}</form>
        <table className="tabel tabel-ringkas">
          <thead>
            <tr>
              <th>No</th><th>Nama {sebutan}</th><th className="!text-right">Porsi</th>
              {adaSo && <th className="!text-right">Hak<br />(So&apos;)</th>}<th className="!text-right">Hak<br />(Rp)</th>
              {adaSo && <th className="!text-right">Diserahkan<br />(So&apos;)</th>}<th className="!text-right">Diserahkan<br />(Rp)</th><th>Lunas</th>
              {edit && <th className="print:hidden"></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((a, i) => {
              const f = `ab${a.id}`;
              return (
                <tr key={kunci(a)}>
                  <td className="text-slate-500">{i + 1}</td>
                  <td className="font-medium">{edit ? <><input form={f} name="nama" defaultValue={a.nama} className="input input-rapat !w-40 print:hidden" required /><span className="hidden print:inline">{a.nama}</span></> : a.nama}</td>
                  <td className="text-right tabular-nums">{edit ? <><input form={f} name="porsi" inputMode="decimal" defaultValue={String(Number(a.porsi)).replace(".", ",")} className="input input-rapat !w-14 text-right print:hidden" /><span className="hidden print:inline">{angka(porsi[i])}</span></> : angka(porsi[i])}</td>
                  {adaSo && <td className="text-right tabular-nums text-amber-800">{angka(hakSo[i])}</td>}
                  <td className="text-right tabular-nums whitespace-nowrap text-hijau-800">{rupiah(hakRp[i])}</td>
                  {adaSo && <td className="text-right tabular-nums">{edit ? <><input form={f} name="so" inputMode="decimal" defaultValue={a.diserahkan_so != null ? angka(Number(a.diserahkan_so)) : ""} placeholder={angka(hakSo[i])} className="input input-rapat !w-16 text-right print:hidden" /><span className="hidden print:inline">{a.diserahkan_so != null ? angka(Number(a.diserahkan_so)) : "-"}</span></> : a.diserahkan_so != null ? angka(Number(a.diserahkan_so)) : "-"}</td>}
                  <td className="text-right tabular-nums">{edit ? <><input form={f} name="rp" inputMode="numeric" defaultValue={titik(a.diserahkan_rp)} placeholder={rupiah(hakRp[i])} className="input input-rapat !w-24 text-right print:hidden" /><span className="hidden print:inline">{a.diserahkan_rp != null ? rupiah(Number(a.diserahkan_rp)) : "-"}</span></> : a.diserahkan_rp != null ? rupiah(Number(a.diserahkan_rp)) : "-"}</td>
                  <td>{edit ? <><label className="flex items-center gap-1 print:hidden"><input form={f} type="checkbox" name="lunas" defaultChecked={a.lunas} aria-label="Lunas" /></label><span className="hidden print:inline">{a.lunas ? "Lunas" : "Belum"}</span></> : a.lunas ? <span className="lencana bg-tosca-100 text-tosca-800">Lunas</span> : <span className="text-slate-500">Belum</span>}</td>
                  {edit && (
                    <td className="print:hidden whitespace-nowrap">
                      <button form={f} className="btn-utama !py-1 !px-3">Simpan</button>{" "}
                      <form action={hapus} className="inline"><input type="hidden" name="id" value={a.id} />{H()}<button className="btn-bahaya !py-1 !px-3">Hapus</button></form>
                    </td>
                  )}
                </tr>
              );
            })}
            {rows.length === 0 && !edit && <tr><td colSpan={kol} className="text-slate-500">Belum ada daftar {sebutan}.</td></tr>}
            {edit && (
              <tr className="print:hidden bg-tosca-50/40">
                <td className="text-slate-400">+</td>
                <td><input form="ab-baru" name="nama" placeholder={`Nama ${sebutan} baru`} className="input input-rapat !w-40" required /></td>
                <td className="text-right"><input form="ab-baru" name="porsi" inputMode="decimal" defaultValue="1" className="input input-rapat !w-14 text-right" /></td>
                <td colSpan={kol - 4}></td>
                <td><button form="ab-baru" className="btn-garis !py-1 !px-3">Tambah</button></td>
              </tr>
            )}
            <tr className="font-semibold bg-tosca-50">
              <td colSpan={3}>Jumlah</td>
              {adaSo && <td className="num">{angka(hakSo.reduce((a, b) => a + b, 0))}</td>}
              <td className="num">{rupiah(hakRp.reduce((a, b) => a + b, 0))}</td>
              {adaSo && <td className="num">{angka(dsSo)}</td>}
              <td className="num">{rupiah(dsRp)}</td><td>{lunas}/{rows.length}</td>
              {edit && <td className="print:hidden"></td>}
            </tr>
          </tbody>
        </table>
      </div>

      {edit && (rows.length > 0 || daftarPengaturan.length > 0) && (
        <div className="flex flex-wrap gap-2 print:hidden">
          {daftarPengaturan.length > 0 && (
            <form action={isiDaftar}>{H()}<button className="btn-garis">Ambil {daftarPengaturan.length} nama dari daftar amil (Pengaturan)</button></form>
          )}
          {belumDicatat > 0 && (
            <form action={catatSemua}>
              {H()}
              {rows.map((a, i) => !a.lunas && (
                <span key={a.id}><input type="hidden" name="id" value={a.id} />{adaSo && <input type="hidden" name={`so_${a.id}`} value={hakSo[i]} />}<input type="hidden" name={`rp_${a.id}`} value={Math.round(hakRp[i])} /></span>
              ))}
              <button className="btn-utama">Catat diserahkan sesuai hak ({belumDicatat} orang belum lunas)</button>
            </form>
          )}
        </div>
      )}
      <p className="text-xs text-slate-500 print:hidden">
        Hak dibagi menurut porsi (biasanya 1 per orang; isi 2 bila seseorang mendapat dua bagian). Uang dibulatkan ke ribuan{adaSo ? ", fitrah ke ½ So'" : ""}, sisa pembulatan diberikan ke porsi terbesar sehingga jumlahnya pas.
      </p>
    </>
  );
}
