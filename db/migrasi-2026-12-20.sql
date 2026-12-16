-- Distribusi maal: total yang mau dibagikan ke mustahiq oleh admin daerah (NULL = semua hak mustahiq maal 45%).
-- Selisih hak dengan yang dibagikan = sisa maal belum didistribusikan.
ALTER TABLE periode ADD COLUMN IF NOT EXISTS maal_distribusi_rp bigint;
