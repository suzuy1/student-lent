"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ChevronLeft, Info } from "lucide-react";
import AppShell from "@/components/AppShell";
import { APP_CONFIG } from "@/config/app.config";
import type { SessionUser } from "@/lib/session";
import type { AjukanPinjamFieldErrors } from "@/app/api/transaksi/route";

interface BarangSummary {
  id_barang: number;
  nim_pemilik: string;
  foto: string;
  nama_barang: string;
  kategori: string;
  titik_temu: string;
  jenis_pinjam: "Gratis" | "Sewa";
  biaya_sewa: string | null;
  status: string;
  tampil_di_katalog: boolean;
}

function getTodayLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function AjukanPinjamContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { transaction, messages } = APP_CONFIG;
  const today = getTodayLocal();

  const [viewer, setViewer] = useState<SessionUser | null>(null);
  const [barang, setBarang] = useState<BarangSummary | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const [tanggalMulai, setTanggalMulai] = useState(today);
  const [tanggalKembali, setTanggalKembali] = useState(today);
  const [catatanKeperluan, setCatatanKeperluan] = useState("");

  const [fieldErrors, setFieldErrors] = useState<AjukanPinjamFieldErrors>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        const res = await fetch(`/api/barang/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (res.status === 404 || res.status === 400) {
          router.replace("/eksplorasi");
          return;
        }
        const json = await res.json();
        if (active && res.ok && json.ok) {
          if (json.isOwner) {
            router.replace(`/barang/${encodeURIComponent(id)}`);
            return;
          }
          setViewer(json.viewer);
          setBarang(json.barang);
          setOwnerName(json.owner?.nama_lengkap ?? "");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadData();
    return () => {
      active = false;
    };
  }, [id, router]);

  const durationDays = (() => {
    if (!tanggalMulai || !tanggalKembali || tanggalKembali < tanggalMulai) return null;
    const startMs = new Date(`${tanggalMulai}T00:00:00Z`).getTime();
    const endMs = new Date(`${tanggalKembali}T00:00:00Z`).getTime();
    return Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1;
  })();

  function validateClient(): AjukanPinjamFieldErrors {
    const errors: AjukanPinjamFieldErrors = {};

    if (!tanggalMulai) {
      errors.tanggal_mulai = messages.transaction.tanggalMulaiRequired;
    } else if (tanggalMulai < today) {
      errors.tanggal_mulai = messages.transaction.tanggalMulaiPast;
    }

    if (!tanggalKembali) {
      errors.tanggal_kembali = messages.transaction.tanggalKembaliRequired;
    } else if (tanggalMulai && tanggalKembali < tanggalMulai) {
      errors.tanggal_kembali = messages.transaction.tanggalKembaliBeforeMulai;
    } else if (durationDays !== null && durationDays > transaction.maxBorrowDays) {
      errors.tanggal_kembali = messages.transaction.maxDurationExceeded;
    }

    const trimmed = catatanKeperluan.trim();
    if (!trimmed) {
      errors.catatan_keperluan = messages.transaction.catatanRequired;
    } else if (trimmed.length < transaction.catatanMinLength) {
      errors.catatan_keperluan = messages.transaction.catatanMinLength;
    } else if (trimmed.length > transaction.catatanMaxLength) {
      errors.catatan_keperluan = messages.transaction.catatanMaxLength;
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
      const res = await fetch("/api/transaksi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_barang: Number(id),
          tanggal_mulai: tanggalMulai,
          tanggal_kembali: tanggalKembali,
          catatan_keperluan: catatanKeperluan.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        if (data.message) setGlobalError(data.message);
        return;
      }

      router.push(data.redirectTo || `/transaksi/${data.id_transaksi}?submitted=1`);
      router.refresh();
    } catch {
      setGlobalError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading && !viewer) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--text-2)]">
        Memuat Formulir Pengajuan...
      </div>
    );
  }

  if (!viewer || !barang) return null;

  const isAvailable = barang.status === "Tersedia" && barang.tampil_di_katalog;

  const inputClass = (hasError?: boolean) =>
    `w-full rounded-xl border px-3.5 py-3 text-sm text-[var(--text)] outline-none transition placeholder:text-[var(--text-2)]/60 ${
      hasError
        ? "border-[var(--danger)] bg-[var(--danger-bg)]/40 focus:border-[var(--danger)]"
        : "border-[var(--border)] bg-white focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
    }`;

  return (
    <AppShell user={viewer}>
      <div className="mx-auto max-w-4xl">
        <div className="mb-3">
          <Link
            href={`/barang/${encodeURIComponent(id)}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Kembali ke Detail Barang
          </Link>
        </div>

        <h1 className="mb-5 text-2xl font-bold text-[var(--text)]">Ajukan Pinjam</h1>

        {/* 2 Kartu Terpisah Berdampingan (Sesuai Mockup W4.01) */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Kartu Kiri: Ringkasan Barang */}
          <aside className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm lg:col-span-4">
            <div className="aspect-square w-full overflow-hidden rounded-2xl bg-[var(--secondary)]/60">
              <img
                src={barang.foto}
                alt={barang.nama_barang}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="mt-4">
              <h2 className="text-sm font-bold text-[var(--text)]">{barang.nama_barang}</h2>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-[var(--st-tersedia-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-tersedia-text)]">
                  {barang.status}
                </span>
                <span className="rounded-full bg-[var(--secondary)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
                  {barang.jenis_pinjam === "Gratis" ? "Gratis" : barang.biaya_sewa}
                </span>
              </div>

              <p className="mt-2.5 text-xs text-[var(--text-2)]">
                Pemilik: <span className="font-medium text-[var(--text)]">{ownerName}</span>
              </p>
            </div>
          </aside>

          {/* Kartu Kanan: Formulir Pengajuan */}
          <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:col-span-8 lg:p-6">
            {globalError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)] px-3.5 py-3 text-xs font-medium text-[var(--danger)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{globalError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Tanggal Mulai */}
                <div>
                  <label
                    htmlFor="tanggal_mulai"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                  >
                    Tanggal Mulai
                  </label>
                  <input
                    id="tanggal_mulai"
                    type="date"
                    min={today}
                    value={tanggalMulai}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTanggalMulai(val);
                      if (tanggalKembali && val > tanggalKembali) {
                        setTanggalKembali(val);
                      }
                      if (fieldErrors.tanggal_mulai) {
                        setFieldErrors((prev) => ({ ...prev, tanggal_mulai: undefined }));
                      }
                    }}
                    className={inputClass(Boolean(fieldErrors.tanggal_mulai))}
                  />
                  {fieldErrors.tanggal_mulai && (
                    <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                      {fieldErrors.tanggal_mulai}
                    </p>
                  )}
                </div>

                {/* Tanggal Kembali */}
                <div>
                  <label
                    htmlFor="tanggal_kembali"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                  >
                    Tanggal Kembali
                  </label>
                  <input
                    id="tanggal_kembali"
                    type="date"
                    min={tanggalMulai || today}
                    value={tanggalKembali}
                    onChange={(e) => {
                      setTanggalKembali(e.target.value);
                      if (fieldErrors.tanggal_kembali) {
                        setFieldErrors((prev) => ({ ...prev, tanggal_kembali: undefined }));
                      }
                    }}
                    className={inputClass(Boolean(fieldErrors.tanggal_kembali))}
                  />
                  {fieldErrors.tanggal_kembali && (
                    <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                      {fieldErrors.tanggal_kembali}
                    </p>
                  )}
                </div>
              </div>

              {/* Catatan Keperluan */}
              <div>
                <label
                  htmlFor="catatan_keperluan"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                >
                  Catatan Keperluan
                </label>
                <textarea
                  id="catatan_keperluan"
                  rows={4}
                  maxLength={transaction.catatanMaxLength}
                  placeholder="Contoh: Untuk ujian Kalkulus minggu ini"
                  value={catatanKeperluan}
                  onChange={(e) => {
                    setCatatanKeperluan(e.target.value);
                    if (fieldErrors.catatan_keperluan) {
                      setFieldErrors((prev) => ({ ...prev, catatan_keperluan: undefined }));
                    }
                  }}
                  className={`${inputClass(Boolean(fieldErrors.catatan_keperluan))} resize-none`}
                />
                <div className="mt-1 flex items-center justify-between gap-2">
                  {fieldErrors.catatan_keperluan ? (
                    <p className="text-xs font-medium text-[var(--danger)]">
                      {fieldErrors.catatan_keperluan}
                    </p>
                  ) : (
                    <span />
                  )}
                  <span className="text-[11px] text-[var(--text-2)]">
                    {catatanKeperluan.length}/{transaction.catatanMaxLength}
                  </span>
                </div>
              </div>

              {/* Info Box Hijau */}
              <div className="flex items-start gap-2 rounded-xl bg-[var(--secondary)]/70 px-3.5 py-2.5 text-xs font-medium text-[var(--primary)]">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Pembayaran sewa, jam, dan lokasi Titik Temu disepakati langsung lewat Chat.
                </span>
              </div>

              {/* Tombol Aksi */}
              <div className="flex items-center justify-end gap-3 pt-1">
                <Link
                  href={`/barang/${encodeURIComponent(id)}`}
                  className="rounded-xl border border-[var(--border)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--bg)]"
                >
                  Batal
                </Link>
                <button
                  type="submit"
                  disabled={isSubmitting || !isAvailable}
                  className="rounded-xl bg-[var(--primary)] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {isSubmitting ? "Mengirim..." : "Ajukan Pinjam"}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </AppShell>
  );
}

export default function AjukanPinjamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <AjukanPinjamContent params={params} />
    </Suspense>
  );
}