import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import TopRollingLoader from "@/components/TopRollingLoader";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Student Lend — Pinjam-Meminjam Barang Kampus Terverifikasi NIM",
  description: "Aplikasi pinjam-meminjam barang antar-mahasiswa terverifikasi NIM",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakartaSans.variable}>
      <body className="min-h-screen bg-[var(--bg)] font-sans text-[var(--text)] antialiased">
        <TopRollingLoader />
        {children}
      </body>
    </html>
  );
}