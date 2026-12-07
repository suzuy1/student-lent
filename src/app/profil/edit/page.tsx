"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ChevronLeft, Lock } from "lucide-react";
import AppShell from "@/components/AppShell";
import { APP_CONFIG } from "@/config/app.config";
import type { SessionUser } from "@/lib/session";

interface EditFieldErrors {
  nama_lengkap?: string;
  fakultas_prodi?: string;
  no_whatsapp?: string;
  pertanyaan_keamanan?: string;
  jawaban_keamanan?: string;
}

export default function EditProfilePage() {
  const router = useRouter();
  const { auth, messages } = APP_CONFIG;

  const [viewer, setViewer] = useState<SessionUser | null>(null);
  const [nim, setNim] = useState("");
  const [namaLengkap, setNamaLengkap] = useState("");
  const [fakultasProdi, setFakultasProdi] = useState("");
  const [noWhatsapp, setNoWhatsapp] = useState("");
  const [pertanyaanKeamanan, setPertanyaanKeamanan] = useState("");
  const [jawabanKeamanan, setJawabanKeamanan] = useState("");

  const [fieldErrors, setFieldErrors] = useState<EditFieldErrors>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadCurrentProfile() {
      try {
        const res = await fetch("/api/profil", { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const json = await res.json();
        if (active && res.ok && json.ok) {
          setViewer(json.viewer);
          setNim(json.profile.nim);
          setNamaLengkap(json.profile.nama_lengkap);
          setFakultasProdi(json.profile.fakultas_prodi);
          setNoWhatsapp(json.profile.no_whatsapp ?? "");
          setPertanyaanKeamanan(json.profile.pertanyaan_keamanan ?? "");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadCurrentProfile();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGlobalError(null);

    const nextErrors: EditFieldErrors = {};
    const waRegex = /^(\+628|08)[0-9]{8,13}$/;

    if (!namaLengkap.trim()) {
      nextErrors.nama_lengkap = messages.auth.namaRequired;
    } else if (namaLengkap.trim().length > auth.namaMaxLength) {
      nextErrors.nama_lengkap = `Nama lengkap maksimal ${auth.namaMaxLength} karakter`;
    }

    if (!fakultasProdi) {
      nextErrors.fakultas_prodi = messages.auth.fakultasProdiRequired;
    }

    if (!noWhatsapp.trim()) {
      nextErrors.no_whatsapp = messages.auth.whatsappRequired;
    } else if (!waRegex.test(noWhatsapp.trim())) {
      nextErrors.no_whatsapp = messages.auth.whatsappInvalidFormat;
    }

    const trimmedJawaban = jawabanKeamanan.trim();
    if (trimmedJawaban.length > 0 && trimmedJawaban.length < auth.jawabanMinLength) {
      nextErrors.jawaban_keamanan = messages.auth.jawabanMinLength;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsSaving(true);

    try {
      const res = await fetch("/api/profil", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama_lengkap: namaLengkap.trim(),
          fakultas_prodi: fakultasProdi,
          no_whatsapp: noWhatsapp.trim(),
          pertanyaan_keamanan: pertanyaanKeamanan,
          jawaban_keamanan: jawabanKeamanan,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        if (data.message) setGlobalError(data.message);
        return;
      }

      router.push(data.redirectTo || "/profil?updated=1");
      router.refresh();
    } catch {
      setGlobalError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading && !viewer) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--text-2)]">
        Memuat Edit Profil...
      </div>
    );
  }

  if (!viewer) return null;

  const inputClass = (hasError?: boolean) =>
    `w-full rounded-xl border px-3.5 py-3 text-sm text-[var(--text)] outline-none transition placeholder:text-[var(--text-2)]/60 ${
      hasError
        ? "border-[var(--danger)] bg-[var(--danger-bg)]/40 focus:border-[var(--danger)]"
        : "border-[var(--border)] bg-white focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
    }`;

  return (
    <AppShell user={viewer}>
      <div className="mx-auto max-w-2xl">
        <div className="mb-4">
          <Link
            href="/profil"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Kembali ke Profil
          </Link>
        </div>

        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm lg:p-8">
          <h1 className="text-xl font-bold text-[var(--text)]">Edit Profil</h1>

          {globalError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)] px-3.5 py-3 text-xs font-medium text-[var(--danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{globalError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* NIM Read-Only (BR-02) */}
              <div>
                <label
                  htmlFor="edit_nim"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  NIM
                </label>
                <div className="relative">
                  <input
                    id="edit_nim"
                    type="text"
                    value={nim}
                    readOnly
                    disabled
                    className="w-full cursor-not-allowed rounded-xl border border-[var(--border)] bg-[var(--bg)] py-3 pr-9 pl-3.5 text-sm font-medium text-[var(--text-2)]"
                  />
                  <Lock className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[var(--text-2)]" />
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-2)]">NIM tidak dapat diubah</p>
              </div>

              {/* Nama Lengkap */}
              <div>
                <label
                  htmlFor="edit_nama"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Nama Lengkap
                </label>
                <input
                  id="edit_nama"
                  type="text"
                  maxLength={auth.namaMaxLength}
                  value={namaLengkap}
                  onChange={(e) => {
                    setNamaLengkap(e.target.value);
                    if (fieldErrors.nama_lengkap) {
                      setFieldErrors((prev) => ({ ...prev, nama_lengkap: undefined }));
                    }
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
                  htmlFor="edit_prodi"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Fakultas/Prodi
                </label>
                <select
                  id="edit_prodi"
                  value={fakultasProdi}
                  onChange={(e) => {
                    setFakultasProdi(e.target.value);
                    if (fieldErrors.fakultas_prodi) {
                      setFieldErrors((prev) => ({ ...prev, fakultas_prodi: undefined }));
                    }
                  }}
                  className={inputClass(Boolean(fieldErrors.fakultas_prodi))}
                >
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
                  htmlFor="edit_wa"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Nomor WhatsApp Aktif
                </label>
                <input
                  id="edit_wa"
                  type="tel"
                  value={noWhatsapp}
                  onChange={(e) => {
                    setNoWhatsapp(e.target.value);
                    if (fieldErrors.no_whatsapp) {
                      setFieldErrors((prev) => ({ ...prev, no_whatsapp: undefined }));
                    }
                  }}
                  className={inputClass(Boolean(fieldErrors.no_whatsapp))}
                />
                {fieldErrors.no_whatsapp && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.no_whatsapp}
                  </p>
                )}
              </div>
            </div>

            {/* Pemulihan Akun (Opsional) */}
            <div className="border-t border-[var(--border)] pt-4">
              <h2 className="mb-3 text-sm font-bold text-[var(--text)]">
                Pemulihan Akun (opsional)
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit_pertanyaan"
                    className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                  >
                    Pertanyaan Keamanan
                  </label>
                  <select
                    id="edit_pertanyaan"
                    value={pertanyaanKeamanan}
                    onChange={(e) => setPertanyaanKeamanan(e.target.value)}
                    className={inputClass(Boolean(fieldErrors.pertanyaan_keamanan))}
                  >
                    {auth.pertanyaanKeamananOptions.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit_jawaban"
                    className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                  >
                    Jawaban Keamanan
                  </label>
                  <input
                    id="edit_jawaban"
                    type="text"
                    placeholder="Kosongkan jika tidak diubah"
                    value={jawabanKeamanan}
                    onChange={(e) => {
                      setJawabanKeamanan(e.target.value);
                      if (fieldErrors.jawaban_keamanan) {
                        setFieldErrors((prev) => ({ ...prev, jawaban_keamanan: undefined }));
                      }
                    }}
                    className={inputClass(Boolean(fieldErrors.jawaban_keamanan))}
                  />
                  {fieldErrors.jawaban_keamanan && (
                    <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                      {fieldErrors.jawaban_keamanan}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <Link
                href="/profil"
                className="rounded-xl border border-[var(--border)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--bg)]"
              >
                Batal
              </Link>
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-xl bg-[var(--primary)] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isSaving ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AppShell>
  );
}