# Aplikasi Zakat Desa Candi Badut

Pengganti workbook Excel zakat (Daftar Muzaki, Lap Kelompok, Lap Desa, Amil Zakat Desa).
Next.js 16 + Neon Postgres, siap dipasang di Vercel. Tema hijau tosca muda, tampilan PC dan HP.

## Peran
| Peran | Bisa |
|---|---|
| Admin desa | Semua kelompok, aturan & persentase, harga, pengguna, zakat maal langsung ke desa, menerima laporan, amil desa, kunci periode |
| Kelompok | Input/ubah daftar muzaki, zakat maal, mustahiq **kelompoknya sendiri** selama status Draft; mengajukan laporan |
| Imam (KI kelompok) | Melihat data kelompoknya, menyetujui atau mengembalikan laporan |
| Imam tanpa kelompok (KI desa) | Melihat semua kelompok dan Laporan Desa (hanya-baca) |

Alur laporan: Draft → Diajukan (menunggu imam) → Disetujui imam → Diterima desa.

## Pasang di Vercel
1. Unggah folder ini ke repo GitHub, lalu di Vercel pilih **Add New → Project** dan impor repo itu.
2. Isi Environment Variables:
   - `DATABASE_URL` — connection string Neon (pooled) dari Neon Console → Connect.
   - `SESSION_SECRET` — string acak minimal 32 karakter.
3. Deploy. Fungsi server berjalan di Singapura (`sin1`, diatur di `vercel.json`), satu wilayah dengan database Neon (`aws-ap-southeast-1`, Singapura).

Database Neon `zakat-candi-badut` sudah berisi tabel dan data 2026. Untuk membuat database baru dari nol:
```
npm install
DATABASE_URL=... ADMIN_PASSWORD=... npm run db:setup
```

## Jalankan di komputer
```
cp .env.example .env.local   # isi DATABASE_URL & SESSION_SECRET
npm install
npm run dev
```

## Struktur
- `db/schema.sql` — tabel. `db/seed-data.sql` — data dari Excel.
- `src/lib/hitung.ts` — semua aturan hitung (fitrah, maal, pembulatan).
- `src/app/(app)/…` — halaman: beranda, muzaki, maal, mustahiq, laporan, desa, amil, pengaturan.
