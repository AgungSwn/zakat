-- Skema database Aplikasi Amil Zakat Daerah Malang Kota (Neon Postgres)

CREATE TYPE peran AS ENUM ('admin_desa','kelompok','imam','admin_daerah');
CREATE TYPE bentuk_zakat AS ENUM ('beras','uang');
CREATE TYPE kategori_muzaki AS ENUM ('jamaah','simpatisan');
CREATE TYPE status_laporan AS ENUM ('draft','diajukan','disetujui','diterima');
CREATE TYPE jenis_maal AS ENUM ('maal','tijaroh','zuru','ternak');

-- Desa di bawah daerah (urutan = urutan tampil)
CREATE TABLE desa (
  id           serial PRIMARY KEY,
  kode         text UNIQUE NOT NULL,
  nama         text NOT NULL,
  urutan       int  NOT NULL DEFAULT 0,
  nama_ki_desa text,
  aktif        boolean NOT NULL DEFAULT true
);

CREATE TABLE kelompok (
  id        serial PRIMARY KEY,
  desa_id   int NOT NULL REFERENCES desa(id),
  kode      text UNIQUE NOT NULL,
  nama      text NOT NULL,
  urutan    int  NOT NULL DEFAULT 0,
  aktif     boolean NOT NULL DEFAULT true
);

-- Satu baris per tahun. Semua angka aturan disimpan di sini (konfigurasi terpusat).
CREATE TABLE periode (
  id                  serial PRIMARY KEY,
  tahun               int UNIQUE NOT NULL,
  dikunci             boolean NOT NULL DEFAULT false,
  harga_emas_per_gram bigint NOT NULL DEFAULT 0,
  nisab_gram          numeric(6,2) NOT NULL DEFAULT 85,
  kadar_maal          numeric(6,4) NOT NULL DEFAULT 0.025,
  -- pembagian zakat yang masuk lewat kelompok (fitrah & maal)
  pct_sb_daerah       numeric(5,4) NOT NULL DEFAULT 0.40,
  pct_mustahiq        numeric(5,4) NOT NULL DEFAULT 0.45,
  pct_amil_kelompok   numeric(5,4) NOT NULL DEFAULT 0.12,
  pct_amil_desa       numeric(5,4) NOT NULL DEFAULT 0.02,
  pct_amil_daerah     numeric(5,4) NOT NULL DEFAULT 0.01,
  -- pembagian zakat maal yang masuk langsung ke desa (tanpa amil kelompok)
  desa_pct_sb_daerah    numeric(5,4) NOT NULL DEFAULT 0.40,
  desa_pct_mustahiq     numeric(5,4) NOT NULL DEFAULT 0.45,
  desa_pct_amil_desa    numeric(5,4) NOT NULL DEFAULT 0.10,
  desa_pct_amil_daerah  numeric(5,4) NOT NULL DEFAULT 0.05,
  maal_distribusi_rp    bigint,                 -- total maal yang dibagikan daerah ke mustahiq (NULL = semua hak)
  nama_ki_desa        text,  -- lama; sekarang di tabel desa
  CHECK (pct_sb_daerah+pct_mustahiq+pct_amil_kelompok+pct_amil_desa+pct_amil_daerah = 1),
  CHECK (desa_pct_sb_daerah+desa_pct_mustahiq+desa_pct_amil_desa+desa_pct_amil_daerah = 1)
);

-- Pengaturan & status laporan tiap kelompok per tahun
CREATE TABLE laporan_kelompok (
  id                 serial PRIMARY KEY,
  periode_id         int NOT NULL REFERENCES periode(id),
  kelompok_id        int NOT NULL REFERENCES kelompok(id),
  uang_per_so        int NOT NULL DEFAULT 45000,   -- titipan uang per So' dari muzaki
  harga_jual_per_so  int NOT NULL DEFAULT 30000,   -- harga jual beras per So' yang disepakati kelompok
  -- pembulatan manual (kolom KONVERSI / arsiran kuning); NULL = otomatis
  kv_sb_daerah int, kv_mustahiq int, kv_amil_kelompok int, kv_amil_desa int, kv_amil_daerah int,
  -- nilai Rp manual (arsiran kuning di Lap Kelompok); NULL = So' x harga_jual_per_so
  rp_sb_daerah bigint, rp_amil_desa bigint, rp_amil_daerah bigint,
  nama_ki_kelompok   text,
  status             status_laporan NOT NULL DEFAULT 'draft',
  diajukan_pada      timestamptz,
  disetujui_oleh     int, disetujui_pada timestamptz,
  diterima_oleh      int, diterima_pada  timestamptz,
  catatan            text,
  UNIQUE (periode_id, kelompok_id)
);

