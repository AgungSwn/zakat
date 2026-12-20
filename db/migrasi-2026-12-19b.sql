-- (dijalankan terpisah setelah nilai enum 'operator' ada)
ALTER TABLE pengguna DROP CONSTRAINT IF EXISTS pengguna_desa_wajib;
ALTER TABLE pengguna ADD CONSTRAINT pengguna_desa_wajib CHECK (peran IN ('admin_daerah', 'operator') OR desa_id IS NOT NULL);

-- Catatan akses aplikasi: siapa membuka, kapan, dari mana (perkiraan lokasi dari header Vercel), perangkat apa
CREATE TABLE IF NOT EXISTS akses_log (
  id          bigserial PRIMARY KEY,
  waktu       timestamptz NOT NULL DEFAULT now(),
  jenis       text NOT NULL,            -- buka_login | login | gagal_login | aktif | logout
  pengguna_id int REFERENCES pengguna(id) ON DELETE SET NULL,
  username    text,
  ip          text,
  kota        text,
  wilayah     text,
  negara      text,
  perangkat   text
);
CREATE INDEX IF NOT EXISTS akses_log_waktu_idx ON akses_log (waktu DESC);
CREATE INDEX IF NOT EXISTS akses_log_pengguna_idx ON akses_log (pengguna_id, waktu DESC);
