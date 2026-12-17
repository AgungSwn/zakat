// Aturan perhitungan, mengikuti workbook Excel zakat Desa Candi Badut.

export type Persen = {
  sb: number;        // Sabilillah daerah
  mustahiq: number;  // Mustahiq kelompok
  amilKel: number;   // Amil kelompok
  amilDesa: number;  // Amil desa
  amilDaerah: number;// Amil daerah
};

export const BAGIAN = ["sb", "mustahiq", "amilKel", "amilDesa", "amilDaerah"] as const;
export type Bagian = (typeof BAGIAN)[number];
export const LABEL_BAGIAN: Record<Bagian, string> = {
  sb: "Sabilillah Daerah",
  mustahiq: "Mustahiq Kelompok",
  amilKel: "Amil Kelompok",
  amilDesa: "Amil Desa",
  amilDaerah: "Amil Daerah",
};

export function persenDariPeriode(p: Record<string, unknown>): Persen {
  return {
    sb: Number(p.pct_sb_daerah),
    mustahiq: Number(p.pct_mustahiq),
    amilKel: Number(p.pct_amil_kelompok),
    amilDesa: Number(p.pct_amil_desa),
    amilDaerah: Number(p.pct_amil_daerah),
  };
}

/** Pembulatan "largest remainder": hasil bulat yang jumlahnya tetap sama dengan total. */
export function bulatkanAdil(total: number, pcts: number[]): number[] {
  const t = Math.round(total);
  const raw = pcts.map((p) => p * t);
  const dasar = raw.map(Math.floor);
  let sisa = t - dasar.reduce((a, b) => a + b, 0);
  const urut = raw.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => b.f - a.f);
  for (const { i } of urut) {
    if (sisa <= 0) break;
    dasar[i]++;
    sisa--;
  }
  return dasar;
}

export type MuzakiRingkas = {
  kategori: "jamaah" | "simpatisan";
  bentuk: "beras" | "uang";
  jumlah_so: number | string;
  nominal_uang: number | null;
};

