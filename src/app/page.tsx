"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { APP_CONFIG } from "@/config/app.config";

function SplashContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isFromLoginReload = searchParams.get("from") === "login-reload";

  useEffect(() => {
    // Jika datang dari refresh di halaman login, tampilkan tampilan awal Student Lend
    // dan tidak memaksa auto-redirect ulang agar tidak terjadi loop
    if (isFromLoginReload) return;

    const timer = setTimeout(() => {
      router.replace("/login");
    }, 1800);

    return () => clearTimeout(timer);
  }, [router, isFromLoginReload]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-[var(--primary)] px-6 py-12 text-white">
      <div suppressHydrationWarning />

      {/* Konten Tengah Splash Screen */}
      <div className="flex flex-col items-center text-center" suppressHydrationWarning>
        <div className="mb-7 flex h-24 w-24 items-center justify-center rounded-[28px] bg-white shadow-lg" suppressHydrationWarning>
          <svg
            width="44"
            height="44"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#176B50"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 7H4" />
            <path d="m8 3-4 4 4 4" />
            <path d="M4 17h16" />
            <path d="m16 13 4 4-4 4" />
          </svg>
        </div>

        <h1 className="text-[28px] font-bold tracking-tight text-white">
          {APP_CONFIG.appName}
        </h1>
        <p className="mt-2 max-w-[260px] text-sm leading-relaxed text-white/85">
          Pinjam-Meminjam Barang Kampus
          <br />
          Terverifikasi NIM
        </p>
      </div>

      {/* Footer Versi & Pintasan Masuk */}
      <div className="flex flex-col items-center gap-3" suppressHydrationWarning>
        <button
          type="button"
          onClick={() => router.push("/login")}
          className="rounded-full bg-white/15 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-white/25"
        >
          Lanjut ke Masuk &rarr;
        </button>
        <span className="text-xs font-medium tracking-wider text-white/70">
          {APP_CONFIG.version}
        </span>
      </div>
    </main>
  );
}

export default function SplashPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--primary)]" />}>
      <SplashContent />
    </Suspense>
  );
}