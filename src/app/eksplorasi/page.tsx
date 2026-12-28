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
  MessageCircle,
  ExternalLink,
  User,
  HandHelping,
} from "lucide-react";
import AppShell from "@/components/AppShell";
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

  // State modal filter
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [draftKategori, setDraftKategori] = useState(initialKategori);
  const [draftJenis, setDraftJenis] = useState(initialJenis);
  const [draftStatus, setDraftStatus] = useState(initialStatus);
  const [draftSort, setDraftSort] = useState(initialSort);

  const [items, setItems] = useState<CatalogBarangItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<CatalogBarangItem | null>(null);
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

  // Tutup pop-up barang / modal filter dengan tombol Escape
  useEffect(() => {
    if (!selectedItem && !showFilterModal) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showFilterModal) setShowFilterModal(false);
        else setSelectedItem(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedItem, showFilterModal]);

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

  function openFilterModal() {
    setDraftKategori(kategori);
    setDraftJenis(jenisPinjam);
    setDraftStatus(statusFilter);
    setDraftSort(sortBy);
    setShowFilterModal(true);
  }

  function handleApplyFilterModal() {
    applyFilters({
      kategori: draftKategori,
      jenis: draftJenis,
      status: draftStatus,
      sort: draftSort,
      page: 1,
    });
    setShowFilterModal(false);
  }

  function handleResetDraft() {
    setDraftKategori("");
    setDraftJenis("");
    setDraftStatus("Tersedia");
    setDraftSort("terbaru");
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

  const activeFilterCount =
    (kategori ? 1 : 0) +
    (jenisPinjam ? 1 : 0) +
    (statusFilter !== "Tersedia" ? 1 : 0) +
    (sortBy !== "terbaru" ? 1 : 0);

  const hasActiveFilter = Boolean(appliedQ) || activeFilterCount > 0;

  if (!viewer && isLoading) {
    return <div className="min-h-[100dvh] bg-[var(--bg)]" />;
  }

  if (!viewer) return null;

  const isOwnSelectedItem = selectedItem?.nim_pemilik === viewer.nim;

  return (
    <AppShell
      user={viewer}
      unreadNotifications={unreadNotifications}
      searchQuery={searchInput}
      onSearchChange={setSearchInput}
      onSearchSubmit={(q) => applyFilters({ q, page: 1 })}
    >
      <div className="animate-page-enter">
        {/* Baris Pencarian & Tombol Filter (Sesuai Mockup W2.02) */}
        <section className="flex items-center gap-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyFilters({ q: searchInput.trim(), page: 1 });
            }}
            className="relative flex-1"
          >
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[var(--text-2)]" />
            <input
              type="text"
              maxLength={catalog.searchMaxLength}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama atau deskripsi barang..."
              className="w-full rounded-xl border border-[var(--border)] bg-white py-3 pr-10 pl-11 text-sm text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  if (appliedQ) applyFilters({ q: "", page: 1 });
                }}
                aria-label="Hapus kata kunci"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[var(--text-2)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </form>

          <button
            type="button"
            onClick={openFilterModal}
            className="inline-flex h-[46px] shrink-0 items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--primary-hover)]"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-[var(--primary)]">
                {activeFilterCount}
              </span>
            )}
          </button>
        </section>

        {/* Hasil Katalog */}
        <section className="mt-4">
          <div className="mb-3.5 flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-2)]">
              Menampilkan{" "}
              <span className="font-semibold text-[var(--text)]">{pagination.totalItems}</span>{" "}
              barang{statusFilter === "Tersedia" ? " tersedia" : ""}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {items.map((item) => (
                  <button
                    key={item.id_barang}
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="group overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left transition hover:border-[var(--primary)]/50 hover:shadow-sm"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[var(--secondary)]/60">
                      <img
                        src={item.foto}
                        alt={item.nama_barang}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </div>

                    <div className="mt-3">
                      <h2 className="line-clamp-1 text-sm font-bold text-[var(--text)]">
                        {item.nama_barang}
                      </h2>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <StatusPill status={item.status} />
                        <span className="text-[11px] font-medium text-[var(--text-2)]">
                          {item.kategori}
                        </span>
                      </div>

                      <p className="mt-2.5 text-sm font-bold text-[var(--primary)]">
                        {item.jenis_pinjam === "Gratis" ? "Gratis" : item.biaya_sewa}
                      </p>
                    </div>
                  </button>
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
      </div>

      {/* Modal Filter */}
      {showFilterModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="filter-modal-title"
          onClick={() => setShowFilterModal(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl sm:max-w-md sm:rounded-3xl sm:p-6"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
              <h2 id="filter-modal-title" className="text-base font-bold text-[var(--text)]">
                Filter Pencarian
              </h2>
              <button
                type="button"
                onClick={() => setShowFilterModal(false)}
                aria-label="Tutup filter"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-2)] hover:bg-[var(--bg)] hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-5">
              {/* Kategori */}
              <div>
                <p className="mb-2 text-xs font-bold text-[var(--text)]">Kategori</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftKategori("")}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      draftKategori === ""
                        ? "bg-[var(--primary)] text-white"
                        : "border border-[var(--border)] bg-white text-[var(--text-2)] hover:text-[var(--text)]"
                    }`}
                  >
                    Semua Kategori
                  </button>
                  {catalog.categories.map((cat) => {
                    const active = draftKategori === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDraftKategori(active ? "" : cat)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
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
              </div>

              {/* Jenis Peminjaman */}
              <div>
                <p className="mb-2 text-xs font-bold text-[var(--text)]">Jenis Peminjaman</p>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--bg)] p-1 text-xs">
                  {[
                    { label: "Semua", value: "" },
                    { label: "Gratis", value: "Gratis" },
                    { label: "Sewa", value: "Sewa" },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setDraftJenis(opt.value)}
                      className={`rounded-lg py-2 font-semibold transition ${
                        draftJenis === opt.value
                          ? "bg-white text-[var(--primary)] shadow-2xs"
                          : "text-[var(--text-2)] hover:text-[var(--text)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Status Ketersediaan */}
              <div>
                <p className="mb-2 text-xs font-bold text-[var(--text)]">Status Ketersediaan</p>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg)] p-1 text-xs">
                  {[
                    { label: "Tersedia", value: "Tersedia" },
                    { label: "Semua Status", value: "Semua" },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDraftStatus(opt.value)}
                      className={`rounded-lg py-2 font-semibold transition ${
                        draftStatus === opt.value
                          ? "bg-white text-[var(--primary)] shadow-2xs"
                          : "text-[var(--text-2)] hover:text-[var(--text)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Urutkan */}
              <div>
                <label
                  htmlFor="filter-sort"
                  className="mb-2 block text-xs font-bold text-[var(--text)]"
                >
                  Urutkan
                </label>
                <select
                  id="filter-sort"
                  value={draftSort}
                  onChange={(e) => setDraftSort(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-white px-3.5 py-2.5 text-xs font-semibold text-[var(--text)] outline-none focus:border-[var(--primary)]"
                >
                  <option value="terbaru">Terbaru</option>
                  <option value="terlama">Terlama</option>
                  <option value="nama_asc">Nama A–Z</option>
                </select>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3 border-t border-[var(--border)] pt-4">
              <button
                type="button"
                onClick={handleResetDraft}
                className="flex-1 rounded-xl border border-[var(--border)] bg-white py-2.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--bg)]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleApplyFilterModal}
                className="flex-1 rounded-xl bg-[var(--primary)] py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--primary-hover)]"
              >
                Terapkan Filter
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pop-up Pratinjau Cepat Barang */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="popup-barang-title"
          onClick={() => setSelectedItem(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xl sm:max-w-lg sm:rounded-3xl"
          >
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              aria-label="Tutup pop-up"
              className="absolute top-3.5 right-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[var(--text)] shadow-sm backdrop-blur-xs transition hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--secondary)]/50">
              <img
                src={selectedItem.foto}
                alt={selectedItem.nama_barang}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={selectedItem.status} />
                <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-2)]">
                  {selectedItem.kategori}
                </span>
              </div>

              <div className="mt-3 flex items-start justify-between gap-3">
                <h2
                  id="popup-barang-title"
                  className="text-lg font-bold text-[var(--text)]"
                >
                  {selectedItem.nama_barang}
                </h2>
                <span className="shrink-0 text-sm font-bold text-[var(--primary)]">
                  {selectedItem.jenis_pinjam === "Gratis"
                    ? "Gratis"
                    : selectedItem.biaya_sewa}
                </span>
              </div>

              <div className="mt-4 space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
                  <div>
                    <p className="font-semibold text-[var(--text)]">Titik Temu</p>
                    <p className="text-[var(--text-2)]">{selectedItem.titik_temu}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 border-t border-[var(--border)]/70 pt-2.5">
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--text)]">Pemilik</p>
                    <Link
                      href={`/mahasiswa/${selectedItem.nim_pemilik}`}
                      onClick={() => setSelectedItem(null)}
                      className="block truncate font-medium text-[var(--primary)] hover:underline"
                    >
                      {selectedItem.pemilik_nama}
                    </Link>
                    <p className="truncate text-[11px] text-[var(--text-2)]">
                      {selectedItem.pemilik_prodi}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                {!isOwnSelectedItem && selectedItem.status === "Tersedia" && (
                  <Link
                    href={`/barang/${selectedItem.id_barang}/ajukan`}
                    onClick={() => setSelectedItem(null)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--primary-hover)]"
                  >
                    <HandHelping className="h-4 w-4" />
                    Ajukan Pinjam
                  </Link>
                )}

                {!isOwnSelectedItem && (
                  <Link
                    href={`/pesan?barang=${selectedItem.id_barang}&to=${encodeURIComponent(
                      selectedItem.nim_pemilik
                    )}`}
                    onClick={() => setSelectedItem(null)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--primary)] bg-white px-4 py-2.5 text-xs font-semibold text-[var(--primary)] transition hover:bg-[var(--secondary)]/40"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Tanya Pemilik
                  </Link>
                )}

                <Link
                  href={`/barang/${selectedItem.id_barang}`}
                  onClick={() => setSelectedItem(null)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--bg)] ${
                    isOwnSelectedItem ? "w-full" : "sm:w-auto"
                  }`}
                >
                  <ExternalLink className="h-4 w-4" />
                  Detail
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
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