export type PengaturanKelompok = {
  harga_jual_per_so: number;
  kv_sb_daerah: number | null;
  kv_mustahiq: number | null;
  kv_amil_kelompok: number | null;
  kv_amil_desa: number | null;
  kv_amil_daerah: number | null;
  rp_sb_daerah: number | string | null;
  rp_amil_desa: number | string | null;
  rp_amil_daerah: number | string | null;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function hitungFitrah(muzaki: MuzakiRingkas[], pct: Persen, lk: PengaturanKelompok) {
  let beras = 0, uangSo = 0, uangRp = 0, jamaah = 0, simpatisan = 0;
  for (const m of muzaki) {
    const so = Number(m.jumlah_so);
    if (m.bentuk === "beras") beras += so;
    else { uangSo += so; uangRp += m.nominal_uang ?? 0; }
    if (m.kategori === "jamaah") jamaah++; else simpatisan++;
  }
  const total = beras + uangSo;
  const ps = BAGIAN.map((b) => pct[b]);
  const tahap1 = Object.fromEntries(BAGIAN.map((b) => [b, r2(pct[b] * beras)])) as Record<Bagian, number>;
  const tahap2 = Object.fromEntries(BAGIAN.map((b) => [b, r2(pct[b] * uangSo)])) as Record<Bagian, number>;
  const rekap = Object.fromEntries(BAGIAN.map((b) => [b, r2(tahap1[b] + tahap2[b])])) as Record<Bagian, number>;
  const otomatis = bulatkanAdil(total, ps);
  const manual = [lk.kv_sb_daerah, lk.kv_mustahiq, lk.kv_amil_kelompok, lk.kv_amil_desa, lk.kv_amil_daerah];
  const konversi = Object.fromEntries(
    BAGIAN.map((b, i) => [b, manual[i] ?? otomatis[i]]),
  ) as Record<Bagian, number>;
  const adaManual = manual.some((v) => v != null);
  const koreksi = BAGIAN.reduce((a, b) => a + konversi[b], 0);
  const harga = Number(lk.harga_jual_per_so) || 0;
  const putaran = putaranIkror(muzaki, pct.sb, konversi.sb, harga);
  const rp = {
    sb: lk.rp_sb_daerah != null ? Number(lk.rp_sb_daerah) : putaran.rp,
    amilDesa: lk.rp_amil_desa != null ? Number(lk.rp_amil_desa) : konversi.amilDesa * harga,
    amilDaerah: lk.rp_amil_daerah != null ? Number(lk.rp_amil_daerah) : konversi.amilDaerah * harga,
  };
  const rpManual = lk.rp_sb_daerah != null || lk.rp_amil_desa != null || lk.rp_amil_daerah != null;
  return {
    jumlahMuzaki: muzaki.length, beras, uangSo, uangRp, total, jamaah, simpatisan,
    tahap1, tahap2, rekap, otomatis: Object.fromEntries(BAGIAN.map((b, i) => [b, otomatis[i]])) as Record<Bagian, number>,
    konversi, adaManual, koreksi, cocok: koreksi === total, rp, rpManual, putaran,
  };
}

export type Putaran = { ke: number; ikror: number; sb: number; dibeli: number; rp: number; muzaki: number };

/**
 * Ikror berulang untuk Sabilillah (SB) daerah. Pembagian fitrah tetap berupa beras; uang SB hanya
 * berasal dari beras SB yang dijual:
 *  1. Beras dari muzaki beras diikrorkan, bagian SB (pct) disisihkan.
 *  2. Beras SB dibeli muzaki uang (1 So' per orang, seharga nominal yang ia setor), lalu beras itu
 *     diikrorkan lagi atas nama muzaki tersebut dan SB-nya disisihkan lagi.
 *  3. Diulang sampai semua muzaki uang terikrorkan. Sisa beras SB yang belum terbeli dijual dengan
 *     harga jual beras akhir.
 * Uang SB = semua nominal muzaki uang yang membeli + sisa SB × harga jual akhir. Jumlah So' SB tetap
 * mengikuti pembulatan (`sbSo`), sehingga sisa dijual = sbSo − So' yang dibeli muzaki uang.
 */
export function putaranIkror(muzaki: MuzakiRingkas[], pctSb: number, sbSo: number, hargaAkhir: number) {
  const beras = muzaki.filter((m) => m.bentuk === "beras").reduce((a, m) => a + Number(m.jumlah_so), 0);
  // antrean muzaki uang (urut seperti daftar), tiap orang membeli So' sebanyak zakatnya
  const antre = muzaki.filter((m) => m.bentuk === "uang").map((m) => ({ so: Number(m.jumlah_so), rp: m.nominal_uang ?? 0 }));
  const uangSo = antre.reduce((a, m) => a + m.so, 0);
  const uangRp = antre.reduce((a, m) => a + m.rp, 0);
  const daftar: Putaran[] = [];
  let ikror = beras, kolam = 0, i = 0, sisaOrang = antre.length ? antre[0].so : 0;
  const e = 1e-9;
  while (ikror >= 0.005 && daftar.length < 50) {
    const sb = ikror * pctSb;
    kolam += sb;
    let dibeli = 0, rp = 0, orang = 0;
    // beli beras SB yang tersedia, orang per orang (bisa sebagian bila beras SB kurang dari 1 So')
    while (i < antre.length && kolam - dibeli > e) {
      const ambil = Math.min(sisaOrang, kolam - dibeli);
      dibeli += ambil;
      rp += antre[i].so > 0 ? (antre[i].rp * ambil) / antre[i].so : 0;
      sisaOrang -= ambil;
      if (sisaOrang <= e) { orang++; i++; sisaOrang = i < antre.length ? antre[i].so : 0; }
    }
    kolam -= dibeli;
    daftar.push({ ke: daftar.length + 1, ikror: r2(ikror), sb: r2(sb), dibeli: r2(dibeli), rp: Math.round(rp), muzaki: orang });
    ikror = dibeli;
  }
  const dibeliSo = daftar.reduce((a, p) => a + p.dibeli, 0);
  const dibeliRp = daftar.reduce((a, p) => a + p.rp, 0);
  // muzaki uang yang tidak kebagian beras SB untuk dibeli (So' uang lebih besar dari SB)
  const kurangSo = r2(Math.max(0, uangSo - Math.min(uangSo, sbSo)));
  const sisaJual = r2(Math.max(0, sbSo - uangSo));
  // bila So' uang > SB, hanya So' SB yang bisa dibeli: uang SB dihitung rata-rata nominal × So' SB
  const rpDibeli = kurangSo > 0 ? (uangSo > 0 ? (uangRp * sbSo) / uangSo : 0) : uangRp;
  return {
    daftar, beras, uangSo, uangRp, dibeliSo: r2(dibeliSo), dibeliRp, sisaJual, hargaAkhir, kurangSo,
    rpSisa: Math.round(sisaJual * hargaAkhir),
    rp: Math.round(rpDibeli + sisaJual * hargaAkhir),
  };
}

export type MaalRow = { id: number; nama_muzaki: string; jenis: string; jumlah: number | string; kelompok_id: number | null };

export function bagiMaal(jumlah: number, pct: Persen) {
  return Object.fromEntries(BAGIAN.map((b) => [b, Math.round(jumlah * pct[b])])) as Record<Bagian, number>;
}

export function hitungMaal(rows: MaalRow[], pct: Persen) {
  const baris = rows.map((r) => ({ ...r, jumlah: Number(r.jumlah), bagian: bagiMaal(Number(r.jumlah), pct) }));
  const total = baris.reduce((a, r) => a + r.jumlah, 0);
  const sum = Object.fromEntries(BAGIAN.map((b) => [b, baris.reduce((a, r) => a + r.bagian[b], 0)])) as Record<Bagian, number>;
  return { baris, total, sum };
}

export function persenDesa(p: Record<string, unknown>): Persen {
  return {
    sb: Number(p.desa_pct_sb_daerah),
    mustahiq: Number(p.desa_pct_mustahiq),
    amilKel: 0,
    amilDesa: Number(p.desa_pct_amil_desa),
    amilDaerah: Number(p.desa_pct_amil_daerah),
  };
}

/** Pemisah ribuan titik ("1.950.000"), tanpa bergantung pada locale server. */
const ribuan = (bulat: number) => {
  const neg = bulat < 0;
  const s = String(Math.abs(bulat)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return neg ? "-" + s : s;
};
export const rupiah = (n: number) => ribuan(Math.round(Number(n) || 0));
/** Angka dengan desimal koma, maksimal 2 angka di belakang koma ("1.234,5"). */
export const angka = (n: number) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const bulat = Math.trunc(v);
  const des = Math.round(Math.abs(v - bulat) * 100);
  const sisa = des === 0 ? "" : "," + String(des).padStart(2, "0").replace(/0$/, "");
  return (v < 0 && bulat === 0 ? "-" : "") + ribuan(bulat) + sisa;
};
/** Nilai awal isian uang: kosong tetap kosong, selain itu pakai titik. */
export const titik = (v: unknown) => (v == null || v === "" ? "" : rupiah(Number(v)));
export const pctLabel = (n: number) => `${String(Math.round(n * 1000) / 10).replace(".", ",")}%`;

/** Huruf kecil kecuali awal kata, sapaan diseragamkan: Bapak/Bp/Bpk/Pak -> "P.", Ibu/Bu -> "B.", Mas/Mbak dihapus (masih bujang).
 *  "BP. SOETAMTO" -> "P. Soetamto", "ibu.azizah" -> "B. Azizah", "MAS'UD" -> "Mas'ud". */
export const hurufJudul = (s: string) =>
  s.trim().replace(/\s+/g, " ").toLowerCase()
    .replace(/^(mas|mbak|mba|mb)(\.\s*|\s+)/, "")
    .replace(/^(bapak|bpk|bp|pak|p)(\.\s*|\s+)/, "P. ")
    .replace(/^(ibu|bu|b)(\.\s*|\s+)/, "B. ")
    .replace(/(^|[\s.\-/(])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

/** Umur (tahun penuh) pada hari ini dari tanggal lahir "YYYY-MM-DD". */
export function hitungUmur(tgl: string, kini = new Date()) {
  const [y, m, d] = tgl.split("-").map(Number);
  let u = kini.getFullYear() - y;
  if (kini.getMonth() + 1 < m || (kini.getMonth() + 1 === m && kini.getDate() < d)) u--;
  return u;
}

/**
 * Bagi `total` secara adil menurut `bobot` (mis. tanggungan 1/2/3), dibulatkan ke kelipatan `satuan`.
 * Metode sisa terbesar: jumlah hasil selalu tepat sama dengan total; sisa yang lebih kecil dari satuan
 * diberikan ke bobot terbesar.
 */
export function bagiAdil(total: number, bobot: number[], satuan: number): number[] {
  const tb = bobot.reduce((a, b) => a + b, 0);
  if (!bobot.length || tb <= 0 || total <= 0) return bobot.map(() => 0);
  const unit = Math.floor(total / satuan + 1e-9);
  const ideal = bobot.map((b) => (unit * b) / tb);
  const dasar = ideal.map((x) => Math.floor(x + 1e-9));
  let kurang = unit - dasar.reduce((a, b) => a + b, 0);
  const urut = ideal.map((x, i) => [x - dasar[i], bobot[i], i] as const).sort((a, b) => b[0] - a[0] || b[1] - a[1] || a[2] - b[2]);
  for (const [, , i] of urut) { if (kurang <= 0) break; dasar[i]++; kurang--; }
  const hasil = dasar.map((d) => Math.round(d * satuan * 100) / 100);
  const sisa = Math.round((total - unit * satuan) * 100) / 100;
  if (sisa > 0) { const i = bobot.indexOf(Math.max(...bobot)); hasil[i] = Math.round((hasil[i] + sisa) * 100) / 100; }
  return hasil;
}

/** Tanggal & jam WIB, mis. "15 Des 2026, 09.30". */
export const waktu = (t: string | Date | null | undefined) =>
  t ? new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/** Jam WIB saja, mis. "20.00". */
export const jam = (t: string | Date | null | undefined) =>
  t ? new Date(t).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" }) : "";
