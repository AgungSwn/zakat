-- Chat antar amil sejalur. Ruang: 'desa-<id>' (amil kelompok di desa itu + admin desa + admin daerah)
-- dan 'daerah' (semua admin desa + admin daerah). Tidak terikat tahun/periode.
CREATE TABLE IF NOT EXISTS pesan (
  id          bigserial PRIMARY KEY,
  ruang       text NOT NULL,
  pengirim_id int NOT NULL REFERENCES pengguna(id),
  isi         text NOT NULL CHECK (length(isi) BETWEEN 1 AND 2000),
  dibuat      timestamptz NOT NULL DEFAULT now(),
  dihapus     boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS pesan_ruang_idx ON pesan (ruang, id);
-- Pesan terakhir yang sudah dibaca tiap akun per ruang (untuk tanda belum dibaca).
CREATE TABLE IF NOT EXISTS pesan_dibaca (
  pengguna_id int NOT NULL REFERENCES pengguna(id),
  ruang       text NOT NULL,
  terakhir    bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (pengguna_id, ruang)
);
