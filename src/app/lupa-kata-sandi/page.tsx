"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, ChevronLeft, Eye, EyeOff } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { ResetPasswordFieldErrors } from "@/app/api/auth/forgot-password/reset/route";

function BrandLogo() {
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

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { auth, messages } = APP_CONFIG;

  // Tahap 1: Cek NIM
  const [nim, setNim] = useState("");
  const [nimError, setNimError] = useState<string | null>(null);
  const [pertanyaanKeamanan, setPertanyaanKeamanan] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  // Tahap 2: Jawaban Keamanan & Kata Sandi Baru
  const [jawabanKeamanan, setJawabanKeamanan] = useState("");
  const [kataSandiBaru, setKataSandiBaru] = useState("");
  const [konfirmasiKataSandiBaru, setKonfirmasiKataSandiBaru] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resetErrors, setResetErrors] = useState<ResetPasswordFieldErrors>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);

  const step = pertanyaanKeamanan ? 2 : 1;

  async function handleLookupNim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGlobalError(null);

    if (!nim.trim()) {
      setNimError(messages.auth.nimRequired);
      return;
    }

    setNimError(null);
    setIsLookingUp(true);

    try {
      const res = await fetch("/api/auth/forgot-password/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nim: nim.trim() }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setNimError(data.fieldErrors?.nim || data.message || "NIM tidak terdaftar");
        return;
      }

      setPertanyaanKeamanan(data.pertanyaan_keamanan);
    } catch {
      setGlobalError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsLookingUp(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGlobalError(null);

    const nextErrors: ResetPasswordFieldErrors = {};
    if (!jawabanKeamanan.trim()) {
      nextErrors.jawaban_keamanan = "Jawaban keamanan wajib diisi";
    }
    if (!kataSandiBaru) {
      nextErrors.kata_sandi_baru = messages.auth.passwordRequired;
    } else if (kataSandiBaru.length < auth.passwordMinLength) {
      nextErrors.kata_sandi_baru = messages.auth.passwordMinLength;
    }
    if (!konfirmasiKataSandiBaru) {
      nextErrors.konfirmasi_kata_sandi_baru = messages.auth.confirmPasswordRequired;
    } else if (kataSandiBaru !== konfirmasiKataSandiBaru) {
      nextErrors.konfirmasi_kata_sandi_baru = messages.auth.confirmPasswordMismatch;
    }

    if (Object.keys(nextErrors).length > 0) {
      setResetErrors(nextErrors);
      return;
    }

    setResetErrors({});
    setIsResetting(true);

    try {
      const res = await fetch("/api/auth/forgot-password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nim: nim.trim(),
          jawaban_keamanan: jawabanKeamanan,
          kata_sandi_baru: kataSandiBaru,
          konfirmasi_kata_sandi_baru: konfirmasiKataSandiBaru,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.fieldErrors) {
          setResetErrors(data.fieldErrors);
        }
        if (data.message) {
          setGlobalError(data.message);
        }
        return;
      }

      router.push(data.redirectTo || "/login?status=reset");
    } catch {
      setGlobalError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsResetting(false);
    }
  }

  function handleBackToStepOne() {
    setPertanyaanKeamanan(null);
    setJawabanKeamanan("");
    setKataSandiBaru("");
    setKonfirmasiKataSandiBaru("");
    setResetErrors({});
    setGlobalError(null);
  }

  const inputClass = (hasError?: boolean) =>
    `w-full rounded-xl border px-3.5 py-3 text-sm text-[var(--text)] outline-none transition placeholder:text-[var(--text-2)]/60 ${
      hasError
        ? "border-[var(--danger)] bg-[var(--danger-bg)]/40 focus:border-[var(--danger)]"
        : "border-[var(--border)] bg-white focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] lg:flex-row">
      {/* Panel Brand Kiri (Desktop) */}
      <aside className="hidden flex-col justify-between bg-[var(--primary)] p-12 text-white lg:flex lg:w-[44%]">
        <div className="flex items-center gap-3.5">
          <BrandLogo />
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

      {/* Area Form */}
      <div className="flex flex-1 flex-col lg:items-center lg:justify-center lg:p-8">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 lg:hidden">
          {step === 1 ? (
            <Link
              href="/login"
              aria-label="Kembali ke Login"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--bg)]"
            >
              <ChevronLeft className="h-5 w-5" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleBackToStepOne}
              aria-label="Kembali ke input NIM"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--bg)]"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}
          <h1 className="text-base font-bold text-[var(--text)]">
            {step === 1 ? "Lupa Kata Sandi" : "Atur Kata Sandi Baru"}
          </h1>
        </header>

        <div className="mx-auto w-full max-w-[402px] flex-1 px-5 py-6 lg:max-w-[440px] lg:flex-none lg:rounded-3xl lg:border lg:border-[var(--border)] lg:bg-[var(--surface)] lg:p-9 lg:shadow-sm">
          <div className="hidden lg:mb-5 lg:block">
            {step === 1 ? (
              <Link
                href="/login"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
              >
                &lt; Kembali ke Login
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleBackToStepOne}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
              >
                &lt; Kembali
              </button>
            )}
          </div>

          <h2 className="text-2xl font-bold text-[var(--text)]">
            {step === 1 ? "Pulihkan akun Anda" : "Atur Kata Sandi Baru"}
          </h2>
          <p className="mt-1.5 text-sm text-[var(--text-2)]">
            {step === 1
              ? "Masukkan NIM yang terdaftar. Kami akan menampilkan pertanyaan keamanan akun Anda."
              : `Akun NIM ${nim} · Jawab pertanyaan keamanan lalu atur kata sandi baru.`}
          </p>

          {globalError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)] px-3.5 py-3 text-xs font-medium text-[var(--danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{globalError}</span>
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleLookupNim} noValidate className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="reset_nim"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  NIM
                </label>
                <input
                  id="reset_nim"
                  name="nim"
                  type="text"
                  inputMode="numeric"
                  placeholder="Masukkan NIM"
                  value={nim}
                  onChange={(e) => {
                    setNim(e.target.value);
                    if (nimError) setNimError(null);
                  }}
                  className={inputClass(Boolean(nimError))}
                />
                {nimError && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">{nimError}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isLookingUp}
                className="w-full rounded-xl bg-[var(--primary)] py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isLookingUp ? "Memeriksa..." : "Lanjutkan"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} noValidate className="mt-6 space-y-4">
              {/* Pertanyaan Keamanan (Read-only) */}
              <div>
                <span className="mb-1.5 block text-sm font-semibold text-[var(--text)]">
                  Pertanyaan Keamanan
                </span>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 text-sm font-medium text-[var(--text)]">
                  {pertanyaanKeamanan}?
                </div>
              </div>

              {/* Jawaban Keamanan */}
              <div>
                <label
                  htmlFor="jawaban_keamanan"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Jawaban Keamanan
                </label>
                <input
                  id="jawaban_keamanan"
                  name="jawaban_keamanan"
                  type="text"
                  placeholder="Ketik jawaban Anda"
                  value={jawabanKeamanan}
                  onChange={(e) => {
                    setJawabanKeamanan(e.target.value);
                    if (resetErrors.jawaban_keamanan) {
                      setResetErrors((prev) => ({ ...prev, jawaban_keamanan: undefined }));
                    }
                  }}
                  className={inputClass(Boolean(resetErrors.jawaban_keamanan))}
                />
                {resetErrors.jawaban_keamanan && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {resetErrors.jawaban_keamanan}
                  </p>
                )}
              </div>

              {/* Kata Sandi Baru */}
              <div>
                <label
                  htmlFor="kata_sandi_baru"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Kata Sandi Baru
                </label>
                <div className="relative">
                  <input
                    id="kata_sandi_baru"
                    name="kata_sandi_baru"
                    type={showNewPassword ? "text" : "password"}
                    placeholder="Minimal 8 karakter"
                    value={kataSandiBaru}
                    onChange={(e) => {
                      setKataSandiBaru(e.target.value);
                      if (resetErrors.kata_sandi_baru) {
                        setResetErrors((prev) => ({ ...prev, kata_sandi_baru: undefined }));
                      }
                    }}
                    className={`${inputClass(Boolean(resetErrors.kata_sandi_baru))} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    className="absolute inset-y-0 right-3 flex items-center text-[var(--text-2)] hover:text-[var(--text)]"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {resetErrors.kata_sandi_baru && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {resetErrors.kata_sandi_baru}
                  </p>
                )}
              </div>

              {/* Konfirmasi Kata Sandi Baru */}
              <div>
                <label
                  htmlFor="konfirmasi_kata_sandi_baru"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Konfirmasi Kata Sandi Baru
                </label>
                <div className="relative">
                  <input
                    id="konfirmasi_kata_sandi_baru"
                    name="konfirmasi_kata_sandi_baru"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Ulangi kata sandi baru"
                    value={konfirmasiKataSandiBaru}
                    onChange={(e) => {
                      setKonfirmasiKataSandiBaru(e.target.value);
                      if (resetErrors.konfirmasi_kata_sandi_baru) {
                        setResetErrors((prev) => ({
                          ...prev,
                          konfirmasi_kata_sandi_baru: undefined,
                        }));
                      }
                    }}
                    className={`${inputClass(Boolean(resetErrors.konfirmasi_kata_sandi_baru))} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? "Sembunyikan konfirmasi kata sandi"
                        : "Tampilkan konfirmasi kata sandi"
                    }
                    className="absolute inset-y-0 right-3 flex items-center text-[var(--text-2)] hover:text-[var(--text)]"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {resetErrors.konfirmasi_kata_sandi_baru && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {resetErrors.konfirmasi_kata_sandi_baru}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isResetting}
                className="w-full rounded-xl bg-[var(--primary)] py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isResetting ? "Menyimpan..." : "Simpan Kata Sandi"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}