"use client";

import { Suspense, use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
  Star,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { APP_CONFIG } from "@/config/app.config";
import type { SessionUser } from "@/lib/session";

type TrxStatus =
  | "Menunggu Konfirmasi"
  | "Dipesan"
  | "Sedang Dipinjam"
  | "Selesai"
  | "Ditolak"
  | "Dibatalkan";

interface ReviewItem {
  id_ulasan: number;
  nim_pemberi: string;
  nim_dinilai: string;
  rating: number;
  komentar: string | null;
  waktu_ulasan: string;
}

interface DetailTransaksiPayload {
  viewer: SessionUser;
  unreadNotifications: number;
  role: "pemilik" | "peminjam";
  transaksi: {
    id_transaksi: number;
    id_barang: number;
    nim_peminjam: string;
    tanggal_mulai: string;
    tanggal_kembali: string;
    catatan_keperluan: string;
    status: TrxStatus;
    alasan_batal_tolak: string | null;
    waktu_pengajuan: string;
    batas_respons: string;
    waktu_diserahkan: string | null;
    waktu_dikembalikan: string | null;
  };
  barang: {
    id_barang: number;
    nim_pemilik: string;
    foto: string;
    nama_barang: string;
    kategori: string;
    titik_temu: string;
    jenis_pinjam: "Gratis" | "Sewa";
    biaya_sewa: string | null;
    status: string;
  };
  counterpart: {
    nim: string;
    nama_lengkap: string;
    fakultas_prodi: string;
    no_whatsapp: string | null;
    can_view_whatsapp: boolean;
  };
  reviews: {
    mine: ReviewItem | null;
    theirs: ReviewItem | null;
  };
}

function formatDateId(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00`);
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatDateTimeId(isoStr: string): string {
  return new Date(isoStr).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = phone.replace(/[^0-9]/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

function StatusBadge({ status }: { status: TrxStatus }) {
  switch (status) {
    case "Menunggu Konfirmasi":
      return (
        <span className="rounded-full bg-[var(--warning-bg)] px-3 py-1 text-xs font-semibold text-[#8A5A00]">
          Menunggu Konfirmasi
        </span>
      );
    case "Dipesan":
      return (
        <span className="rounded-full bg-[var(--st-dipesan-bg)] px-3 py-1 text-xs font-semibold text-[var(--st-dipesan-text)]">
          Dipesan
        </span>
      );
    case "Sedang Dipinjam":
      return (
        <span className="rounded-full bg-[var(--st-dipinjam-bg)] px-3 py-1 text-xs font-semibold text-[var(--st-dipinjam-text)]">
          Sedang Dipinjam
        </span>
      );
    case "Selesai":
      return (
        <span className="rounded-full bg-[var(--st-tersedia-bg)] px-3 py-1 text-xs font-semibold text-[var(--st-tersedia-text)]">
          Selesai
        </span>
      );
    case "Ditolak":
    case "Dibatalkan":
      return (
        <span className="rounded-full bg-[var(--danger-bg)] px-3 py-1 text-xs font-semibold text-[var(--danger)]">
          {status}
        </span>
      );
  }
}

function DetailTransaksiContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const isSubmitted = searchParams.get("submitted") === "1";

  const [data, setData] = useState<DetailTransaksiPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [actionSuccess, setActionSuccess] = useState<string | null>(
    isSubmitted ? APP_CONFIG.messages.transaction.submitSuccess : null
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Dialog alasan untuk Tolak / Batalkan
  const [reasonDialogMode, setReasonDialogMode] = useState<"reject" | "cancel" | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  // State Ulasan
  const [rating, setRating] = useState<number>(5);
  const [komentar, setKomentar] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const loadTransaction = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/transaksi/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (res.status === 404 || res.status === 403 || res.status === 400) {
        router.replace("/transaksi");
        return;
      }
      const json = await res.json();
      if (res.ok && json.ok) {
        setData(json);
      }
    } finally {
      setIsLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    loadTransaction();
  }, [loadTransaction]);

  async function executeAction(
    action: "approve" | "reject" | "cancel" | "handover" | "complete",
    alasan?: string
  ) {
    setActionError(null);
    setActionSuccess(null);
    setIsProcessing(true);

    try {
      const res = await fetch(`/api/transaksi/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, alasan }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (reasonDialogMode) {
          setReasonError(json.message || "Gagal memproses permintaan.");
        } else {
          setActionError(json.message || "Gagal memproses permintaan.");
        }
        return;
      }

      setReasonDialogMode(null);
      setReasonText("");
      setReasonError(null);
      setActionSuccess(json.message);
      await loadTransaction();
    } catch {
      setActionError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsProcessing(false);
    }
  }

  function handleReasonSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reasonDialogMode) return;
    const trimmed = reasonText.trim();
    if (!trimmed) {
      setReasonError(APP_CONFIG.messages.transaction.alasanRequired);
      return;
    }
    if (trimmed.length < APP_CONFIG.transaction.alasanMinLength) {
      setReasonError(APP_CONFIG.messages.transaction.alasanMinLength);
      return;
    }
    executeAction(reasonDialogMode, trimmed);
  }

  async function handleReviewSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setReviewError(null);
    setActionSuccess(null);
    setIsSubmittingReview(true);

    try {
      const res = await fetch("/api/ulasan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_transaksi: Number(id),
          rating,
          komentar: komentar.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setReviewError(json.message || "Gagal mengirim ulasan.");
        return;
      }

      setActionSuccess(json.message);
      setKomentar("");
      await loadTransaction();
    } catch {
      setReviewError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsSubmittingReview(false);
    }
  }

  if (isLoading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--text-2)]">
        Memuat Detail Transaksi...
      </div>
    );
  }

  if (!data) return null;

  const { viewer, unreadNotifications, role, transaksi, barang, counterpart, reviews } = data;
  const isOwner = role === "pemilik";

  return (
    <AppShell user={viewer} unreadNotifications={unreadNotifications}>
      <div className="mx-auto max-w-4xl">
        <div className="mb-4">
          <Link
            href="/transaksi"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Kembali ke Daftar Transaksi
          </Link>
        </div>

        {actionSuccess && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl border border-[#B7E4CE] bg-[var(--secondary)] px-3.5 py-2.5 text-xs font-semibold text-[var(--primary)]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--danger)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Kolom Kiri: Rincian Transaksi & Aksi */}
          <div className="space-y-5 lg:col-span-7">
            <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-[var(--text-2)]">
                    Transaksi #{transaksi.id_transaksi} &middot;{" "}
                    {isOwner ? "Anda sebagai Pemilik" : "Anda sebagai Peminjam"}
                  </span>
                  <h1 className="mt-0.5 text-lg font-bold text-[var(--text)]">
                    Detail Peminjaman
                  </h1>
                </div>
                <StatusBadge status={transaksi.status} />
              </div>

              {/* Info Barang */}
              <Link
                href={`/barang/${barang.id_barang}`}
                className="mt-4 flex items-center gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 transition hover:border-[var(--primary)]/50"
              >
                <img
                  src={barang.foto}
                  alt={barang.nama_barang}
                  className="h-16 w-16 shrink-0 rounded-xl object-cover bg-white"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[var(--text)]">
                    {barang.nama_barang}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-2)]">{barang.kategori}</p>
                  <p className="mt-1 text-xs font-bold text-[var(--primary)]">
                    {barang.jenis_pinjam === "Gratis" ? "Gratis" : barang.biaya_sewa}
                  </p>
                </div>
              </Link>

              {/* Jadwal & Titik Temu */}
              <div className="mt-5 space-y-3 border-t border-[var(--border)] pt-4 text-xs">
                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
                  <div>
                    <p className="font-semibold text-[var(--text)]">Jadwal Peminjaman</p>
                    <p className="mt-0.5 text-[var(--text-2)]">
                      {formatDateId(transaksi.tanggal_mulai)} s.d.{" "}
                      {formatDateId(transaksi.tanggal_kembali)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
                  <div>
                    <p className="font-semibold text-[var(--text)]">Titik Temu</p>
                    <p className="mt-0.5 text-[var(--text-2)]">{barang.titik_temu}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
                  <div>
                    <p className="font-semibold text-[var(--text)]">Riwayat Waktu</p>
                    <p className="mt-0.5 text-[var(--text-2)]">
                      Diajukan: {formatDateTimeId(transaksi.waktu_pengajuan)}
                    </p>
                    {transaksi.status === "Menunggu Konfirmasi" && (
                      <p className="mt-0.5 text-[#8A5A00]">
                        Batas respons pemilik: {formatDateTimeId(transaksi.batas_respons)}
                      </p>
                    )}
                    {transaksi.waktu_diserahkan && (
                      <p className="mt-0.5 text-[var(--text-2)]">
                        Diserahkan: {formatDateTimeId(transaksi.waktu_diserahkan)}
                      </p>
                    )}
                    {transaksi.waktu_dikembalikan && (
                      <p className="mt-0.5 text-[var(--text-2)]">
                        Dikembalikan: {formatDateTimeId(transaksi.waktu_dikembalikan)}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Catatan Keperluan */}
              <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/50 p-3.5">
                <p className="text-xs font-bold text-[var(--text)]">Catatan Keperluan</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[var(--text-2)]">
                  {transaksi.catatan_keperluan}
                </p>
              </div>

              {/* Alasan Penolakan / Pembatalan */}
              {transaksi.alasan_batal_tolak && (
                <div className="mt-4 rounded-2xl border border-[#F5C2C2] bg-[var(--danger-bg)]/60 p-3.5">
                  <p className="text-xs font-bold text-[var(--danger)]">
                    Alasan {transaksi.status}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text)]">
                    {transaksi.alasan_batal_tolak}
                  </p>
                </div>
              )}

              {/* Tombol Aksi Sesuai Status & Peran */}
              <div className="mt-6 border-t border-[var(--border)] pt-5">
                {transaksi.status === "Menunggu Konfirmasi" && isOwner && (
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => executeAction("approve")}
                      className="flex-1 rounded-xl bg-[var(--primary)] py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:opacity-65"
                    >
                      {isProcessing ? "Memproses..." : "Setujui Pengajuan"}
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => {
                        setReasonError(null);
                        setReasonText("");
                        setReasonDialogMode("reject");
                      }}
                      className="flex-1 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)]/60 py-3 text-sm font-semibold text-[var(--danger)] transition hover:bg-[var(--danger-bg)] disabled:opacity-65"
                    >
                      Tolak
                    </button>
                  </div>
                )}

                {transaksi.status === "Menunggu Konfirmasi" && !isOwner && (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--text-2)]">
                      Menunggu konfirmasi pemilik barang. Anda masih dapat membatalkan pengajuan
                      ini sebelum disetujui.
                    </p>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => {
                        setReasonError(null);
                        setReasonText("");
                        setReasonDialogMode("cancel");
                      }}
                      className="w-full rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)]/60 py-2.5 text-xs font-semibold text-[var(--danger)] transition hover:bg-[var(--danger-bg)]"
                    >
                      Batalkan Pengajuan
                    </button>
                  </div>
                )}

                {transaksi.status === "Dipesan" && isOwner && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => executeAction("handover")}
                      className="w-full rounded-xl bg-[var(--primary)] py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:opacity-65"
                    >
                      {isProcessing ? "Memproses..." : "Konfirmasi Serah Terima Barang"}
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => {
                        setReasonError(null);
                        setReasonText("");
                        setReasonDialogMode("cancel");
                      }}
                      className="w-full rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)]/50 py-2.5 text-xs font-semibold text-[var(--danger)] transition hover:bg-[var(--danger-bg)]"
                    >
                      Batalkan Transaksi
                    </button>
                  </div>
                )}

                {transaksi.status === "Dipesan" && !isOwner && (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--text-2)]">
                      Pengajuan telah disetujui! Silakan koordinasi waktu &amp; titik temu
                      dengan pemilik. Pemilik akan menekan konfirmasi serah terima saat barang
                      diserahkan.
                    </p>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => {
                        setReasonError(null);
                        setReasonText("");
                        setReasonDialogMode("cancel");
                      }}
                      className="w-full rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)]/50 py-2.5 text-xs font-semibold text-[var(--danger)] transition hover:bg-[var(--danger-bg)]"
                    >
                      Batalkan Peminjaman
                    </button>
                  </div>
                )}

                {transaksi.status === "Sedang Dipinjam" && isOwner && (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => executeAction("complete")}
                    className="w-full rounded-xl bg-[var(--primary)] py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)] disabled:opacity-65"
                  >
                    {isProcessing ? "Memproses..." : "Konfirmasi Pengembalian Barang"}
                  </button>
                )}

                {transaksi.status === "Sedang Dipinjam" && !isOwner && (
                  <p className="rounded-xl bg-[var(--st-dipinjam-bg)]/60 p-3 text-xs font-medium text-[var(--st-dipinjam-text)]">
                    Barang sedang Anda pinjam. Harap kembalikan tepat waktu di titik temu{" "}
                    <strong>{barang.titik_temu}</strong> agar pemilik dapat mengonfirmasi
                    pengembalian.
                  </p>
                )}
              </div>
            </section>

            {/* Bagian Ulasan setelah Status Selesai */}
            {transaksi.status === "Selesai" && (
              <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-6">
                <h2 className="text-base font-bold text-[var(--text)]">Ulasan Transaksi</h2>

                {reviews.mine ? (
                  <div className="mt-3 rounded-2xl border border-[#B7E4CE] bg-[var(--secondary)]/45 p-4">
                    <p className="text-xs font-bold text-[var(--primary)]">
                      Ulasan Anda untuk {counterpart.nama_lengkap}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-4 w-4 ${
                            s <= reviews.mine!.rating
                              ? "fill-[#F5A623] text-[#F5A623]"
                              : "text-[var(--border)]"
                          }`}
                        />
                      ))}
                    </div>
                    {reviews.mine.komentar && (
                      <p className="mt-2 text-xs text-[var(--text)]">{reviews.mine.komentar}</p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleReviewSubmit} className="mt-3 space-y-3">
                    <p className="text-xs text-[var(--text-2)]">
                      Bagikan pengalaman Anda bertransaksi dengan{" "}
                      <strong className="text-[var(--text)]">{counterpart.nama_lengkap}</strong>.
                    </p>

                    {reviewError && (
                      <p className="text-xs font-medium text-[var(--danger)]">{reviewError}</p>
                    )}

                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((starValue) => (
                        <button
                          key={starValue}
                          type="button"
                          onClick={() => setRating(starValue)}
                          aria-label={`Beri ${starValue} bintang`}
                          className="rounded-lg p-1 transition hover:scale-110"
                        >
                          <Star
                            className={`h-6 w-6 ${
                              starValue <= rating
                                ? "fill-[#F5A623] text-[#F5A623]"
                                : "text-[var(--border)]"
                            }`}
                          />
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={3}
                      maxLength={300}
                      value={komentar}
                      onChange={(e) => setKomentar(e.target.value)}
                      placeholder="Tulis komentar singkat (opsional)..."
                      className="w-full resize-none rounded-xl border border-[var(--border)] bg-white p-3 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)]"
                    />

                    <button
                      type="submit"
                      disabled={isSubmittingReview}
                      className="rounded-xl bg-[var(--primary)] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-65"
                    >
                      {isSubmittingReview ? "Mengirim..." : "Kirim Ulasan"}
                    </button>
                  </form>
                )}

                {reviews.theirs && (
                  <div className="mt-4 rounded-2xl border border-[var(--border)] bg-white p-4">
                    <p className="text-xs font-bold text-[var(--text)]">
                      Ulasan dari {counterpart.nama_lengkap}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-4 w-4 ${
                            s <= reviews.theirs!.rating
                              ? "fill-[#F5A623] text-[#F5A623]"
                              : "text-[var(--border)]"
                          }`}
                        />
                      ))}
                    </div>
                    {reviews.theirs.komentar && (
                      <p className="mt-2 text-xs text-[var(--text-2)]">
                        {reviews.theirs.komentar}
                      </p>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Kolom Kanan: Kartu Pihak Lain & Kontak */}
          <aside className="lg:col-span-5">
            <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-2)]">
                {isOwner ? "Peminjam" : "Pemilik Barang"}
              </h2>

              <Link
                href={`/mahasiswa/${counterpart.nim}`}
                className="mt-3 block rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-4 transition hover:border-[var(--primary)]/50"
              >
                <p className="text-sm font-bold text-[var(--text)]">
                  {counterpart.nama_lengkap}
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-2)]">
                  NIM {counterpart.nim} &middot; {counterpart.fakultas_prodi}
                </p>
              </Link>

              {/* Kontak WhatsApp & Pesan Internal */}
              <div className="mt-4 space-y-2.5">
                {counterpart.can_view_whatsapp && counterpart.no_whatsapp ? (
                  <a
                    href={buildWhatsAppUrl(
                      counterpart.no_whatsapp,
                      `Halo ${counterpart.nama_lengkap}, saya ${viewer.nama_lengkap} terkait transaksi peminjaman "${barang.nama_barang}" di Student Lend.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E8E5A] py-3 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
                  >
                    <Phone className="h-4 w-4" />
                    Hubungi WhatsApp ({counterpart.no_whatsapp})
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/70 p-3 text-xs text-[var(--text-2)]">
                    Nomor WhatsApp terbuka otomatis setelah pengajuan disetujui (status{" "}
                    <strong>Dipesan</strong> atau <strong>Sedang Dipinjam</strong>).
                  </div>
                )}

                <Link
                  href={`/pesan?barang=${barang.id_barang}&to=${counterpart.nim}`}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--primary)] bg-white py-2.5 text-xs font-semibold text-[var(--primary)] transition hover:bg-[var(--secondary)]/40"
                >
                  <MessageCircle className="h-4 w-4" />
                  Kirim Pesan di Aplikasi
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Dialog Alasan Tolak / Batalkan */}
      {reasonDialogMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reason-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] p-4"
        >
          <form
            onSubmit={handleReasonSubmit}
            className="w-full max-w-md rounded-3xl bg-[var(--surface)] p-6 shadow-xl"
          >
            <h2 id="reason-dialog-title" className="text-lg font-bold text-[var(--text)]">
              {reasonDialogMode === "reject" ? "Tolak Pengajuan" : "Batalkan Transaksi"}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-2)]">
              {reasonDialogMode === "reject"
                ? "Alasan penolakan akan dikirim kepada Peminjam."
                : "Alasan pembatalan akan dikirim kepada pihak lain."}
            </p>

            <div className="mt-4">
              <label
                htmlFor="reason-textarea"
                className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
              >
                {reasonDialogMode === "reject" ? "Alasan Penolakan" : "Alasan Pembatalan"}
              </label>
              <textarea
                id="reason-textarea"
                rows={3}
                maxLength={APP_CONFIG.transaction.alasanMaxLength}
                value={reasonText}
                onChange={(e) => {
                  setReasonText(e.target.value);
                  if (reasonError) setReasonError(null);
                }}
                placeholder={
                  reasonDialogMode === "reject"
                    ? `Tulis alasan penolakan (${APP_CONFIG.transaction.alasanMinLength}–${APP_CONFIG.transaction.alasanMaxLength} karakter)`
                    : `Tulis alasan pembatalan (${APP_CONFIG.transaction.alasanMinLength}–${APP_CONFIG.transaction.alasanMaxLength} karakter)`
                }
                className="w-full resize-none rounded-xl border border-[var(--border)] bg-white p-3 text-sm text-[var(--text)] outline-none transition placeholder:text-[var(--text-2)]/70 focus:border-[var(--primary)]"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                {reasonError ? (
                  <p className="text-xs font-medium text-[var(--danger)]">{reasonError}</p>
                ) : (
                  <span />
                )}
                <span className="text-[11px] text-[var(--text-2)]">
                  {reasonText.length}/{APP_CONFIG.transaction.alasanMaxLength}
                </span>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setReasonDialogMode(null)}
                className="flex-1 rounded-xl border border-[var(--primary)] bg-white py-2.5 text-sm font-semibold text-[var(--primary)] transition hover:bg-[var(--secondary)]/40"
              >
                Kembali
              </button>
              <button
                type="submit"
                disabled={isProcessing}
                className="flex-1 rounded-xl bg-[var(--danger)] py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-65"
              >
                {isProcessing
                  ? "Menyimpan..."
                  : reasonDialogMode === "reject"
                    ? "Tolak"
                    : "Batalkan"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}

export default function DetailTransaksiPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <DetailTransaksiContent params={params} />
    </Suspense>
  );
}