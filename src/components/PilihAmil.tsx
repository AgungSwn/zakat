/** Pilihan nama PIC serah terima dari daftar amil. Kalau daftar kosong, tetap bisa ketik nama. */
export function PilihAmil({ label, daftar, tingkat }: { label: string; daftar: string[]; tingkat: string }) {
  return (
    <div className="w-60">
      <label className="label">{label}</label>
      {daftar.length > 0 ? (
        <select name="nama" required defaultValue="" className="input">
          <option value="" disabled>Pilih {tingkat}</option>
          {daftar.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      ) : (
        <>
          <input name="nama" required placeholder={`Nama ${tingkat}`} className="input" />
          <div className="text-[11px] text-amber-700 mt-0.5">Daftar {tingkat} belum diisi di Pengaturan → Amil.</div>
        </>
      )}
    </div>
  );
}
