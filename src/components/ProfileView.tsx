"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Star,
  Pencil,
  LogOut,
  Edit3,
  Trash2,
  Package,
  MessageSquareQuote,
  Info,
  CheckCircle2,
  ChevronLeft,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import type { SessionUser } from "@/lib/session";

interface BarangProfil {
  id_barang: number;
  nim_pemilik: string;
  foto: string;
  nama_barang: string;
  kategori: string;
  jenis_pinjam: "Gratis" | "Sewa";
  biaya_sewa: string | null;
  status: "Tersedia" | "Dipesan" | "Sedang Dipinjam";
  tampil_di_katalog: boolean;
}

interface UlasanItem {
  id_ulasan: number;
  nim_pemberi: string;
  nama_pemberi: string;
  rating: number;
  komentar: string | null;
  waktu_ulasan: string;
}

interface ProfilePayload {
  viewer: SessionUser;
  isOwnProfile: boolean;
  profile: {
    nim: string;
    nama_lengkap: string;
    fakultas_prodi: string;
    no_whatsapp: string | null;
    can_view_whatsapp: boolean;
    avg_rating: number | null;
    total_ulasan: number;
  };
  barang: BarangProfil[];
  ulasan: UlasanItem[];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MHS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Hari ini";
  if (diffDays === 1) return "1 hari lalu";
  if (diffDays < 7) return `${diffDays} hari lalu`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks === 1) return "1 minggu lalu";
  return `${diffWeeks} minggu lalu`;
}

function BarangBadge({ item }: { item: BarangProfil }) {
  if (!item.tampil_di_katalog && item.status === "Tersedia") {
    return (
      <span className="rounded-full bg-[#E8ECEA] px-2.5 py-0.5 text-[11px] font-semibold text-[#52605A]">
        Disembunyikan
      </span>
    );
  }
  if (item.status === "Dipesan") {
    return (
      <span className="rounded-full bg-[var(--st-dipesan-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-dipesan-text)]">
        Dipesan
      </span>
    );
  }
  if (item.status === "Sedang Dipinjam") {
    return (
      <span className="rounded-full bg-[var(--st-dipinjam-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-dipinjam-text)]">
        Sedang Dipinjam
      </span>
    );
  }
  return (
    <span className="rounded-full bg-[var(--st-tersedia-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-tersedia-text)]">
      Tersedia
    </span>
  );
}

