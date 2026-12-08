"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Laptop,
  FlaskConical,
  BookOpen,
  Trophy,
  Calendar,
  Package,
  MapPin,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PageLoader from "@/components/PageLoader";
import { APP_CONFIG } from "@/config/app.config";
import type { SessionUser } from "@/lib/session";

interface BarangItem {
  id_barang: number;
  nim_pemilik: string;
  foto: string;
  nama_barang: string;
  kategori: string;
  titik_temu: string;
  jenis_pinjam: "Gratis" | "Sewa";
  biaya_sewa: string | null;
  status: string;
}

const CATEGORY_ICONS: Record<string, typeof Laptop> = {
  Elektronik: Laptop,
  "Alat Praktikum": FlaskConical,
  Buku: BookOpen,
  Olahraga: Trophy,
  "Perlengkapan Acara": Calendar,
  Lainnya: Package,
};

export default function BerandaPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [recommendations, setRecommendations] = useState<BarangItem[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [searchText, setSearchText] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadBeranda() {
      try {
        const res = await fetch("/api/beranda", { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (active && res.ok && data.ok) {
          setUser(data.user);
          setRecommendations(data.recommendations ?? []);
          setUnreadNotifications(data.unreadNotifications ?? 0);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadBeranda();
    return () => {
      active = false;
    };
  }, [router]);

  function goToSearch(queryValue?: string, kategoriValue?: string) {
    const params = new URLSearchParams();
    const q = (queryValue ?? searchText).trim();
    if (q) params.set("q", q);
    if (kategoriValue) params.set("kategori", kategoriValue);
    router.push(`/eksplorasi${params.toString() ? `?${params.toString()}` : ""}`);
  }

  if (!user && isLoading) {
    return (
      <PageLoader
        label="Memuat Beranda..."
        sublabel="Menyiapkan barang tersedia di sekitarmu"
      />
    );
  }

  if (!user) return null;

  return (
    <AppShell
      user={user}
      unreadNotifications={unreadNotifications}
      searchQuery={searchText}
      onSearchChange={setSearchText}
      onSearchSubmit={(q) => goToSearch(q)}
    >
      {/* Banner Sambutan & Pencarian */}
      {/* Banner Pencarian Utama */}
      <section className="rounded-3xl bg-[var(--primary)] p-6 text-white shadow-sm lg:px-8 lg:py-7">
        <h1 className="text-2xl font-bold tracking-tight lg:text-[26px]">
          Pinjam apa hari ini?
        </h1>
        <p className="mt-1.5 text-xs text-white/85 lg:text-sm">
          Temukan barang yang dibagikan mahasiswa kampusmu — gratis atau sewa terjangkau.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            goToSearch();
          }}
          className="mt-5 max-w-2xl"
        >
          <div className="relative flex items-center rounded-xl bg-white shadow-sm">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-2)]" />
            <input
              type="text"
              maxLength={APP_CONFIG.catalog.searchMaxLength}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari barang yang ingin dipinjam..."
              className="w-full rounded-xl bg-transparent py-2.5 pr-4 pl-10 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-2)]/70"
            />
          </div>
        </form>
      </section>

      {/* Kategori */}
      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--text)]">Kategori</h2>
          <Link
            href="/eksplorasi"
            className="text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            Lihat semua
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          {APP_CONFIG.catalog.categories.map((cat) => {
            const Icon = CATEGORY_ICONS[cat] ?? Package;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => goToSearch(searchText, cat)}
                className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-center transition hover:border-[var(--primary)]/40 hover:bg-[var(--secondary)]/30"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--secondary)] text-[var(--primary)]">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-[var(--text)]">
                  {cat}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Rekomendasi Terbaru (Maks 10 Barang) */}
      <section className="mt-7">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--text)]">Rekomendasi Terbaru</h2>
          <Link
            href="/eksplorasi"
            className="text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            Eksplorasi
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-56 animate-pulse rounded-2xl border border-[var(--border)] bg-white"
              />
            ))}
          </div>
        ) : recommendations.length === 0 ? (
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-6 py-12 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--secondary)] text-[var(--primary)]">
              <Package className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-[var(--text)]">
              {APP_CONFIG.messages.catalog.emptyCatalog}
            </p>
            <p className="mt-1 text-xs text-[var(--text-2)]">
              Barang yang dibagikan mahasiswa lain akan muncul di sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {recommendations.map((item) => (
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
                    <span className="rounded-full bg-[var(--st-tersedia-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-tersedia-text)]">
                      {item.status}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--text-2)]">
                      {item.kategori}
                    </span>
                  </div>

                  <h3 className="mt-2 line-clamp-1 text-sm font-bold text-[var(--text)]">
                    {item.nama_barang}
                  </h3>

                  <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--text-2)]">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{item.titik_temu}</span>
                  </p>

                  <p className="mt-2.5 text-xs font-bold text-[var(--primary)]">
                    {item.jenis_pinjam === "Gratis" ? "Gratis" : item.biaya_sewa}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}