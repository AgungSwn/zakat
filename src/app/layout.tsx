import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";

const poppins = Poppins({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700", "800"], variable: "--font-poppins", display: "block", preload: true, adjustFontFallback: false });

export const metadata: Metadata = {
  title: "Amil Zakat · Daerah Malang Kota",
  description: "Pencatatan zakat fitrah dan maal Daerah Malang Kota",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#4fc6b7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${poppins.variable} ${poppins.className}`}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
