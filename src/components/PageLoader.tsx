"use client";

import { Package } from "lucide-react";

interface PageLoaderProps {
  label?: string;
  sublabel?: string;
  fullScreen?: boolean;
}

export default function PageLoader({
  label = "Memuat halaman...",
  sublabel = "Menyiapkan data terbaru untukmu",
  fullScreen = true,
}: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`relative flex flex-col items-center justify-center bg-[var(--bg)] px-6 ${
        fullScreen ? "min-h-[100dvh] w-full" : "min-h-[60vh] w-full rounded-3xl"
      }`}
    >
      {/* 1. Garis Progress Bergulir di Ujung Atas Layar */}
      {fullScreen && (
        <div className="fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-[var(--secondary)]">
          <div className="animate-loader-glide h-full w-1/2 rounded-full bg-[var(--primary)]" />
        </div>
      )}

      {/* 2. Kartu Indikator Tengah dengan Animasi Smooth Fade-Up */}
      <div className="animate-loader-fade-up flex flex-col items-center text-center">
        {/* Wadah Ikon Mengambang */}
        <div className="animate-loader-float mb-4 flex h-13 w-13 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--primary)] shadow-sm">
          <Package className="h-6 w-6" />
        </div>

        {/* Jalur Kapsul Bergulir (Rolling Track) */}
        <div className="mb-3.5 h-1.5 w-32 overflow-hidden rounded-full bg-[var(--secondary)] p-0.5">
          <div className="animate-loader-roll h-full w-1/2 rounded-full bg-[var(--primary)]" />
        </div>

        {/* Label Utama & Keterangan */}
        <p className="text-sm font-bold tracking-tight text-[var(--text)]">
          {label}
        </p>
        {sublabel && (
          <p className="mt-1 text-xs text-[var(--text-2)]">{sublabel}</p>
        )}
      </div>
    </div>
  );
}