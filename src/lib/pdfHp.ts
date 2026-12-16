/**
 * PDF versi HP: halaman dirender di iframe selebar 80 mm dengan gaya cetak HP,
 * lalu disimpan sebagai berkas PDF (satu halaman panjang selebar 80 mm).
 * Tidak bergantung pada printer/driver (mis. "Microsoft Print to PDF" yang memaksa A4).
 */

type Html2Canvas = (el: HTMLElement, opsi?: Record<string, unknown>) => Promise<HTMLCanvasElement>;
type JsPDFKelas = new (opsi: { unit: string; format: number[]; orientation?: string }) => {
  addImage: (data: string, jenis: string, x: number, y: number, w: number, h: number) => void;
  addPage: (format: number[], orientation?: string) => void;
  save: (nama: string) => void;
};

const LEBAR_PX = 302; // 80 mm pada 96 dpi
const LEBAR_MM = 80;
const TEPI_MM = 4;
const MAKS_TINGGI_MM = 4000; // batas aman tinggi satu halaman PDF

/** Salin semua aturan di dalam @media print menjadi aturan biasa, supaya tampilan cetak berlaku di layar iframe. */
function aturanCetak(doc: Document): string {
  const hasil: string[] = [];
  const telusuri = (rules: CSSRuleList) => {
    for (const r of Array.from(rules)) {
      const media = (r as CSSMediaRule).media;
      const anak = (r as CSSGroupingRule).cssRules;
      if (media && anak) {
        if (/\bprint\b/.test(media.mediaText)) for (const x of Array.from(anak)) hasil.push(x.cssText);
      } else if (anak) telusuri(anak);
    }
  };
  for (const sh of Array.from(doc.styleSheets)) {
    try { telusuri(sh.cssRules); } catch { /* lembar gaya lintas domain */ }
  }
  return hasil.join("\n");
}

export async function buatPdfHp(html2canvas: Html2Canvas, JsPDF: JsPDFKelas, target: string | undefined, nama: string) {
  const iframe = document.createElement("iframe");
  iframe.style.cssText = `position:fixed;left:-10000px;top:0;width:${LEBAR_PX}px;height:1200px;border:0;`;
  iframe.src = location.href;
  document.body.appendChild(iframe);
  try {
    await new Promise<void>((ok) => { iframe.onload = () => ok(); });
    const doc = iframe.contentDocument!;
    await doc.fonts?.ready;
    const gaya = doc.createElement("style");
    gaya.textContent = aturanCetak(doc) + "\nhtml { font-size: 10px; } html, body { background: #fff !important; }";
    doc.head.appendChild(gaya);
    doc.documentElement.dataset.cetakBagian = target ?? "halaman";
    doc.documentElement.dataset.cetakMode = "hp";
    const el = (target ? doc.getElementById(target) : doc.querySelector("main")) as HTMLElement | null;
    if (!el) throw new Error("Bagian yang dicetak tidak ditemukan");
    el.querySelectorAll("details").forEach((d) => { d.open = true; });
    el.querySelectorAll("input, textarea").forEach((i) => i.removeAttribute("placeholder"));
    await new Promise((ok) => setTimeout(ok, 300));

    // Browser membatasi tinggi kanvas (~32.000 px): daftar panjang dirender dengan skala lebih kecil.
    const skala = Math.max(1, Math.min(3, 30000 / Math.max(1, el.scrollHeight)));
    const canvas = await html2canvas(el, { scale: skala, backgroundColor: "#ffffff", windowWidth: LEBAR_PX, logging: false });
    const isiMm = LEBAR_MM - 2 * TEPI_MM;
    const mmPerPx = isiMm / canvas.width;
    // Satu halaman panjang; kalau terlalu panjang, dipotong jadi beberapa halaman panjang.
    const potongPx = Math.floor(MAKS_TINGGI_MM / mmPerPx);
    let pdf: InstanceType<JsPDFKelas> | null = null;
    for (let y = 0; y < canvas.height; y += potongPx) {
      const tinggiPx = Math.min(potongPx, canvas.height - y);
      const bagian = document.createElement("canvas");
      bagian.width = canvas.width;
      bagian.height = tinggiPx;
      bagian.getContext("2d")!.drawImage(canvas, 0, y, canvas.width, tinggiPx, 0, 0, canvas.width, tinggiPx);
      const tinggiMm = tinggiPx * mmPerPx;
      const format = [LEBAR_MM, tinggiMm + 2 * TEPI_MM];
      if (!pdf) pdf = new JsPDF({ unit: "mm", format, orientation: "portrait" });
      else pdf.addPage(format, "portrait");
      pdf.addImage(bagian.toDataURL("image/jpeg", 0.92), "JPEG", TEPI_MM, TEPI_MM, isiMm, tinggiMm);
    }
    pdf!.save(`${nama}.pdf`);
  } finally {
    iframe.remove();
  }
}
