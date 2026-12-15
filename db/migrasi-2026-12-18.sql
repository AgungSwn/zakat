-- Serah terima setoran desa ke daerah: nama yang menyerahkan (desa) dan yang menerima (daerah)
ALTER TABLE setoran_desa ADD COLUMN IF NOT EXISTS nama_penyerah text;
ALTER TABLE setoran_desa ADD COLUMN IF NOT EXISTS nama_penerima text;

-- Serah terima kelompok ke desa: kelompok klik "Setor ke desa" (nama penyerah), desa klik "Telah diterima" (nama penerima)
ALTER TABLE laporan_kelompok ADD COLUMN IF NOT EXISTS disetor_pada timestamptz;
ALTER TABLE laporan_kelompok ADD COLUMN IF NOT EXISTS nama_penyerah text;
ALTER TABLE laporan_kelompok ADD COLUMN IF NOT EXISTS nama_penerima text;
