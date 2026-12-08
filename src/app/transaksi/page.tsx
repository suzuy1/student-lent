"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Calendar,
  ChevronRight,
  MapPin,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PageLoader from "@/components/PageLoader";
import type { SessionUser } from "@/lib/session";

type TrxStatus =
  | "Menunggu Konfirmasi"
  | "Dipesan"
  | "Sedang Dipinjam"
  | "Selesai"
  | "Ditolak"
  | "Dibatalkan";

interface TransaksiRow {
  id_transaksi: number;
  id_barang: number;
  nim_peminjam: string;
  tanggal_mulai: string;
  tanggal_kembali: string;
  catatan_keperluan: string;
  status: TrxStatus;
  waktu_pengajuan: string;
  peran: "peminjam" | "pemilik";
  barang: {
    id_barang: number;
    foto: string;
    nama_barang: string;
    kategori: string;
    titik_temu: string;
    jenis_pinjam: "Gratis" | "Sewa";
    biaya_sewa: string | null;
  };
  pihak_lain: {
    nim: string;
    nama_lengkap: string;
    fakultas_prodi: string;
  };
}

function formatDateId(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00`);
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function TrxStatusBadge({ status }: { status: TrxStatus }) {
  switch (status) {
    case "Menunggu Konfirmasi":
      return (
        <span className="rounded-full bg-[var(--warning-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5A00]">
          Menunggu Konfirmasi
        </span>
      );
    case "Dipesan":
      return (
        <span className="rounded-full bg-[var(--st-dipesan-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-dipesan-text)]">
          Dipesan
        </span>
      );
    case "Sedang Dipinjam":
      return (
        <span className="rounded-full bg-[var(--st-dipinjam-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-dipinjam-text)]">
          Sedang Dipinjam
        </span>
      );
    case "Selesai":
      return (
        <span className="rounded-full bg-[var(--st-tersedia-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-tersedia-text)]">
          Selesai
        </span>
      );
    case "Ditolak":
    case "Dibatalkan":
      return (
        <span className="rounded-full bg-[var(--danger-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
          {status}
        </span>
      );
  }
}

export default function TransaksiListPage() {
  const router = useRouter();
  const [viewer, setViewer] = useState<SessionUser | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [transactions, setTransactions] = useState<TransaksiRow[]>([]);
  const [roleFilter, setRoleFilter] = useState<"semua" | "peminjam" | "pemilik">("semua");
  const [tabFilter, setTabFilter] = useState<"berlangsung" | "riwayat">("berlangsung");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadTransactions() {
      setIsLoading(true);
      try {
        const params = new URLSearchParams({
          role: roleFilter,
          tab: tabFilter,
        });
        const res = await fetch(`/api/transaksi?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const json = await res.json();
        if (active && res.ok && json.ok) {
          setViewer(json.viewer);
          setUnreadNotifications(json.unreadNotifications ?? 0);
          setTransactions(json.transactions ?? []);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadTransactions();
    return () => {
      active = false;
    };
  }, [roleFilter, tabFilter, router]);

  if (!viewer && isLoading) {
    return (
      <PageLoader
        label="Memuat Transaksi..."
        sublabel="Memeriksa status peminjaman"
      />
    );
  }

  if (!viewer) return null;

  return (
    <AppShell user={viewer} unreadNotifications={unreadNotifications}>
      <div className="mx-auto max-w-4xl">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-6">
          <h1 className="text-xl font-bold text-[var(--text)] lg:text-2xl">
            Transaksi Peminjaman
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-2)]">
            Pantau pengajuan peminjaman Anda maupun permintaan masuk pada barang milik Anda.
          </p>

          {/* Filter Tab Status & Peran */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <div className="inline-flex rounded-xl bg-[var(--bg)] p-1 text-xs">
              {[
                { label: "Berlangsung", value: "berlangsung" as const },
                { label: "Riwayat", value: "riwayat" as const },
              ].map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setTabFilter(t.value)}
                  className={`rounded-lg px-3.5 py-1.5 font-semibold transition ${
                    tabFilter === t.value
                      ? "bg-[var(--primary)] text-white shadow-2xs"
                      : "text-[var(--text-2)] hover:text-[var(--text)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl border border-[var(--border)] bg-white p-1 text-xs">
              {[
                { label: "Semua", value: "semua" as const },
                { label: "Meminjam", value: "peminjam" as const },
                { label: "Meminjamkan", value: "pemilik" as const },
              ].map((r) => (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => setRoleFilter(r.value)}
                  className={`rounded-lg px-3 py-1 font-semibold transition ${
                    roleFilter === r.value
                      ? "bg-[var(--secondary)] text-[var(--primary)]"
                      : "text-[var(--text-2)] hover:text-[var(--text)]"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Daftar Kartu Transaksi */}
        <section className="mt-5 space-y-3">
          {isLoading ? (
            [1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-28 animate-pulse rounded-2xl border border-[var(--border)] bg-white"
              />
            ))
          ) : transactions.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-6 py-14 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--secondary)] text-[var(--primary)]">
                <ArrowLeftRight className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-[var(--text)]">
                Belum ada transaksi {tabFilter === "berlangsung" ? "yang berlangsung" : "riwayat"}
              </p>
              <p className="mt-1 text-xs text-[var(--text-2)]">
                Mulai jelajahi barang di kampus atau bagikan barang yang Anda miliki.
              </p>
              <Link
                href="/eksplorasi"
                className="mt-4 inline-flex items-center rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--primary-hover)]"
              >
                Eksplorasi Barang
              </Link>
            </div>
          ) : (
            transactions.map((trx) => (
              <Link
                key={trx.id_transaksi}
                href={`/transaksi/${trx.id_transaksi}`}
                className="flex items-center justify-between gap-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 transition hover:border-[var(--primary)]/50 hover:shadow-sm"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <img
                    src={trx.barang.foto}
                    alt={trx.barang.nama_barang}
                    className="h-16 w-16 shrink-0 rounded-xl object-cover bg-[var(--secondary)]/40"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <TrxStatusBadge status={trx.status} />
                      <span className="rounded-full bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-2)]">
                        {trx.peran === "peminjam" ? "Anda Meminjam" : "Barang Anda"}
                      </span>
                    </div>

                    <h2 className="mt-1.5 truncate text-sm font-bold text-[var(--text)]">
                      {trx.barang.nama_barang}
                    </h2>

                    <p className="mt-0.5 text-xs text-[var(--text-2)]">
                      {trx.peran === "peminjam" ? "Pemilik:" : "Peminjam:"}{" "}
                      <strong className="text-[var(--text)]">
                        {trx.pihak_lain.nama_lengkap}
                      </strong>
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-2)]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[var(--primary)]" />
                        {formatDateId(trx.tanggal_mulai)} – {formatDateId(trx.tanggal_kembali)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {trx.barang.titik_temu}
                      </span>
                    </div>
                  </div>
                </div>

                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--text-2)]" />
              </Link>
            ))
          )}
        </section>
      </div>
    </AppShell>
  );
}