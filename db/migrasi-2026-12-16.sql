-- Daftar amil se-daerah: amil daerah, amil desa, amil kelompok
CREATE TABLE IF NOT EXISTS amil (
  id          serial PRIMARY KEY,
  tingkat     text NOT NULL CHECK (tingkat IN ('daerah','desa','kelompok')),
  desa_id     int REFERENCES desa(id),
  kelompok_id int REFERENCES kelompok(id),
  nama        text NOT NULL,
  keterangan  text,
  aktif       boolean NOT NULL DEFAULT true,
  CHECK ((tingkat = 'daerah' AND desa_id IS NULL AND kelompok_id IS NULL)
      OR (tingkat = 'desa' AND desa_id IS NOT NULL AND kelompok_id IS NULL)
      OR (tingkat = 'kelompok' AND kelompok_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS amil_tingkat_idx ON amil (tingkat, desa_id, kelompok_id);

-- Titipan uang / So' boleh kosong: kelompok yang tidak menentukan nominal, nominal tiap muzaki diketik bebas
ALTER TABLE laporan_kelompok ALTER COLUMN uang_per_so DROP NOT NULL;
