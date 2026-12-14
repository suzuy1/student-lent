import type { Metadata } from "next";
import localFont from "next/font/local";
import TopRollingLoader from "@/components/TopRollingLoader";
import "./globals.css";

const plusJakartaSans = localFont({
  src: [
    { path: "./fonts/PlusJakartaSans-Regular.woff2", weight: "400" },
    { path: "./fonts/PlusJakartaSans-Medium.woff2", weight: "500" },
    { path: "./fonts/PlusJakartaSans-SemiBold.woff2", weight: "600" },
    { path: "./fonts/PlusJakartaSans-Bold.woff2", weight: "700" },
  ],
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