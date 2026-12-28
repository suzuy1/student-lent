"use client";

import { Suspense, use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ChevronLeft,
  Eye,
  EyeOff,
  ImagePlus,
  Trash2,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { APP_CONFIG } from "@/config/app.config";
import type { SessionUser } from "@/lib/session";
import type { BarangFieldErrors } from "@/app/api/barang/route";

function formatRibuan(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function EditBarangContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { catalog, messages } = APP_CONFIG;

  const [viewer, setViewer] = useState<SessionUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [barangStatus, setBarangStatus] = useState<string>("Tersedia");

  const [existingFotoUrl, setExistingFotoUrl] = useState<string>("");
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [namaBarang, setNamaBarang] = useState("");
  const [kategori, setKategori] = useState("");
  const [deskripsiKondisi, setDeskripsiKondisi] = useState("");
  const [titikTemu, setTitikTemu] = useState("");
  const [jenisPinjam, setJenisPinjam] = useState<"Gratis" | "Sewa">("Gratis");
  const [biayaSewa, setBiayaSewa] = useState("");
  const [tampilDiKatalog, setTampilDiKatalog] = useState(true);

  const [fieldErrors, setFieldErrors] = useState<BarangFieldErrors>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showDeleteDialog, setShowDeleteDialog] = useState(
    searchParams.get("action") === "delete"
  );
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadBarang() {
      try {
        const res = await fetch(`/api/barang/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (res.status === 404 || res.status === 400) {
          router.replace("/profil");
          return;
        }
        const json = await res.json();
        if (active && res.ok && json.ok) {
          if (!json.isOwner) {
            router.replace(`/barang/${encodeURIComponent(id)}`);
            return;
          }
          setViewer(json.viewer);
          setBarangStatus(json.barang.status);
          setExistingFotoUrl(json.barang.foto);
          setNamaBarang(json.barang.nama_barang);
          setKategori(json.barang.kategori);
          setDeskripsiKondisi(json.barang.deskripsi_kondisi);
          setTitikTemu(json.barang.titik_temu);
          setJenisPinjam(json.barang.jenis_pinjam);
          setBiayaSewa(formatRibuan(json.barang.biaya_sewa ?? ""));
          setTampilDiKatalog(Boolean(json.barang.tampil_di_katalog));
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadBarang();
    return () => {
      active = false;
    };
  }, [id, router]);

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

  function validateClient(): BarangFieldErrors {
    const errors: BarangFieldErrors = {};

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
      payload.append("tampil_di_katalog", String(tampilDiKatalog));
      if (jenisPinjam === "Sewa") {
      payload.append("biaya_sewa", `Rp ${biayaSewa.trim()}`);
      }

      const res = await fetch(`/api/barang/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: payload,
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        if (data.message) setGlobalError(data.message);
        return;
      }

      router.push(data.redirectTo || `/barang/${encodeURIComponent(id)}?updated=1`);
      router.refresh();
    } catch {
      setGlobalError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteConfirm() {
    setGlobalError(null);
    setIsDeleting(true);

    try {
      const res = await fetch(`/api/barang/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setShowDeleteDialog(false);
        setGlobalError(data.message || "Gagal menghapus barang.");
        return;
      }

      router.push(data.redirectTo || "/profil?deleted=1");
      router.refresh();
    } catch {
      setShowDeleteDialog(false);
      setGlobalError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsDeleting(false);
    }
  }

  if (isLoading && !viewer) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--text-2)]">
        Memuat Data Barang...
      </div>
    );
  }

  if (!viewer) return null;

  const displayedPhoto = fotoPreview || existingFotoUrl;
  const inputClass = (hasError?: boolean) =>
    `w-full rounded-xl border px-3.5 py-3 text-sm text-[var(--text)] outline-none transition placeholder:text-[var(--text-2)]/60 ${
      hasError
        ? "border-[var(--danger)] bg-[var(--danger-bg)]/40 focus:border-[var(--danger)]"
        : "border-[var(--border)] bg-white focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
    }`;

  return (
    <AppShell user={viewer}>
      <div className="mx-auto max-w-5xl">
        <div className="mb-4 flex items-center justify-between">
          <Link
            href={`/barang/${encodeURIComponent(id)}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Kembali ke Detail Barang
          </Link>

          <button
            type="button"
            onClick={() => setShowDeleteDialog(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)]/60 px-3 py-1.5 text-xs font-semibold text-[var(--danger)] transition hover:bg-[var(--danger-bg)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Hapus Barang
          </button>
        </div>

        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-[var(--text)] lg:text-2xl">Ubah Barang</h1>
            <span className="rounded-full bg-[var(--bg)] px-3 py-1 text-xs font-semibold text-[var(--text-2)]">
              Status: {barangStatus}
            </span>
          </div>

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
              {/* Kolom Kiri: Foto & Visibilitas */}
              <div className="space-y-4 lg:col-span-5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handleFileChange}
                  className="hidden"
                  id="edit_foto_barang"
                />

                <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg)]">
                  {displayedPhoto && (
                    <img
                      src={displayedPhoto}
                      alt={namaBarang || "Foto barang"}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3.5 py-2 text-xs font-semibold text-[var(--text)] shadow-sm hover:bg-white"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--primary)]" />
                      Ganti Foto (Opsional)
                    </button>
                  </div>
                </div>

                {fieldErrors.foto && (
                  <p className="text-xs font-medium text-[var(--danger)]">{fieldErrors.foto}</p>
                )}

                {/* Pengaturan Visibilitas Katalog (FR-KAT-03) */}
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      {tampilDiKatalog ? (
                        <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
                      ) : (
                        <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-2)]" />
                      )}
                      <div>
                        <p className="text-xs font-bold text-[var(--text)]">
                          Tampilkan di Katalog
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-2)]">
                          {tampilDiKatalog
                            ? "Barang terlihat di Beranda & Eksplorasi mahasiswa lain."
                            : "Barang disembunyikan sementara dari pencarian publik."}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={tampilDiKatalog}
                      onClick={() => setTampilDiKatalog((prev) => !prev)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        tampilDiKatalog ? "bg-[var(--primary)]" : "bg-[var(--border)]"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                          tampilDiKatalog ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Kolom Kanan: Rincian Barang */}
              <div className="space-y-4 lg:col-span-7">
                <div>
                  <label
                    htmlFor="edit_nama_barang"
                    className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                  >
                    Nama Barang
                  </label>
                  <input
                    id="edit_nama_barang"
                    type="text"
                    maxLength={catalog.namaMaxLength}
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

                <div>
                  <label
                    htmlFor="edit_kategori"
                    className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                  >
                    Kategori
                  </label>
                  <select
                    id="edit_kategori"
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

                <div>
                  <label
                    htmlFor="edit_deskripsi_kondisi"
                    className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                  >
                    Deskripsi Kondisi Fisik
                  </label>
                  <textarea
                    id="edit_deskripsi_kondisi"
                    rows={4}
                    maxLength={catalog.deskripsiMaxLength}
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

                <div>
                  <label
                    htmlFor="edit_titik_temu"
                    className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                  >
                    Titik Temu
                  </label>
                  <input
                    id="edit_titik_temu"
                    type="text"
                    maxLength={catalog.titikTemuMaxLength}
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

                {jenisPinjam === "Sewa" && (
                  <div>
                    <label
                      htmlFor="edit_biaya_sewa"
                      className="mb-1.5 block text-sm font-semibold text-[var(--text)]"
                    >
                      Biaya Sewa
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-[var(--text-2)]">
                        Rp
                      </span>
                      <input
                        id="edit_biaya_sewa"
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

                <div className="flex items-center justify-end gap-3 pt-3">
                  <Link
                    href={`/barang/${encodeURIComponent(id)}`}
                    className="rounded-xl border border-[var(--border)] bg-white px-5 py-3 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--bg)]"
                  >
                    Batal
                  </Link>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-65 sm:flex-none"
                  >
                    {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Dialog Konfirmasi Hapus Barang (FR-KAT-04) */}
      {showDeleteDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-barang-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-6 shadow-xl">
            <h2 id="delete-barang-title" className="text-lg font-bold text-[var(--text)]">
              Hapus Barang
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-2)]">
              Yakin ingin menghapus <strong className="text-[var(--text)]">{namaBarang}</strong>?
              Barang tidak akan tampil lagi di katalog.
            </p>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteDialog(false)}
                disabled={isDeleting}
                className="flex-1 rounded-xl border border-[var(--border)] bg-white py-2.5 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--bg)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="flex-1 rounded-xl bg-[var(--danger)] py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-65"
              >
                {isDeleting ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function EditBarangPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <EditBarangContent params={params} />
    </Suspense>
  );
}