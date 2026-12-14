"use client";
import { useRef, useState } from "react";

/**
 * Pilihan Beras / Uang langsung di daftar muzaki.
 * Beras: tersimpan begitu dipilih. Uang: muncul isian nominal (awal = titipan uang / So' kelompok), tersimpan saat Enter / tombol Simpan.
 */
export function PilihBentuk({ aksi, kid, id, bentuk, nominal, saran }: {
  aksi: (f: FormData) => Promise<void>; kid: number; id: number; bentuk: string; nominal: number | null; saran?: number;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [pilih, setPilih] = useState(bentuk);
  const [nilai, setNilai] = useState(nominal ? nominal.toLocaleString("id-ID") : "");
  const berubah = pilih === "uang" && nilai.replace(/\D/g, "") !== String(nominal ?? "");
  return (
    <form ref={ref} action={aksi} className="inline-flex items-center gap-1">
      <input type="hidden" name="kelompok_id" value={kid} /><input type="hidden" name="id" value={id} />
      <select name="bentuk" value={pilih} className="input input-rapat !w-auto !py-0.5 text-xs"
        onChange={(e) => {
          setPilih(e.target.value);
          // isi awal nominal dengan titipan uang / So' kelompok; tetap bisa diganti
          if (e.target.value === "uang" && !nilai && saran) setNilai(saran.toLocaleString("id-ID"));
          if (e.target.value === "beras") setTimeout(() => ref.current?.requestSubmit(), 0);
        }}>
        <option value="beras">Beras</option><option value="uang">Uang</option>
      </select>
      {pilih === "uang" && (
        <>
          <input name="nominal_uang" inputMode="numeric" required placeholder="Rp…" value={nilai} autoFocus={bentuk !== "uang"}
            onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); setNilai(d ? Number(d).toLocaleString("id-ID") : ""); }}
            className="input input-rapat !w-24 !py-0.5 text-xs text-right" />
          {berubah && <button className="btn-utama !px-2 !py-0.5 text-xs">Simpan</button>}
        </>
      )}
    </form>
  );
}
