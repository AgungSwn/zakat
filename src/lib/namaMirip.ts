/**
 * Deteksi nama muzaki dobel / mirip dalam satu kelompok.
 * Kunci nama: huruf kecil, sapaan (P./B./Bapak/Ibu/Pak/Bu/Mas/Mbak/H./Hj.) diabaikan, tanda baca & spasi diabaikan.
 */
const SAPAAN = /^(bapak|bpk|bp|pak|p|ibu|bu|b|mas|mbak|mba|mb|haji|hajah|hj|h|kh|ust|ustadz|ustadzah)(\.\s*|\s+)/;

export function kunciNama(nama: string) {
  let s = nama.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
  // sapaan bisa bertumpuk, mis. "Bu Hj. Siti"
  for (let i = 0; i < 3; i++) s = s.replace(SAPAAN, "");
  return s.replace(/[^a-z0-9]/g, "");
}

/** Jarak edit (Levenshtein), berhenti lebih awal bila melebihi `batas`. */
function jarak(a: string, b: string, batas: number) {
  if (Math.abs(a.length - b.length) > batas) return batas + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let min = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < min) min = cur[j];
    }
    if (min > batas) return batas + 1;
    prev = cur;
  }
  return prev[b.length];
}

const LAKI = /^(bapak|bpk|bp|pak|p|mas|haji|h|kh)(\.\s*|\s+)/, PEREMPUAN = /^(ibu|bu|b|mbak|mba|mb|hajah|hj)(\.\s*|\s+)/;
/** Jenis sapaan di depan nama: "L" (P./Bapak/Mas/H.), "P" (B./Ibu/Mbak/Hj.), atau null bila tanpa sapaan. */
function jenisSapaan(nama: string) {
  const s = nama.toLowerCase().trim();
  return LAKI.test(s) ? "L" : PEREMPUAN.test(s) ? "P" : null;
}

/** "sama" = identik setelah sapaan/spasi/tanda baca diabaikan; "mirip" = beda 1 huruf (nama ≥ 6 huruf). */
export function tingkatMirip(a: string, b: string): "sama" | "mirip" | null {
  const ka = kunciNama(a), kb = kunciNama(b);
  if (!ka || !kb) return null;
  // "B. Darsono" (istri) dan "P. Darsono" (suami) adalah dua orang berbeda
  const ja = jenisSapaan(a), jb = jenisSapaan(b);
  if (ja && jb && ja !== jb) return null;
  if (ka === kb) return "sama";
  if (Math.min(ka.length, kb.length) >= 6 && jarak(ka, kb, 1) <= 1) return "mirip";
  return null;
}

/** Cari nama di `daftar` yang sama/mirip dengan `nama`. */
export function cariMirip<T extends { id: number; nama: string }>(nama: string, daftar: T[], kecualiId?: number) {
  const hasil: (T & { tingkat: "sama" | "mirip" })[] = [];
  for (const m of daftar) {
    if (m.id === kecualiId) continue;
    const t = tingkatMirip(nama, m.nama);
    if (t) hasil.push({ ...m, tingkat: t });
  }
  return hasil.sort((x, y) => (x.tingkat === y.tingkat ? 0 : x.tingkat === "sama" ? -1 : 1));
}

/** Kelompokkan nama yang sama/mirip (untuk tombol "Cek nama dobel"). Grup berisi ≥ 2 orang. */
export function grupDobel<T extends { id: number; nama: string }>(daftar: T[]) {
  const induk = new Map<number, number>(daftar.map((m) => [m.id, m.id]));
  const akar = (x: number): number => (induk.get(x) === x ? x : akar(induk.get(x)!));
  const persis = new Set<number>();
  for (let i = 0; i < daftar.length; i++)
    for (let j = i + 1; j < daftar.length; j++) {
      const t = tingkatMirip(daftar[i].nama, daftar[j].nama);
      if (!t) continue;
      induk.set(akar(daftar[j].id), akar(daftar[i].id));
      if (t === "sama") { persis.add(daftar[i].id); persis.add(daftar[j].id); }
    }
  const grup = new Map<number, T[]>();
  for (const m of daftar) { const r = akar(m.id); grup.set(r, [...(grup.get(r) ?? []), m]); }
  return [...grup.values()].filter((g) => g.length > 1)
    .map((g) => ({ anggota: g, sama: g.some((m) => persis.has(m.id)) }))
    .sort((a, b) => (a.sama === b.sama ? 0 : a.sama ? -1 : 1));
}
