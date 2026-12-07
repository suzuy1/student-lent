"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, ChevronLeft, Eye, EyeOff } from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { RegisterFieldErrors } from "@/app/api/auth/register/route";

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

export default function RegisterPage() {
  const router = useRouter();
  const { auth, messages } = APP_CONFIG;

  const [nim, setNim] = useState("");
  const [namaLengkap, setNamaLengkap] = useState("");
  const [fakultasProdi, setFakultasProdi] = useState("");
  const [noWhatsapp, setNoWhatsapp] = useState("");
  const [pertanyaanKeamanan, setPertanyaanKeamanan] = useState("");
  const [jawabanKeamanan, setJawabanKeamanan] = useState("");
  const [kataSandi, setKataSandi] = useState("");
  const [konfirmasiKataSandi, setKonfirmasiKataSandi] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function clearFieldError(field: keyof RegisterFieldErrors) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function validateClient(): RegisterFieldErrors {
    const errors: RegisterFieldErrors = {};
    const nimRegex = new RegExp(`^[0-9]{${auth.nimMinDigits},${auth.nimMaxDigits}}$`);
    const waRegex = /^(\+628|08)[0-9]{8,13}$/;

    if (!nim.trim()) {
      errors.nim = messages.auth.nimRequired;
    } else if (!nimRegex.test(nim.trim())) {
      errors.nim = messages.auth.nimInvalidFormat;
    }

    if (!namaLengkap.trim()) {
      errors.nama_lengkap = messages.auth.namaRequired;
    }

    if (!fakultasProdi) {
      errors.fakultas_prodi = messages.auth.fakultasProdiRequired;
    }

    if (!noWhatsapp.trim()) {
      errors.no_whatsapp = messages.auth.whatsappRequired;
    } else if (!waRegex.test(noWhatsapp.trim())) {
      errors.no_whatsapp = messages.auth.whatsappInvalidFormat;
    }

    if (!pertanyaanKeamanan) {
      errors.pertanyaan_keamanan = messages.auth.pertanyaanRequired;
    }

    const trimmedJawaban = jawabanKeamanan.trim();
    if (!trimmedJawaban) {
      errors.jawaban_keamanan = messages.auth.jawabanRequired;
    } else if (trimmedJawaban.length < auth.jawabanMinLength) {
      errors.jawaban_keamanan = messages.auth.jawabanMinLength;
    }

    if (!kataSandi) {
      errors.kata_sandi = messages.auth.passwordRequired;
    } else if (kataSandi.length < auth.passwordMinLength) {
      errors.kata_sandi = messages.auth.passwordMinLength;
    }

    if (!konfirmasiKataSandi) {
      errors.konfirmasi_kata_sandi = messages.auth.confirmPasswordRequired;
    } else if (kataSandi !== konfirmasiKataSandi) {
      errors.konfirmasi_kata_sandi = messages.auth.confirmPasswordMismatch;
    }

    return errors;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGlobalError(null);

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nim: nim.trim(),
          nama_lengkap: namaLengkap.trim(),
          fakultas_prodi: fakultasProdi,
          no_whatsapp: noWhatsapp.trim(),
          pertanyaan_keamanan: pertanyaanKeamanan,
          jawaban_keamanan: jawabanKeamanan,
          kata_sandi: kataSandi,
          konfirmasi_kata_sandi: konfirmasiKataSandi,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        if (data.fieldErrors) {
          setFieldErrors(data.fieldErrors);
        }
        if (data.message) {
          setGlobalError(data.message);
        }
        return;
      }

      router.push(data.redirectTo || "/login?status=registered");
    } catch {
      setGlobalError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsSubmitting(false);
    }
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
      <aside className="hidden flex-col justify-between bg-[var(--primary)] p-12 text-white lg:flex lg:w-[36%]">
        <div className="flex items-center gap-3.5">
          <BrandLogo />
          <span className="text-xl font-bold tracking-tight">{APP_CONFIG.appName}</span>
        </div>

        <div className="my-auto max-w-sm">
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

      {/* Area Formulir Registrasi */}
      <div className="flex flex-1 flex-col lg:items-center lg:justify-center lg:p-8">
        {/* Header Mobile */}
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 lg:hidden">
          <Link
            href="/login"
            aria-label="Kembali ke Login"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--bg)]"
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-base font-bold text-[var(--text)]">Daftar Akun Mahasiswa</h1>
        </header>

        <div className="mx-auto w-full max-w-[402px] flex-1 px-5 py-6 lg:max-w-[780px] lg:flex-none lg:rounded-3xl lg:border lg:border-[var(--border)] lg:bg-[var(--surface)] lg:p-9 lg:shadow-sm">
          <div className="hidden lg:mb-6 lg:flex lg:items-center lg:justify-between">
            <div>
              <Link
                href="/login"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
              >
                &lt; Kembali ke Login
              </Link>
              <h1 className="mt-2 text-2xl font-bold text-[var(--text)]">
                Daftar Akun Mahasiswa
              </h1>
            </div>
            <span className="rounded-full bg-[var(--secondary)] px-3 py-1 text-xs font-semibold text-[var(--primary)]">
              Registrasi NIM
            </span>
          </div>

          {globalError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)] px-3.5 py-3 text-xs font-medium text-[var(--danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{globalError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
              {/* NIM */}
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
                  placeholder="Masukkan NIM"
                  value={nim}
                  onChange={(e) => {
                    setNim(e.target.value);
                    clearFieldError("nim");
                  }}
                  className={inputClass(Boolean(fieldErrors.nim))}
                />
                {fieldErrors.nim && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.nim}
                  </p>
                )}
              </div>

              {/* Nama Lengkap */}
              <div>
                <label
                  htmlFor="nama_lengkap"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Nama Lengkap
                </label>
                <input
                  id="nama_lengkap"
                  name="nama_lengkap"
                  type="text"
                  maxLength={auth.namaMaxLength}
                  placeholder="Sesuai KTM"
                  value={namaLengkap}
                  onChange={(e) => {
                    setNamaLengkap(e.target.value);
                    clearFieldError("nama_lengkap");
                  }}
                  className={inputClass(Boolean(fieldErrors.nama_lengkap))}
                />
                {fieldErrors.nama_lengkap && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.nama_lengkap}
                  </p>
                )}
              </div>

              {/* Fakultas / Prodi */}
              <div>
                <label
                  htmlFor="fakultas_prodi"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Fakultas/Prodi
                </label>
                <select
                  id="fakultas_prodi"
                  name="fakultas_prodi"
                  value={fakultasProdi}
                  onChange={(e) => {
                    setFakultasProdi(e.target.value);
                    clearFieldError("fakultas_prodi");
                  }}
                  className={inputClass(Boolean(fieldErrors.fakultas_prodi))}
                >
                  <option value="">Pilih fakultas/prodi</option>
                  {auth.fakultasProdiOptions.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                {fieldErrors.fakultas_prodi && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.fakultas_prodi}
                  </p>
                )}
              </div>

              {/* Nomor WhatsApp Aktif */}
              <div>
                <label
                  htmlFor="no_whatsapp"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Nomor WhatsApp Aktif
                </label>
                <input
                  id="no_whatsapp"
                  name="no_whatsapp"
                  type="tel"
                  inputMode="tel"
                  placeholder="08XXXXXXXXXX"
                  value={noWhatsapp}
                  onChange={(e) => {
                    setNoWhatsapp(e.target.value);
                    clearFieldError("no_whatsapp");
                  }}
                  className={inputClass(Boolean(fieldErrors.no_whatsapp))}
                />
                {fieldErrors.no_whatsapp && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.no_whatsapp}
                  </p>
                )}
              </div>

              {/* Pertanyaan Keamanan */}
              <div>
                <label
                  htmlFor="pertanyaan_keamanan"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Pertanyaan Keamanan
                </label>
                <select
                  id="pertanyaan_keamanan"
                  name="pertanyaan_keamanan"
                  value={pertanyaanKeamanan}
                  onChange={(e) => {
                    setPertanyaanKeamanan(e.target.value);
                    clearFieldError("pertanyaan_keamanan");
                  }}
                  className={inputClass(Boolean(fieldErrors.pertanyaan_keamanan))}
                >
                  <option value="">Pilih pertanyaan keamanan</option>
                  {auth.pertanyaanKeamananOptions.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                {fieldErrors.pertanyaan_keamanan && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.pertanyaan_keamanan}
                  </p>
                )}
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
                  maxLength={auth.jawabanMaxLength}
                  placeholder="Minimal 3 karakter"
                  value={jawabanKeamanan}
                  onChange={(e) => {
                    setJawabanKeamanan(e.target.value);
                    clearFieldError("jawaban_keamanan");
                  }}
                  className={inputClass(Boolean(fieldErrors.jawaban_keamanan))}
                />
                {fieldErrors.jawaban_keamanan && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.jawaban_keamanan}
                  </p>
                )}
              </div>

              {/* Kata Sandi */}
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
                    autoComplete="new-password"
                    placeholder="Minimal 8 karakter"
                    value={kataSandi}
                    onChange={(e) => {
                      setKataSandi(e.target.value);
                      clearFieldError("kata_sandi");
                    }}
                    className={`${inputClass(Boolean(fieldErrors.kata_sandi))} pr-11`}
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

              {/* Konfirmasi Kata Sandi */}
              <div>
                <label
                  htmlFor="konfirmasi_kata_sandi"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Konfirmasi Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="konfirmasi_kata_sandi"
                    name="konfirmasi_kata_sandi"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Ulangi kata sandi"
                    value={konfirmasiKataSandi}
                    onChange={(e) => {
                      setKonfirmasiKataSandi(e.target.value);
                      clearFieldError("konfirmasi_kata_sandi");
                    }}
                    className={`${inputClass(Boolean(fieldErrors.konfirmasi_kata_sandi))} pr-11`}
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
                {fieldErrors.konfirmasi_kata_sandi && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.konfirmasi_kata_sandi}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-xl bg-[var(--primary)] py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isSubmitting ? "Mendaftarkan..." : "Daftar"}
              </button>
            </div>
          </form>

          <p className="mt-5 text-center text-sm text-[var(--text-2)]">
            Sudah punya akun?{" "}
            <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">
              Masuk
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}