export default function ProfileView({ targetNim }: { targetNim?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const updatedBanner = searchParams.get("updated") === "1";

  const [data, setData] = useState<ProfilePayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      setIsLoading(true);
      try {
        const query = targetNim ? `?nim=${encodeURIComponent(targetNim)}` : "";
        const res = await fetch(`/api/profil${query}`, { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const json = await res.json();
        if (active && res.ok && json.ok) {
          setData(json);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadProfile();
    return () => {
      active = false;
    };
  }, [router, targetNim]);

  async function handleLogoutConfirm() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
      setShowLogoutDialog(false);
    }
  }

  if (isLoading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--text-2)]">
        Memuat Profil...
      </div>
    );
  }

  if (!data) return null;

  const { viewer, isOwnProfile, profile, barang, ulasan } = data;
  const initials = getInitials(profile.nama_lengkap);

  return (
    <AppShell user={viewer}>
      {!isOwnProfile && (
        <div className="mb-4">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Kembali ke Detail Barang
          </button>
        </div>
      )}

      {updatedBanner && isOwnProfile && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-[#B7E4CE] bg-[var(--secondary)] px-3.5 py-2.5 text-xs font-semibold text-[var(--primary)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Profil berhasil diperbarui</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Kartu Identitas Mahasiswa */}
        <aside className="lg:col-span-4">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[var(--secondary)] text-2xl font-bold text-[var(--primary)]">
              {initials}
            </div>

            <h1 className="mt-3.5 text-xl font-bold text-[var(--text)]">
              {profile.nama_lengkap}
            </h1>
            <p className="mt-0.5 text-xs font-medium text-[var(--text-2)]">
              NIM {profile.nim}
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-2)]">{profile.fakultas_prodi}</p>

            {/* Reputasi Bintang */}
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg)] px-3 py-1 text-xs font-semibold text-[var(--text)]">
              <Star
                className={`h-4 w-4 ${
                  profile.avg_rating !== null
                    ? "fill-[#F5A623] text-[#F5A623]"
                    : "text-[var(--text-2)]/50"
                }`}
              />
              {profile.avg_rating !== null ? (
                <span>
                  {profile.avg_rating} ({profile.total_ulasan} ulasan)
                </span>
              ) : (
                <span className="text-[var(--text-2)]">Belum ada ulasan</span>
              )}
            </div>

            {/* Info / Visibilitas Nomor WhatsApp (NFR-SEC-04) */}
            {!isOwnProfile && (
              <div className="mt-4">
                {profile.can_view_whatsapp && profile.no_whatsapp ? (
                  <div className="rounded-2xl border border-[#B7E4CE] bg-[var(--secondary)]/60 p-3 text-xs font-semibold text-[var(--primary)]">
                    WhatsApp Aktif: {profile.no_whatsapp}
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-2xl border border-[#F3D89E] bg-[var(--warning-bg)] p-3 text-left text-xs text-[#8A5A00]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Nomor WhatsApp hanya terlihat saat ada transaksi Dipesan atau Sedang Dipinjam.
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Tombol Aksi Profil Milik Sendiri */}
            {isOwnProfile && (
              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row lg:flex-col">
                <Link
                  href="/profil/edit"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--primary)] bg-white px-4 py-2.5 text-xs font-semibold text-[var(--primary)] transition hover:bg-[var(--secondary)]/40"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Profil
                </Link>
                <button
                  type="button"
                  onClick={() => setShowLogoutDialog(true)}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)]/50 px-4 py-2.5 text-xs font-semibold text-[var(--danger)] transition hover:bg-[var(--danger-bg)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Keluar
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Kolom Kanan: Daftar Barang & Ulasan Diterima */}
        <div className="space-y-6 lg:col-span-8">
          {/* Barang Saya / Barang Tersedia */}
          <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text)]">
                {isOwnProfile ? `Barang Saya (${barang.length})` : "Barang Tersedia"}
              </h2>
              {isOwnProfile && (
                <Link
                  href="/barang/tambah"
                  className="text-xs font-semibold text-[var(--primary)] hover:underline"
                >
                  + Tambah Barang
                </Link>
              )}
            </div>

            {barang.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg)]/60 px-4 py-8 text-center">
                <Package className="mx-auto mb-2 h-6 w-6 text-[var(--text-2)]" />
                <p className="text-xs font-semibold text-[var(--text-2)]">
                  Belum ada barang yang diunggah
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {barang.map((item) => (
                  <div
                    key={item.id_barang}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-white p-3 transition hover:border-[var(--primary)]/40"
                  >
                    <Link
                      href={`/barang/${item.id_barang}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <img
                        src={item.foto}
                        alt={item.nama_barang}
                        className="h-14 w-14 shrink-0 rounded-xl object-cover bg-[var(--secondary)]/50"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--text)]">
                          {item.nama_barang}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <BarangBadge item={item} />
                          <span className="text-xs font-semibold text-[var(--primary)]">
                            {item.jenis_pinjam === "Gratis" ? "Gratis" : item.biaya_sewa}
                          </span>
                        </div>
                      </div>
                    </Link>

                    {isOwnProfile && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Link
                          href={`/barang/${item.id_barang}/edit`}
                          aria-label={`Ubah ${item.nama_barang}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Ubah</span>
                        </Link>
                        <Link
                          href={`/barang/${item.id_barang}/edit?action=delete`}
                          aria-label={`Hapus ${item.nama_barang}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)]/50 px-2.5 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Hapus</span>
                        </Link>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Ulasan Diterima */}
          <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-6">
            <h2 className="mb-4 text-base font-bold text-[var(--text)]">Ulasan Diterima</h2>

            {ulasan.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg)]/60 px-4 py-8 text-center">
                <MessageSquareQuote className="mx-auto mb-2 h-6 w-6 text-[var(--text-2)]" />
                <p className="text-xs font-semibold text-[var(--text-2)]">Belum ada ulasan</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {ulasan.map((rev) => (
                  <div
                    key={rev.id_ulasan}
                    className="rounded-2xl border border-[var(--border)] bg-white p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--secondary)] text-xs font-bold text-[var(--primary)]">
                          {getInitials(rev.nama_pemberi)}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-[var(--text)]">
                            {rev.nama_pemberi}
                          </p>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((starNum) => (
                              <Star
                                key={starNum}
                                className={`h-3 w-3 ${
                                  starNum <= rev.rating
                                    ? "fill-[#F5A623] text-[#F5A623]"
                                    : "text-[var(--border)]"
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] text-[var(--text-2)]">
                        {formatRelativeTime(rev.waktu_ulasan)}
                      </span>
                    </div>

                    {rev.komentar && (
                      <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-2)]">
                        {rev.komentar}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Dialog Konfirmasi Keluar */}
      {showLogoutDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-6 shadow-xl">
            <h2 id="logout-dialog-title" className="text-lg font-bold text-[var(--text)]">
              Keluar
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-2)]">Yakin ingin keluar?</p>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowLogoutDialog(false)}
                disabled={isLoggingOut}
                className="flex-1 rounded-xl border border-[var(--primary)] bg-white py-2.5 text-sm font-semibold text-[var(--primary)] transition hover:bg-[var(--secondary)]/30"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleLogoutConfirm}
                disabled={isLoggingOut}
                className="flex-1 rounded-xl bg-[var(--danger)] py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-65"
              >
                {isLoggingOut ? "Keluar..." : "Keluar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}