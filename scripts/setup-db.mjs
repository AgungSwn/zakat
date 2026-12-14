// Membuat tabel, mengisi data awal dari Excel, dan membuat akun admin.
// Pakai: DATABASE_URL=... ADMIN_PASSWORD=... node scripts/setup-db.mjs
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";

const url = process.env.DATABASE_URL;
const pw = process.env.ADMIN_PASSWORD;
if (!url || !pw || pw.length < 8) {
  console.error("Isi DATABASE_URL dan ADMIN_PASSWORD (minimal 8 karakter).");
  process.exit(1);
}
const sql = neon(url);
const jalankan = async (file) => {
  const isi = fs.readFileSync(new URL(`../db/${file}`, import.meta.url), "utf8").replace(/--[^\n]*/g, "");
  for (const s of isi.split(/;\s*\n/).map((x) => x.trim()).filter(Boolean)) await sql.query(s);
  console.log("✓", file);
};
await jalankan("schema.sql");
await jalankan("seed-data.sql");
await sql`INSERT INTO pengguna (username, nama, password_hash, peran) VALUES ('admin', 'Admin Desa', ${await bcrypt.hash(pw, 10)}, 'admin_desa')`;
console.log("✓ akun admin dibuat. Buat akun kelompok & imam lewat menu Pengaturan.");
