"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, AlertTriangle, Eye, EyeOff } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";

function LogoMark() {
  return (
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-sm">
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#176B50"
        strokeWidth="2.3"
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
  );
}

/**
 * Formulir login yang dipakai bersama oleh:
 * - rute /login (enableReloadRedirect=true, perilaku asli)
 * - lapisan bawah splash di / (enableReloadRedirect=false) agar halaman
 *   login sudah ter-render sebelum animasi splash bergulir ke atas,
 *   sehingga tidak ada jeda layar kosong saat transisi.
 */
export function LoginForm({
  enableReloadRedirect = true,
}: {
  enableReloadRedirect?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status");

  useEffect(() => {
    // Saat dipakai sebagai lapisan bawah splash, deteksi reload tidak boleh
    // aktif: reload di "/" akan memicu redirect balik ke splash tanpa henti.
    if (!enableReloadRedirect) return;

    const navEntries = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    const isReload =
      navEntries.length > 0
        ? navEntries[0].type === "reload"
        : performance.navigation?.type === 1;

    if (isReload) {
      window.location.replace("/?from=login-reload");
    }
  }, [enableReloadRedirect]);

  const [nim, setNim] = useState("");
  const [kataSandi, setKataSandi] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ nim?: string; kata_sandi?: string }>({});

  const bannerSuccessMessage =
    statusParam === "registered"
      ? APP_CONFIG.messages.auth.registerSuccess
      : statusParam === "reset"
        ? APP_CONFIG.messages.auth.resetSuccess
        : null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGlobalError(null);

    // Validasi sisi klien cepat sebelum kirim ke server
    const nextErrors: { nim?: string; kata_sandi?: string } = {};
    if (!nim.trim()) nextErrors.nim = APP_CONFIG.messages.auth.nimRequired;
    if (!kataSandi) nextErrors.kata_sandi = APP_CONFIG.messages.auth.passwordRequired;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nim: nim.trim(), kata_sandi: kataSandi }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
     if (data.fieldErrors) {
    setFieldErrors(data.fieldErrors);
     }
  const errMsg = data.message || data.error || "NIM atau kata sandi salah";
  setGlobalError(errMsg);
  return;
}

      router.push(data.redirectTo || "/beranda");
      router.refresh();
    } catch {
      setGlobalError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] lg:flex-row">
      {/* Panel Brand Kiri (Desktop) */}
      <aside className="hidden flex-col justify-between bg-[var(--primary)] p-12 text-white lg:flex lg:w-[44%]">
        <div className="flex items-center gap-3.5">
          <LogoMark />
          <span className="text-xl font-bold tracking-tight">{APP_CONFIG.appName}</span>
        </div>

        <div className="my-auto max-w-md">
          <h1 className="text-3xl font-bold leading-snug">
            Pinjam-meminjam barang kampus, terverifikasi NIM.
          </h1>
          <ul className="mt-8 space-y-4 text-sm text-white/90">
            <li className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#9FE3C8]" />
              <span>Hanya mahasiswa terverifikasi NIM</span>
            </li>
            <li className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#9FE3C8]" />
              <span>Pinjam gratis atau sewa terjangkau</span>
            </li>
            <li className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#9FE3C8]" />
              <span>Chat &amp; serah terima langsung di kampus</span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-white/65">
          &copy; 2026 {APP_CONFIG.appName} &middot; {APP_CONFIG.version}
        </p>
      </aside>

      {/* Panel Formulir (Mobile-First 402px & Desktop Right) */}
      <div className="flex flex-1 flex-col lg:items-center lg:justify-center lg:p-8">
        {/* Header Hijau Khusus Mobile */}
        <div className="bg-[var(--primary)] px-6 pt-10 pb-14 text-white lg:hidden">
          <div className="mx-auto flex max-w-[402px] items-center gap-3">
            <LogoMark />
            <div>
              <p className="text-lg font-bold leading-tight">{APP_CONFIG.appName}</p>
              <p className="text-xs text-white/80">Terverifikasi NIM</p>
            </div>
          </div>
        </div>

        {/* Kartu Login */}
        <div className="-mt-8 flex-1 rounded-t-[28px] bg-[var(--surface)] px-6 pt-8 pb-10 shadow-sm lg:mt-0 lg:w-full lg:max-w-[440px] lg:flex-none lg:rounded-3xl lg:border lg:border-[var(--border)] lg:p-9">
          <div className="mx-auto w-full max-w-[402px]">
            <h2 className="text-2xl font-bold text-[var(--text)]">
              Masuk ke Student Lend
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-2)]">
              Gunakan NIM dan kata sandi Anda.
            </p>

            {/* Banner Sukses dari Registrasi / Reset Kata Sandi */}
            {bannerSuccessMessage && !globalError && (
              <div
                role="status"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#B7E4CE] bg-[var(--secondary)] px-3.5 py-3 text-xs font-medium text-[var(--primary)]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{bannerSuccessMessage}</span>
              </div>
            )}

            {/* Banner Error Global (misal: NIM atau kata sandi salah) */}
            {globalError && (
              <div
                role="alert"
                className="mt-5 flex items-center gap-2.5 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)] px-3.5 py-3 text-xs font-medium text-[var(--danger)]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{globalError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              {/* Input NIM */}
              <div>
                <label
                  htmlFor="nim"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  NIM
                </label>
                <input
                  id="nim"
                  name="nim"
                  type="text"
                  inputMode="numeric"
                  autoComplete="username"
                  placeholder="Masukkan NIM"
                  value={nim}
                  onChange={(e) => {
                    setNim(e.target.value);
                    if (fieldErrors.nim) setFieldErrors((prev) => ({ ...prev, nim: undefined }));
                  }}
                  className={`w-full rounded-xl border px-3.5 py-3 text-sm text-[var(--text)] outline-none transition placeholder:text-[var(--text-2)]/60 ${
                    fieldErrors.nim
                      ? "border-[var(--danger)] bg-[var(--danger-bg)]/40 focus:border-[var(--danger)]"
                      : "border-[var(--border)] bg-white focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
                  }`}
                />
                {fieldErrors.nim && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.nim}
                  </p>
                )}
              </div>

              {/* Input Kata Sandi */}
              <div>
                <label
                  htmlFor="kata_sandi"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="kata_sandi"
                    name="kata_sandi"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi"
                    value={kataSandi}
                    onChange={(e) => {
                      setKataSandi(e.target.value);
                      if (fieldErrors.kata_sandi) {
                        setFieldErrors((prev) => ({ ...prev, kata_sandi: undefined }));
                      }
                    }}
                    className={`w-full rounded-xl border py-3 pr-11 pl-3.5 text-sm text-[var(--text)] outline-none transition placeholder:text-[var(--text-2)]/60 ${
                      fieldErrors.kata_sandi
                        ? "border-[var(--danger)] bg-[var(--danger-bg)]/40 focus:border-[var(--danger)]"
                        : "border-[var(--border)] bg-white focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    className="absolute inset-y-0 right-3 flex items-center text-[var(--text-2)] hover:text-[var(--text)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {fieldErrors.kata_sandi && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.kata_sandi}
                  </p>
                )}
              </div>

               {/* Tombol Masuk */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-xl bg-[var(--primary)] py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isSubmitting ? "Memproses..." : "Masuk"}
              </button>
            </form>

            {/* Tautan Lupa Kata Sandi */}
            <div className="mt-4 flex justify-center">
              <Link
                href="/lupa-kata-sandi"
                className="text-xs font-semibold text-[var(--primary)] hover:underline"
              >
                Lupa Kata Sandi?
              </Link>
            </div>

            {/* Tautan Daftar */}
            <p className="mt-4 text-center text-sm text-[var(--text-2)]">
              Belum punya akun?{" "}
              <Link
                href="/daftar"
                className="font-semibold text-[var(--primary)] hover:underline"
              >
                Daftar
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

