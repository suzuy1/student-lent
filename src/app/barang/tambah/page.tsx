"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Camera, ImagePlus, X } from "lucide-react";
import AppShell from "@/components/AppShell";
import { APP_CONFIG } from "@/config/app.config";
import type { SessionUser } from "@/lib/session";
import type { BarangFieldErrors } from "@/app/api/barang/route";

function formatRibuan(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export default function TambahBarangPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { catalog, messages } = APP_CONFIG;

  const [viewer, setViewer] = useState<SessionUser | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);

  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [namaBarang, setNamaBarang] = useState("");
  const [kategori, setKategori] = useState("");
  const [deskripsiKondisi, setDeskripsiKondisi] = useState("");
  const [titikTemu, setTitikTemu] = useState("");
  const [jenisPinjam, setJenisPinjam] = useState<"Gratis" | "Sewa">("Gratis");
  const [biayaSewa, setBiayaSewa] = useState("");

  const [fieldErrors, setFieldErrors] = useState<BarangFieldErrors>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadSession() {
      try {
        const res = await fetch("/api/profil", { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const json = await res.json();
        if (active && res.ok && json.ok) {
          setViewer(json.viewer);
        }
      } finally {
        if (active) setIsLoadingUser(false);
      }
    }
    loadSession();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    return () => {
      if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    };
  }, [fotoPreview]);

  function clearFieldError(field: keyof BarangFieldErrors) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;

    if (
      !catalog.allowedFotoTypes.includes(file.type as (typeof catalog.allowedFotoTypes)[number])
    ) {
      setFieldErrors((prev) => ({ ...prev, foto: messages.catalog.fotoInvalidFormat }));
      e.target.value = "";
      return;
    }

    if (file.size > catalog.fotoMaxBytes) {
      setFieldErrors((prev) => ({ ...prev, foto: messages.catalog.fotoMaxSize }));
      e.target.value = "";
      return;
    }

    if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    setFotoFile(file);
    setFotoPreview(URL.createObjectURL(file));
    clearFieldError("foto");
  }

  function handleRemovePhoto() {
    if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    setFotoFile(null);
    setFotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function validateClient(): BarangFieldErrors {
    const errors: BarangFieldErrors = {};

    if (!fotoFile) {
      errors.foto = messages.catalog.fotoRequired;
    }

    if (!namaBarang.trim()) {
      errors.nama_barang = messages.catalog.namaRequired;
    } else if (namaBarang.trim().length > catalog.namaMaxLength) {
      errors.nama_barang = messages.catalog.namaMaxLength;
    }

    if (!kategori) {
      errors.kategori = messages.catalog.kategoriRequired;
    }

    const trimmedDesc = deskripsiKondisi.trim();
    if (!trimmedDesc || trimmedDesc.length < catalog.deskripsiMinLength) {
      errors.deskripsi_kondisi = messages.catalog.deskripsiMinLength;
    } else if (trimmedDesc.length > catalog.deskripsiMaxLength) {
      errors.deskripsi_kondisi = messages.catalog.deskripsiMaxLength;
    }

    if (!titikTemu.trim()) {
      errors.titik_temu = messages.catalog.titikTemuRequired;
    } else if (titikTemu.trim().length > catalog.titikTemuMaxLength) {
      errors.titik_temu = messages.catalog.titikTemuMaxLength;
    }

    if (jenisPinjam === "Sewa" && !biayaSewa.trim()) {
      errors.biaya_sewa = messages.catalog.biayaSewaRequired;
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
      const payload = new FormData();
      if (fotoFile) payload.append("foto", fotoFile);
      payload.append("nama_barang", namaBarang.trim());
      payload.append("kategori", kategori);
      payload.append("deskripsi_kondisi", deskripsiKondisi.trim());
      payload.append("titik_temu", titikTemu.trim());
      payload.append("jenis_pinjam", jenisPinjam);
     if (jenisPinjam === "Sewa") {
        payload.append("biaya_sewa", `Rp ${biayaSewa.trim()}`);
      }

      const res = await fetch("/api/barang", {
        method: "POST",
        body: payload,
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        if (data.message) setGlobalError(data.message);
        return;
      }

      router.push(data.redirectTo || `/barang/${data.id_barang}?created=1`);
      router.refresh();
    } catch {
      setGlobalError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoadingUser && !viewer) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--text-2)]">
        Memuat Formulir...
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
      <div className="mx-auto max-w-5xl rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-8">
        <h1 className="text-xl font-bold text-[var(--text)] lg:text-2xl">Tambah Barang</h1>

        {globalError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)] px-3.5 py-3 text-xs font-medium text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{globalError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Kolom Kiri: Unggah Foto Barang */}
            <div className="lg:col-span-5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png"
                onChange={handleFileChange}
                className="hidden"
                id="foto_barang"
              />

              {fotoPreview ? (
                <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg)]">
                  <img
                    src={fotoPreview}
                    alt="Pratinjau foto barang"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold text-[var(--text)] shadow-sm hover:bg-white"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--primary)]" />
                      Ganti Foto
                    </button>
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      aria-label="Hapus foto pilihan"
                      className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/95 text-[var(--danger)] shadow-sm hover:bg-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="foto_barang"
                  className={`flex aspect-[16/10] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition lg:aspect-square ${
                    fieldErrors.foto
                      ? "border-[var(--danger)] bg-[var(--danger-bg)]/45"
                      : "border-[var(--primary)]/45 bg-[var(--secondary)]/45 hover:bg-[var(--secondary)]/70"
                  }`}
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[var(--primary)] shadow-sm">
                    <Camera className="h-6 w-6" />
                  </span>
                  <span className="mt-3 text-sm font-bold text-[var(--primary)]">
                    Unggah Foto Barang
                  </span>
                  <span className="mt-1 text-xs text-[var(--text-2)]">JPG/PNG, maks. 5 MB</span>
                </label>
              )}

              {fieldErrors.foto && (
                <p className="mt-2 text-xs font-medium text-[var(--danger)]">
                  {fieldErrors.foto}
                </p>
              )}
            </div>

            {/* Kolom Kanan: Rincian Barang */}
            <div className="space-y-4 lg:col-span-7">
              {/* Nama Barang */}
              <div>
                <label
                  htmlFor="nama_barang"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Nama Barang
                </label>
                <input
                  id="nama_barang"
                  type="text"
                  maxLength={catalog.namaMaxLength}
                  placeholder="Contoh: Kalkulator Casio fx-991EX"
                  value={namaBarang}
                  onChange={(e) => {
                    setNamaBarang(e.target.value);
                    clearFieldError("nama_barang");
                  }}
                  className={inputClass(Boolean(fieldErrors.nama_barang))}
                />
                {fieldErrors.nama_barang && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.nama_barang}
                  </p>
                )}
              </div>

              {/* Kategori */}
              <div>
                <label
                  htmlFor="kategori"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Kategori
                </label>
                <select
                  id="kategori"
                  value={kategori}
                  onChange={(e) => {
                    setKategori(e.target.value);
                    clearFieldError("kategori");
                  }}
                  className={inputClass(Boolean(fieldErrors.kategori))}
                >
                  <option value="">Pilih kategori</option>
                  {catalog.categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {fieldErrors.kategori && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.kategori}
                  </p>
                )}
              </div>

              {/* Deskripsi Kondisi Fisik */}
              <div>
                <label
                  htmlFor="deskripsi_kondisi"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Deskripsi Kondisi Fisik
                </label>
                <textarea
                  id="deskripsi_kondisi"
                  rows={4}
                  maxLength={catalog.deskripsiMaxLength}
                  placeholder="Jelaskan kondisi fisik barang (10–500 karakter)"
                  value={deskripsiKondisi}
                  onChange={(e) => {
                    setDeskripsiKondisi(e.target.value);
                    clearFieldError("deskripsi_kondisi");
                  }}
                  className={`${inputClass(Boolean(fieldErrors.deskripsi_kondisi))} resize-none`}
                />
                <div className="mt-1 flex items-center justify-between gap-2">
                  {fieldErrors.deskripsi_kondisi ? (
                    <p className="text-xs font-medium text-[var(--danger)]">
                      {fieldErrors.deskripsi_kondisi}
                    </p>
                  ) : (
                    <span />
                  )}
                  <span className="text-[11px] text-[var(--text-2)]">
                    {deskripsiKondisi.length}/{catalog.deskripsiMaxLength}
                  </span>
                </div>
              </div>

              {/* Titik Temu */}
              <div>
                <label
                  htmlFor="titik_temu"
                  className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                >
                  Titik Temu
                </label>
                <input
                  id="titik_temu"
                  type="text"
                  maxLength={catalog.titikTemuMaxLength}
                  placeholder="Contoh: Gedung Teknik Lt. 1"
                  value={titikTemu}
                  onChange={(e) => {
                    setTitikTemu(e.target.value);
                    clearFieldError("titik_temu");
                  }}
                  className={inputClass(Boolean(fieldErrors.titik_temu))}
                />
                {fieldErrors.titik_temu && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                    {fieldErrors.titik_temu}
                  </p>
                )}
              </div>

              {/* Jenis Peminjaman (Segmented Toggle Gratis / Sewa) */}
              <div>
                <span className="mb-1.5 block text-sm font-semibold text-[var(--text)]">
                  Jenis Peminjaman
                </span>
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--bg)] p-1.5">
                  {(["Gratis", "Sewa"] as const).map((option) => {
                    const active = jenisPinjam === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          setJenisPinjam(option);
                          if (option === "Gratis") {
                            setBiayaSewa("");
                            clearFieldError("biaya_sewa");
                          }
                        }}
                        className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                          active
                            ? "bg-[var(--primary)] text-white shadow-sm"
                            : "text-[var(--text-2)] hover:text-[var(--text)]"
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Biaya Sewa (tampil saat Sewa dipilih) */}
              {jenisPinjam === "Sewa" && (
                <div>
                  <label
                    htmlFor="biaya_sewa"
                    className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                  >
                    Biaya Sewa
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-[var(--text-2)]">
                      Rp
                    </span>
                    <input
                      id="biaya_sewa"
                      type="text"
                      inputMode="numeric"
                      maxLength={catalog.biayaSewaMaxLength}
                      placeholder="10.000"
                      value={biayaSewa}
                      onChange={(e) => {
                        setBiayaSewa(formatRibuan(e.target.value));
                        clearFieldError("biaya_sewa");
                      }}
                      className={`${inputClass(Boolean(fieldErrors.biaya_sewa))} pl-10`}
                    />
                  </div>
                  {fieldErrors.biaya_sewa && (
                    <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                      {fieldErrors.biaya_sewa}
                    </p>
                  )}
                </div>
              )}

              {/* Tombol Aksi */}
              <div className="flex items-center justify-end gap-3 pt-3">
                <Link
                  href="/beranda"
                  className="rounded-xl border border-[var(--border)] bg-white px-5 py-3 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--bg)]"
                >
                  Batal
                </Link>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-65 sm:flex-none"
                >
                  {isSubmitting ? "Menyimpan..." : "Simpan Barang"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </AppShell>
  );
}