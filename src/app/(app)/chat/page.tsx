import { wajibLogin } from "@/lib/auth";
import { ruangUntuk, belumDibaca } from "@/lib/chat";
import { HalamanChat } from "@/components/HalamanChat";

export default async function Chat({ searchParams }: { searchParams: Promise<{ t?: string; r?: string }> }) {
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok");
  const ruangs = await ruangUntuk(u);
  const sp = await searchParams;
  const belum = await belumDibaca(u, ruangs);
  const judulPilih = u.peran === "admin_daerah" ? "Pilih Desa" : "Pilih tujuan chat";
  return <HalamanChat ruangs={ruangs} belum={belum} tab={sp.t} r={sp.r} saya={u.id} judulPilih={judulPilih} />;
}
