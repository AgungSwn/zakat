"use client";

/**
 * Cetak satu bagian halaman (elemen dengan id `target`), atau seluruh halaman bila `target` kosong, sebagai PDF lewat dialog cetak browser.
 * "Kertas" = A4 tegak; "HP" = halaman sempit 80 mm agar enak dibaca di layar ponsel.
 * Semua <details> di bagian itu dibuka dulu supaya rinciannya ikut tercetak.
 */
export function CetakBagian({ target }: { target?: string }) {
  const cetak = (mode: "a4" | "hp") => {
    const el = target ? document.getElementById(target) : document.querySelector("main");
    if (!el) return;
    const tertutup = Array.from(el.querySelectorAll("details")).filter((d) => !d.open);
    tertutup.forEach((d) => (d.open = true));
    const gaya = document.createElement("style");
    gaya.textContent = mode === "hp"
      ? "@page { size: 80mm 297mm; margin: 4mm; } html { font-size: 10px; }"
      : "@page { size: A4 portrait; margin: 14mm; }";
    document.head.appendChild(gaya);
    document.documentElement.dataset.cetakBagian = target ?? "halaman";
    document.documentElement.dataset.cetakMode = mode;
    const selesai = () => {
      tertutup.forEach((d) => (d.open = false));
      gaya.remove();
      delete document.documentElement.dataset.cetakBagian;
      delete document.documentElement.dataset.cetakMode;
      window.removeEventListener("afterprint", selesai);
    };
    window.addEventListener("afterprint", selesai);
    window.print();
  };
  return (
    <div className="flex gap-2 print:hidden">
      <button type="button" onClick={() => cetak("a4")} className="btn-garis !py-1.5">Cetak PDF (kertas)</button>
      <button type="button" onClick={() => cetak("hp")} className="btn-garis !py-1.5">Cetak PDF (HP)</button>
    </div>
  );
}
