"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Compass,
  PlusSquare,
  ArrowLeftRight,
  User,
  MessageCircle,
  Bell,
  Search,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { SessionUser } from "@/lib/session";

interface AppShellProps {
  user: SessionUser;
  unreadNotifications?: number;
  unreadMessages?: number;
  searchQuery?: string;
  onSearchChange?: (val: string) => void;
  onSearchSubmit?: (val: string) => void;
  children: React.ReactNode;
}

const DESKTOP_NAV_ITEMS = [
  { label: "Beranda", href: "/beranda" },
  { label: "Eksplorasi", href: "/eksplorasi" },
  { label: "Tambah Barang", href: "/barang/tambah" },
  { label: "Transaksi", href: "/transaksi" },
] as const;

const MOBILE_NAV_ITEMS = [
  { label: "Beranda", href: "/beranda", icon: Home },
  { label: "Eksplorasi", href: "/eksplorasi", icon: Compass },
  { label: "Tambah Barang", href: "/barang/tambah", icon: PlusSquare },
  { label: "Transaksi", href: "/transaksi", icon: ArrowLeftRight },
  { label: "Profil", href: "/profil", icon: User },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MHS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function AppShell({
  user,
  unreadNotifications,
  unreadMessages,
  searchQuery = "",
  onSearchChange,
  onSearchSubmit,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const initials = getInitials(user.nama_lengkap);

  const [liveUnreadMessages, setLiveUnreadMessages] = useState<number>(unreadMessages ?? 0);
  const [liveUnreadNotifications, setLiveUnreadNotifications] = useState<number>(
    unreadNotifications ?? 0
  );

  useEffect(() => {
    if (typeof unreadMessages === "number") {
      setLiveUnreadMessages(unreadMessages);
    }
  }, [unreadMessages]);

  useEffect(() => {
    if (typeof unreadNotifications === "number") {
      setLiveUnreadNotifications(unreadNotifications);
    }
  }, [unreadNotifications]);

  const fetchUnreadCounts = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    try {
      const res = await fetch("/api/unread-counts", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json.ok) {
        setLiveUnreadMessages(json.unreadMessages ?? 0);
        setLiveUnreadNotifications(json.unreadNotifications ?? 0);
      }
    } catch {
      // Abaikan gangguan jaringan sementara
    }
  }, []);

  useEffect(() => {
    fetchUnreadCounts();

    const intervalId = window.setInterval(fetchUnreadCounts, 4000);
    const handleFocus = () => fetchUnreadCounts();
    const handleBadgeEvent = () => fetchUnreadCounts();

    window.addEventListener("focus", handleFocus);
    window.addEventListener("student-lend:refresh-badges", handleBadgeEvent);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("student-lend:refresh-badges", handleBadgeEvent);
    };
  }, [fetchUnreadCounts]);

  function handleHeaderSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (onSearchSubmit) {
      onSearchSubmit(trimmed);
    } else {
      const params = new URLSearchParams();
      if (trimmed) params.set("q", trimmed);
      router.push(`/eksplorasi${params.toString() ? `?${params.toString()}` : ""}`);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-20 lg:pb-10">
      {/* Top Bar Desktop */}
      <header className="sticky top-0 z-30 hidden w-full border-b border-[var(--border)] bg-[var(--surface)] lg:block">
        <div className="flex h-16 w-full items-center justify-between gap-4 px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-7">
            <Link href="/beranda" className="flex shrink-0 items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--primary)] text-white">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 7H4" />
                  <path d="m8 3-4 4 4 4" />
                  <path d="M4 17h16" />
                  <path d="m16 13 4 4-4 4" />
                </svg>
              </div>
              <span className="whitespace-nowrap text-[18px] font-bold tracking-tight text-[var(--primary)]">
                {APP_CONFIG.appName}
              </span>
            </Link>

            <nav aria-label="Navigasi utama" className="flex items-center gap-1.5">
              {DESKTOP_NAV_ITEMS.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-semibold transition ${
                      isActive
                        ? "bg-[var(--secondary)] text-[var(--primary)]"
                        : "text-[var(--text-2)] hover:bg-[var(--bg)] hover:text-[var(--text)]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <form onSubmit={handleHeaderSearch} className="relative w-60 xl:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-2)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder="Cari barang..."
                aria-label="Cari barang"
                className="w-full rounded-xl border border-[var(--border)] bg-white py-2 pr-3.5 pl-9 text-xs text-[var(--text)] outline-none transition focus:border-[var(--primary)]"
              />
            </form>

            {/* Ikon Pesan */}
            <Link
              href="/pesan"
              aria-label="Pesan"
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-white text-[var(--text)] transition hover:bg-[var(--bg)]"
            >
              <MessageCircle className="h-4 w-4" />
              {liveUnreadMessages > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[var(--danger)]" />
              )}
            </Link>

            {/* Ikon Notifikasi */}
            <Link
              href="/notifikasi"
              aria-label="Notifikasi"
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-white text-[var(--text)] transition hover:bg-[var(--bg)]"
            >
              <Bell className="h-4 w-4" />
              {liveUnreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[var(--danger)]" />
              )}
            </Link>

            <Link
              href="/profil"
              className="flex max-w-[190px] shrink-0 items-center gap-2 rounded-full border border-[var(--border)] bg-white py-1 pr-3.5 pl-1.5 transition hover:bg-[var(--bg)]"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--secondary)] text-xs font-bold text-[var(--primary)]">
                {initials}
              </span>
              <span className="truncate whitespace-nowrap text-xs font-semibold text-[var(--text)]">
                {user.nama_lengkap}
              </span>
            </Link>
          </div>
        </div>
      </header>

      {/* Header Mobile Khusus Beranda */}
      {pathname === "/beranda" && (
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 lg:hidden">
          <div className="mx-auto flex max-w-[402px] items-center justify-between">
            <span className="whitespace-nowrap text-lg font-bold tracking-tight text-[var(--primary)]">
              {APP_CONFIG.appName}
            </span>

            <div className="flex items-center gap-2">
              <Link
                href="/pesan"
                aria-label="Pesan"
                className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--secondary)]/60"
              >
                <MessageCircle className="h-4 w-4" />
                {liveUnreadMessages > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[var(--danger)]" />
                )}
              </Link>

              <Link
                href="/notifikasi"
                aria-label="Notifikasi"
                className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--secondary)]/60"
              >
                <Bell className="h-4 w-4" />
                {liveUnreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[var(--danger)]" />
                )}
              </Link>
            </div>
          </div>
        </header>
      )}

      {/* Konten Utama */}
      <main className="mx-auto w-full max-w-[402px] px-4 pt-5 lg:max-w-6xl lg:px-6 lg:pt-7">
        {children}
      </main>

      {/* Bottom Navigation Bar 5 Tab (Mobile) */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-[402px] grid-cols-5">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
                  isActive ? "text-[var(--primary)]" : "text-[var(--text-2)]"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.3 : 1.9} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}