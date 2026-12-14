-- Migrasi 15 Des 2026: status bayar muzaki, KK muzaki, penyerahan ke mustahiq, setoran desa ke daerah.
-- Aman dijalankan ulang.

-- Muzaki: daftar (baru terdaftar, belum dihitung) -> titip -> ikror. Hanya titip & ikror yang dihitung.
ALTER TABLE muzaki ADD COLUMN IF NOT EXISTS status_bayar text NOT NULL DEFAULT 'daftar';
ALTER TABLE muzaki DROP CONSTRAINT IF EXISTS muzaki_status_bayar_check;
ALTER TABLE muzaki ADD CONSTRAINT muzaki_status_bayar_check CHECK (status_bayar IN ('daftar','titip','ikror'));
-- Muzaki keluarga menunjuk ke KK-nya (muzaki lain di kelompok yang sama). KK sendiri: NULL.
ALTER TABLE muzaki ADD COLUMN IF NOT EXISTS kk_id int REFERENCES muzaki(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS muzaki_kk_idx ON muzaki (kk_id);
-- Tanggal lahir muzaki; umur dihitung otomatis dari sini
ALTER TABLE muzaki ADD COLUMN IF NOT EXISTS tanggal_lahir date;

-- Mustahiq: catatan penyerahan
ALTER TABLE mustahiq ADD COLUMN IF NOT EXISTS diserahkan boolean NOT NULL DEFAULT false;
ALTER TABLE mustahiq ADD COLUMN IF NOT EXISTS diserahkan_pada date;

-- Setoran desa ke daerah, satu baris per desa per tahun
CREATE TABLE IF NOT EXISTS setoran_desa (
  id            serial PRIMARY KEY,
  periode_id    int NOT NULL REFERENCES periode(id),
  desa_id       int NOT NULL REFERENCES desa(id),
  status        text NOT NULL DEFAULT 'disetor' CHECK (status IN ('disetor','diterima')),
  jumlah        bigint NOT NULL,          -- total setor saat diajukan (SB + mustahiq maal + amil daerah)
  rincian       jsonb,
  disetor_oleh  int, disetor_pada  timestamptz NOT NULL DEFAULT now(),
  diterima_oleh int, diterima_pada timestamptz,
  catatan       text,
  UNIQUE (periode_id, desa_id)
);
