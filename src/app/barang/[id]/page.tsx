"use client";

import { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Edit3,
  MapPin,
  MessageCircle,
  Package,
  Star,
  Tag,
  Trash2,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { APP_CONFIG } from "@/config/app.config";
import type { SessionUser } from "@/lib/session";

interface DetailBarangPayload {
  viewer: SessionUser;
  isOwner: boolean;
  barang: {
    id_barang: number;
    nim_pemilik: string;
    foto: string;
    nama_barang: string;
    kategori: string;
    deskripsi_kondisi: string;
    titik_temu: string;
    jenis_pinjam: "Gratis" | "Sewa";
    biaya_sewa: string | null;
    status: "Tersedia" | "Dipesan" | "Sedang Dipinjam";
    tampil_di_katalog: boolean;
    dibuat_pada: string;
  };
  owner: {
    nim: string;
    nama_lengkap: string;
    fakultas_prodi: string;
    avg_rating: number | null;
    total_ulasan: number;
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MHS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function BarangDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();

  const isCreated = searchParams.get("created") === "1";
  const isUpdated = searchParams.get("updated") === "1";

  const [data, setData] = useState<DetailBarangPayload | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadDetail() {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/barang/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (res.status === 404 || res.status === 400) {
          if (active) setNotFound(true);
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
    loadDetail();
    return () => {
      active = false;
    };
  }, [id, router]);

  if (isLoading && !data && !notFound) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--text-2)]">
        Memuat Detail Barang...
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--secondary)] text-[var(--primary)]">
          <Package className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[var(--text)]">Barang tidak ditemukan</h1>
        <p className="mt-1 text-xs text-[var(--text-2)]">
          Barang mungkin sudah dihapus atau tautan tidak valid.
        </p>
        <Link
          href="/beranda"
          className="mt-5 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-xs font-semibold text-white"
        >
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  if (!data) return null;

  const { viewer, isOwner, barang, owner } = data;
  const isAvailable = barang.status === "Tersedia" && barang.tampil_di_katalog;

  function renderStatusBadge() {
    if (!barang.tampil_di_katalog && barang.status === "Tersedia") {
      return (
        <span className="rounded-full bg-[#E8ECEA] px-3 py-1 text-xs font-semibold text-[#52605A]">
          Disembunyikan
        </span>
      );
    }
    if (barang.status === "Dipesan") {
      return (
        <span className="rounded-full bg-[var(--st-dipesan-bg)] px-3 py-1 text-xs font-semibold text-[var(--st-dipesan-text)]">
          Dipesan
        </span>
      );
    }
    if (barang.status === "Sedang Dipinjam") {
      return (
        <span className="rounded-full bg-[var(--st-dipinjam-bg)] px-3 py-1 text-xs font-semibold text-[var(--st-dipinjam-text)]">
          Sedang Dipinjam
        </span>
      );
    }
    return (
      <span className="rounded-full bg-[var(--st-tersedia-bg)] px-3 py-1 text-xs font-semibold text-[var(--st-tersedia-text)]">
        Tersedia
      </span>
    );
  }

  return (
    <AppShell user={viewer}>
      <div className="mx-auto max-w-5xl">
        <div className="mb-4">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            <ChevronLeft className="h-4 w-4" />
            Kembali
          </button>
        </div>

        {/* Banner Sukses Tambah / Ubah Barang */}
        {(isCreated || isUpdated) && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl border border-[#B7E4CE] bg-[var(--secondary)] px-3.5 py-2.5 text-xs font-semibold text-[var(--primary)]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {isCreated
                ? APP_CONFIG.messages.catalog.addSuccess
                : APP_CONFIG.messages.catalog.updateSuccess}
            </span>
          </div>
        )}

        {/* Banner Barang Tidak Tersedia untuk Peminjam */}
        {!isOwner && !isAvailable && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-xl border border-[#F3D89E] bg-[var(--warning-bg)] px-3.5 py-2.5 text-xs font-semibold text-[#8A5A00]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{APP_CONFIG.messages.catalog.unavailable}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:grid-cols-12 lg:gap-8 lg:p-8">
          {/* Kolom Kiri: Foto Barang */}
          <div className="lg:col-span-5">
            <div className="aspect-square w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg)]">
              <img
                src={barang.foto}
                alt={barang.nama_barang}
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          {/* Kolom Kanan: Informasi Barang, Pemilik & Aksi */}
          <div className="flex flex-col justify-between lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {renderStatusBadge()}
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg)] px-3 py-1 text-xs font-semibold text-[var(--text-2)]">
                  <Tag className="h-3.5 w-3.5" />
                  {barang.kategori}
                </span>
              </div>

              <h1 className="mt-3 text-2xl font-bold text-[var(--text)]">
                {barang.nama_barang}
              </h1>

              <p className="mt-2 text-lg font-bold text-[var(--primary)]">
                {barang.jenis_pinjam === "Gratis" ? "Gratis" : barang.biaya_sewa}
              </p>

              <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[var(--text-2)]">
                <MapPin className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                <span>Titik temu: {barang.titik_temu}</span>
              </div>

              <div className="mt-5 border-t border-[var(--border)] pt-4">
                <h2 className="text-sm font-bold text-[var(--text)]">Deskripsi Kondisi Fisik</h2>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[var(--text-2)]">
                  {barang.deskripsi_kondisi}
                </p>
              </div>

              {/* Kartu Informasi Pemilik */}
              <div className="mt-6 border-t border-[var(--border)] pt-4">
                <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-2)]">
                  Pemilik Barang
                </h2>
                <Link
                  href={isOwner ? "/profil" : `/mahasiswa/${owner.nim}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 transition hover:border-[var(--primary)]/50"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--secondary)] text-sm font-bold text-[var(--primary)]">
                      {getInitials(owner.nama_lengkap)}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[var(--text)]">
                        {owner.nama_lengkap} {isOwner ? "(Anda)" : ""}
                      </p>
                      <p className="text-xs text-[var(--text-2)]">{owner.fakultas_prodi}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[var(--text)] shadow-2xs">
                    <Star
                      className={`h-3.5 w-3.5 ${
                        owner.avg_rating !== null
                          ? "fill-[#F5A623] text-[#F5A623]"
                          : "text-[var(--text-2)]/50"
                      }`}
                    />
                    <span>
                      {owner.avg_rating !== null
                        ? `${owner.avg_rating} (${owner.total_ulasan})`
                        : "Baru"}
                    </span>
                  </div>
                </Link>
              </div>
            </div>

            {/* Tombol Aksi Sesuai Peran */}
            <div className="mt-7 border-t border-[var(--border)] pt-5">
              {isOwner ? (
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    href={`/barang/${barang.id_barang}/edit`}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--primary)] bg-white py-3 text-sm font-semibold text-[var(--primary)] transition hover:bg-[var(--secondary)]/40"
                  >
                    <Edit3 className="h-4 w-4" />
                    Ubah Barang
                  </Link>
                  <Link
                    href={`/barang/${barang.id_barang}/edit?action=delete`}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#F5C2C2] bg-[var(--danger-bg)]/50 py-3 text-sm font-semibold text-[var(--danger)] transition hover:bg-[var(--danger-bg)]"
                  >
                    <Trash2 className="h-4 w-4" />
                    Hapus Barang
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    href={`/pesan?barang=${barang.id_barang}&to=${owner.nim}`}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--primary)] bg-white py-3 text-sm font-semibold text-[var(--primary)] transition hover:bg-[var(--secondary)]/40"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Tanya Pemilik
                  </Link>

                  {isAvailable ? (
                    <Link
                      href={`/barang/${barang.id_barang}/ajukan`}
                      className="inline-flex flex-1 items-center justify-center rounded-xl bg-[var(--primary)] py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)]"
                    >
                      Ajukan Pinjam
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="flex-1 cursor-not-allowed rounded-xl bg-[var(--border)] py-3 text-sm font-semibold text-[var(--text-2)]"
                    >
                      Tidak Tersedia
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function BarangDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <BarangDetailContent params={params} />
    </Suspense>
  );
}