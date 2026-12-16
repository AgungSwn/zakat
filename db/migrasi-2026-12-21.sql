-- Bagian amil per orang untuk tingkat kelompok dan daerah (tingkat desa memakai tabel amil_desa).
-- Hak tiap orang dihitung dari porsi; yang benar-benar diserahkan dicatat di diserahkan_so / diserahkan_rp.
CREATE TABLE IF NOT EXISTS amil_bagian (
  id            serial PRIMARY KEY,
  periode_id    int NOT NULL REFERENCES periode(id),
  tingkat       text NOT NULL CHECK (tingkat IN ('kelompok','daerah')),
  kelompok_id   int REFERENCES kelompok(id),
  nama          text NOT NULL,
  porsi         numeric(4,2) NOT NULL DEFAULT 1 CHECK (porsi > 0),
  diserahkan_so numeric(6,2),          -- fitrah (So') yang diserahkan, khusus amil kelompok
  diserahkan_rp bigint,                -- uang yang diserahkan
  lunas         boolean NOT NULL DEFAULT false,
  CHECK ((tingkat = 'kelompok' AND kelompok_id IS NOT NULL) OR (tingkat = 'daerah' AND kelompok_id IS NULL))
);
CREATE INDEX IF NOT EXISTS amil_bagian_idx ON amil_bagian (periode_id, tingkat, kelompok_id);
