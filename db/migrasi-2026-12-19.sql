-- Peran operator: hanya bisa membuka halaman Pantau Akses (tanpa data zakat)
ALTER TYPE peran ADD VALUE IF NOT EXISTS 'operator';
