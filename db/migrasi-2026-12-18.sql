-- Serah terima setoran desa ke daerah: nama yang menyerahkan (desa) dan yang menerima (daerah)
ALTER TABLE setoran_desa ADD COLUMN IF NOT EXISTS nama_penyerah text;
ALTER TABLE setoran_desa ADD COLUMN IF NOT EXISTS nama_penerima text;
