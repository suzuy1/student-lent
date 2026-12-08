"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  MapPin,
  PackageSearch,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PageLoader from "@/components/PageLoader";
import { APP_CONFIG } from "@/config/app.config";
import type { SessionUser } from "@/lib/session";

interface CatalogBarangItem {
  id_barang: number;
  nim_pemilik: string;
  foto: string;
  nama_barang: string;
  kategori: string;
  titik_temu: string;
  jenis_pinjam: "Gratis" | "Sewa";
  biaya_sewa: string | null;
  status: "Tersedia" | "Dipesan" | "Sedang Dipinjam";
  pemilik_nama: string;
  pemilik_prodi: string;
}

interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

function StatusPill({ status }: { status: CatalogBarangItem["status"] }) {
  if (status === "Dipesan") {
    return (
      <span className="rounded-full bg-[var(--st-dipesan-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-dipesan-text)]">
        Dipesan
      </span>
    );
  }
  if (status === "Sedang Dipinjam") {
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

function EksplorasiContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { catalog, messages } = APP_CONFIG;

  const initialQ = searchParams.get("q") ?? "";
  const initialKategori = searchParams.get("kategori") ?? "";
  const initialJenis = searchParams.get("jenis") ?? "";
  const initialStatus = searchParams.get("status") ?? "Tersedia";
  const initialSort = searchParams.get("sort") ?? "terbaru";
  const initialPage = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [viewer, setViewer] = useState<SessionUser | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [searchInput, setSearchInput] = useState(initialQ);
  const [appliedQ, setAppliedQ] = useState(initialQ);
  const [kategori, setKategori] = useState(initialKategori);
  const [jenisPinjam, setJenisPinjam] = useState(initialJenis);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [sortBy, setSortBy] = useState(initialSort);
  const [page, setPage] = useState(initialPage);

  const [items, setItems] = useState<CatalogBarangItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: catalog.pageSize,
    totalItems: 0,
    totalPages: 1,
  });
  const [isLoading, setIsLoading] = useState(true);

  const syncUrlParams = useCallback(
    (next: {
      q: string;
      kategori: string;
      jenis: string;
      status: string;
      sort: string;
      page: number;
    }) => {
      const params = new URLSearchParams();
      if (next.q) params.set("q", next.q);
      if (next.kategori) params.set("kategori", next.kategori);
      if (next.jenis) params.set("jenis", next.jenis);
      if (next.status && next.status !== "Tersedia") params.set("status", next.status);
      if (next.sort && next.sort !== "terbaru") params.set("sort", next.sort);
      if (next.page > 1) params.set("page", String(next.page));

      const queryString = params.toString();
      router.replace(`/eksplorasi${queryString ? `?${queryString}` : ""}`, {
        scroll: false,
      });
    },
    [router]
  );

  useEffect(() => {
    let active = true;
    async function fetchCatalog() {
      setIsLoading(true);
      try {
        const apiParams = new URLSearchParams();
        if (appliedQ) apiParams.set("q", appliedQ);
        if (kategori) apiParams.set("kategori", kategori);
        if (jenisPinjam) apiParams.set("jenis_pinjam", jenisPinjam);
        if (statusFilter) apiParams.set("status", statusFilter);
        if (sortBy) apiParams.set("sort", sortBy);
        apiParams.set("page", String(page));

        const res = await fetch(`/api/barang?${apiParams.toString()}`, {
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
          setItems(json.items ?? []);
          if (json.pagination) setPagination(json.pagination);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    fetchCatalog();
    return () => {
      active = false;
    };
  }, [appliedQ, kategori, jenisPinjam, statusFilter, sortBy, page, router]);

  function applyFilters(overrides: {
    q?: string;
    kategori?: string;
    jenis?: string;
    status?: string;
    sort?: string;
    page?: number;
  }) {
    const nextQ = overrides.q !== undefined ? overrides.q : appliedQ;
    const nextKategori = overrides.kategori !== undefined ? overrides.kategori : kategori;
    const nextJenis = overrides.jenis !== undefined ? overrides.jenis : jenisPinjam;
    const nextStatus = overrides.status !== undefined ? overrides.status : statusFilter;
    const nextSort = overrides.sort !== undefined ? overrides.sort : sortBy;
    const nextPage = overrides.page !== undefined ? overrides.page : 1;

    setAppliedQ(nextQ);
    setKategori(nextKategori);
    setJenisPinjam(nextJenis);
    setStatusFilter(nextStatus);
    setSortBy(nextSort);
    setPage(nextPage);

    syncUrlParams({
      q: nextQ,
      kategori: nextKategori,
      jenis: nextJenis,
      status: nextStatus,
      sort: nextSort,
      page: nextPage,
    });
  }

  function handleResetAll() {
    setSearchInput("");
    applyFilters({
      q: "",
      kategori: "",
      jenis: "",
      status: "Tersedia",
      sort: "terbaru",
      page: 1,
    });
  }

  const hasActiveFilter =
    Boolean(appliedQ) ||
    Boolean(kategori) ||
    Boolean(jenisPinjam) ||
    statusFilter !== "Tersedia";

  if (!viewer && isLoading) {
    return (
      <PageLoader
        label="Memuat Eksplorasi..."
        sublabel="Mencari katalog barang kampus"
      />
    );
  }

  if (!viewer) return null;

  return (
    <AppShell
      user={viewer}
      unreadNotifications={unreadNotifications}
      searchQuery={searchInput}
      onSearchChange={setSearchInput}
      onSearchSubmit={(q) => applyFilters({ q, page: 1 })}
    >
      {/* Header Halaman & Kolom Pencarian */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-bold text-[var(--text)] lg:text-2xl">
              Eksplorasi Barang
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-2)]">
              Cari dan saring barang yang tersedia untuk dipinjam di kampus.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyFilters({ q: searchInput.trim(), page: 1 });
            }}
            className="flex w-full items-center gap-2 lg:max-w-md"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-2)]" />
              <input
                type="text"
                maxLength={catalog.searchMaxLength}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari nama atau deskripsi barang..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 py-2.5 pr-9 pl-9 text-sm text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:bg-white"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    if (appliedQ) applyFilters({ q: "", page: 1 });
                  }}
                  aria-label="Hapus kata kunci"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-[var(--text-2)] hover:text-[var(--text)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[var(--primary)] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--primary-hover)]"
            >
              Cari
            </button>
          </form>
        </div>

        {/* Pil Kategori */}
        <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => applyFilters({ kategori: "", page: 1 })}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              kategori === ""
                ? "bg-[var(--primary)] text-white"
                : "border border-[var(--border)] bg-white text-[var(--text-2)] hover:text-[var(--text)]"
            }`}
          >
            Semua Kategori
          </button>

          {catalog.categories.map((cat) => {
            const active = kategori === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => applyFilters({ kategori: active ? "" : cat, page: 1 })}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--primary)] text-white"
                    : "border border-[var(--border)] bg-white text-[var(--text-2)] hover:text-[var(--text)]"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Bar Filter Jenis Pinjam, Status & Urutan */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-2)]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filter:
            </span>

            {/* Jenis Pinjam */}
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5 text-xs">
              {[
                { label: "Semua", value: "" },
                { label: "Gratis", value: "Gratis" },
                { label: "Sewa", value: "Sewa" },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => applyFilters({ jenis: opt.value, page: 1 })}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    jenisPinjam === opt.value
                      ? "bg-white text-[var(--primary)] shadow-2xs"
                      : "text-[var(--text-2)] hover:text-[var(--text)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Status Ketersediaan */}
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5 text-xs">
              {[
                { label: "Tersedia", value: "Tersedia" },
                { label: "Semua Status", value: "Semua" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => applyFilters({ status: opt.value, page: 1 })}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    statusFilter === opt.value
                      ? "bg-white text-[var(--primary)] shadow-2xs"
                      : "text-[var(--text-2)] hover:text-[var(--text)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text-2)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}

            <select
              aria-label="Urutkan barang"
              value={sortBy}
              onChange={(e) => applyFilters({ sort: e.target.value, page: 1 })}
              className="rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text)] outline-none focus:border-[var(--primary)]"
            >
              <option value="terbaru">Urutkan: Terbaru</option>
              <option value="terlama">Urutkan: Terlama</option>
              <option value="nama_asc">Urutkan: Nama A–Z</option>
            </select>
          </div>
        </div>
      </section>

      {/* Hasil Katalog */}
      <section className="mt-6">
        <div className="mb-3.5 flex items-center justify-between">
          <p className="text-xs font-semibold text-[var(--text-2)]">
            Menampilkan{" "}
            <span className="font-bold text-[var(--text)]">{pagination.totalItems}</span>{" "}
            barang
          </p>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-white"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-6 py-14 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--secondary)] text-[var(--primary)]">
              <PackageSearch className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-[var(--text)]">
              {hasActiveFilter ? messages.catalog.emptySearch : messages.catalog.emptyCatalog}
            </p>
            <p className="mt-1 text-xs text-[var(--text-2)]">
              {hasActiveFilter
                ? "Coba ubah kata kunci pencarian atau atur ulang filter yang dipilih."
                : "Barang yang dibagikan mahasiswa lain akan muncul di sini."}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetAll}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--primary-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filter
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {items.map((item) => (
                <Link
                  key={item.id_barang}
                  href={`/barang/${item.id_barang}`}
                  className="group overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] transition hover:border-[var(--primary)]/50 hover:shadow-sm"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--secondary)]/50">
                    <img
                      src={item.foto}
                      alt={item.nama_barang}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>

                  <div className="p-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusPill status={item.status} />
                      <span className="text-[11px] font-medium text-[var(--text-2)]">
                        {item.kategori}
                      </span>
                    </div>

                    <h2 className="mt-2 line-clamp-1 text-sm font-bold text-[var(--text)]">
                      {item.nama_barang}
                    </h2>

                    <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--text-2)]">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{item.titik_temu}</span>
                    </p>

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--border)]/70 pt-2.5">
                      <span className="text-xs font-bold text-[var(--primary)]">
                        {item.jenis_pinjam === "Gratis" ? "Gratis" : item.biaya_sewa}
                      </span>
                      <span className="truncate text-[11px] text-[var(--text-2)]">
                        {item.pemilik_nama}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>

            {/* Kontrol Paginasi */}
            {pagination.totalPages > 1 && (
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => applyFilters({ page: pagination.page - 1 })}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--bg)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Sebelumnya
                </button>

                <span className="text-xs font-semibold text-[var(--text-2)]">
                  Halaman <strong className="text-[var(--text)]">{pagination.page}</strong> dari{" "}
                  <strong className="text-[var(--text)]">{pagination.totalPages}</strong>
                </span>

                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => applyFilters({ page: pagination.page + 1 })}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--bg)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Berikutnya
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </AppShell>
  );
}

export default function EksplorasiPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <EksplorasiContent />
    </Suspense>
  );
}