import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";

const poppins = Poppins({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700"], variable: "--font-poppins", display: "swap" });

export const metadata: Metadata = {
  title: "Zakat Desa Candi Badut",
  description: "Pencatatan zakat fitrah dan maal Desa Candi Badut",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#4fc6b7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={poppins.variable}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
