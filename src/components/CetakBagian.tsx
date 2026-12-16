"use client";

import { useState } from "react";

/** Nama berkas dari judul halaman (h1), supaya tiap halaman punya nama PDF sendiri. */
function namaBerkas() {
  const judul = document.querySelector("main h1")?.textContent || document.title || "laporan";
  return judul.replace(/[\\/:*?"<>|·]+/g, "-").replace(/\s+/g, " ").replace(/^[\s-]+|[\s-]+$/g, "").trim();
}

/**
 * Cetak satu bagian halaman (elemen dengan id `target`), atau seluruh halaman bila `target` kosong, sebagai PDF lewat dialog cetak browser.
 * "Kertas" = A4 tegak lewat dialog cetak. "HP" = berkas PDF selebar 80 mm yang langsung diunduh
 * (dibuat di browser, jadi tidak tergantung printer yang dipilih), enak dibaca di layar ponsel tanpa zoom.
 * Semua <details> di bagian itu dibuka dulu supaya rinciannya ikut tercetak.
 */
export function CetakBagian({ target }: { target?: string }) {
  const [proses, setProses] = useState(false);
  const unduhHp = async () => {
    setProses(true);
    try {
      const [{ default: html2canvas }, { jsPDF }, { buatPdfHp }] = await Promise.all([import("html2canvas-pro"), import("jspdf"), import("@/lib/pdfHp")]);
      const nama = namaBerkas() + " (HP)";
      await buatPdfHp(html2canvas as never, jsPDF as never, target, nama);
    } catch (e) {
      console.error(e);
      window.alert("PDF versi HP gagal dibuat. Coba lagi.");
    } finally {
      setProses(false);
    }
  };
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
    // judul dokumen = nama berkas usulan di dialog "Simpan sebagai PDF"
    const judulAsli = document.title;
    document.title = namaBerkas();
    const selesai = () => {
      document.title = judulAsli;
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
      <button type="button" onClick={() => cetak("a4")} className="btn-garis !py-1.5">Cetak PDF A4</button>
      <button type="button" onClick={unduhHp} disabled={proses} className="btn-garis !py-1.5">{proses ? "Menyiapkan PDF…" : "Unduh PDF HP"}</button>
    </div>
  );
}
