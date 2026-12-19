import { wajibLogin } from "@/lib/auth";
import { ruangUntuk, belumDibaca } from "@/lib/chat";
import { RuangChat } from "@/components/RuangChat";

export default async function Chat({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const u = await wajibLogin("admin_daerah", "admin_desa", "kelompok");
  const ruangs = await ruangUntuk(u);
  const sp = await searchParams;
  const aktif = ruangs.find((x) => x.kunci === sp.r) ?? ruangs[0];
  const belum = await belumDibaca(u, ruangs.map((x) => x.kunci));
  return (
    <>
      <h1 className="judul">Chat Amil</h1>
      {aktif ? <RuangChat ruangs={ruangs} aktif={aktif.kunci} belumAwal={belum} saya={u.id} key={aktif.kunci} />
        : <div className="kartu text-sm text-slate-500">Akun ini belum punya ruang chat.</div>}
    </>
  );
}
