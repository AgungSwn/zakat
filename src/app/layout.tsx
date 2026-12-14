import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Zakat Desa Candi Badut",
  description: "Pencatatan zakat fitrah dan maal Desa Candi Badut",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#4fc6b7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