CREATE TABLE muzaki (
  id              serial PRIMARY KEY,
  periode_id      int NOT NULL REFERENCES periode(id),
  kelompok_id     int NOT NULL REFERENCES kelompok(id),
  no_urut         int NOT NULL,
  nama            text NOT NULL,
  umur            int CHECK (umur IS NULL OR umur BETWEEN 0 AND 130),
  kategori        kategori_muzaki NOT NULL DEFAULT 'jamaah',
  status_keluarga text NOT NULL DEFAULT 'LAINNYA' CHECK (status_keluarga IN
    ('KK','ISTRI','SUAMI','ANAK','IBU','AYAH','MANTU','CUCU','ADIK','BUJANG','JANDA','DUDA','JAMAAH','MUDAMUDI','LAINNYA')),
  bentuk          bentuk_zakat NOT NULL DEFAULT 'beras',
  jumlah_so       numeric(5,2) NOT NULL DEFAULT 1 CHECK (jumlah_so > 0),
  nominal_uang    int CHECK (nominal_uang IS NULL OR nominal_uang >= 0),
  dibuat_oleh     int,
  diubah_pada     timestamptz NOT NULL DEFAULT now(),
  CHECK (bentuk = 'beras' OR nominal_uang IS NOT NULL)
);
CREATE INDEX ON muzaki (periode_id, kelompok_id, no_urut);

-- Zakat maal / tijaroh / zuru' / ternak. kelompok_id NULL = diterima langsung oleh desa.
CREATE TABLE zakat_maal (
  id           serial PRIMARY KEY,
  periode_id   int NOT NULL REFERENCES periode(id),
  kelompok_id  int REFERENCES kelompok(id),
  desa_id      int NOT NULL REFERENCES desa(id),
  nama_muzaki  text NOT NULL,
  jenis        jenis_maal NOT NULL DEFAULT 'maal',
  jumlah       bigint NOT NULL CHECK (jumlah > 0),
  diubah_pada  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE mustahiq (
  id           serial PRIMARY KEY,
  periode_id   int NOT NULL REFERENCES periode(id),
  kelompok_id  int NOT NULL REFERENCES kelompok(id),
  nama         text NOT NULL,
  kategori     int NOT NULL CHECK (kategori IN (1,2,3)),  -- 1 ringan, 2 sedang, 3 berat
  bagian_fitrah_so numeric(5,2) NOT NULL DEFAULT 0,
  bagian_maal_rp   bigint NOT NULL DEFAULT 0
);

CREATE TABLE amil_desa (
  id           serial PRIMARY KEY,
  periode_id   int NOT NULL REFERENCES periode(id),
  desa_id      int NOT NULL REFERENCES desa(id),
  nama         text NOT NULL,
  dibayar      bigint,          -- jumlah dibulatkan yang benar-benar diserahkan
  lunas        boolean NOT NULL DEFAULT false
);

-- Bagian amil per orang tingkat kelompok & daerah (lihat db/migrasi-2026-12-21.sql)
CREATE TABLE amil_bagian (
  id            serial PRIMARY KEY,
  periode_id    int NOT NULL REFERENCES periode(id),
  tingkat       text NOT NULL CHECK (tingkat IN ('kelompok','daerah')),
  kelompok_id   int REFERENCES kelompok(id),
  nama          text NOT NULL,
  porsi         numeric(4,2) NOT NULL DEFAULT 1 CHECK (porsi > 0),
  diserahkan_so numeric(6,2),
  diserahkan_rp bigint,
  lunas         boolean NOT NULL DEFAULT false,
  CHECK ((tingkat = 'kelompok' AND kelompok_id IS NOT NULL) OR (tingkat = 'daerah' AND kelompok_id IS NULL))
);

CREATE TABLE pengguna (
  id            serial PRIMARY KEY,
  username      text UNIQUE NOT NULL,
  nama          text NOT NULL,
  password_hash text NOT NULL,
  peran         peran NOT NULL,
  kelompok_id   int REFERENCES kelompok(id),   -- wajib untuk peran kelompok; imam: isi = KI kelompok, kosong = KI desa
  desa_id       int REFERENCES desa(id),       -- kosong hanya untuk admin_daerah
  aktif         boolean NOT NULL DEFAULT true,
  CHECK (peran <> 'kelompok' OR kelompok_id IS NOT NULL),
  CONSTRAINT pengguna_desa_wajib CHECK (peran = 'admin_daerah' OR desa_id IS NOT NULL)
);

CREATE TABLE log_aktivitas (
  id         bigserial PRIMARY KEY,
  pengguna_id int,
  aksi       text NOT NULL,
  detail     jsonb,
  waktu      timestamptz NOT NULL DEFAULT now()
);
