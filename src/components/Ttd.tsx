/** Kolom tanda tangan cetak: label di atas, ruang kosong untuk tanda tangan, nama di bawah. */
export function Ttd({ label, nama }: { label: string; nama?: string | null }) {
  return (
    <div className="text-center text-sm">
      <div>{label}</div>
      <div className="h-16" />
      <div className="font-semibold">{nama || "………………………"}</div>
    </div>
  );
}
