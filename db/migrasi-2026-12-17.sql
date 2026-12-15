-- Bagian mustahiq zakat maal 45% disetor ke daerah lalu didistribusikan daerah ke mustahiq se-daerah.
-- mustahiq.bagian_maal_rp dipakai untuk bagian maal dari daerah; tanggal penyerahan maal dicatat terpisah dari fitrah.
ALTER TABLE mustahiq ADD COLUMN IF NOT EXISTS maal_diserahkan_pada date;
