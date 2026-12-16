"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  Inbox,
  PackageCheck,
  RotateCcw,
  Star,
  XCircle,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import type { SessionUser } from "@/lib/session";

interface NotifikasiItem {
  id_notifikasi: number;
  nim_penerima: string;
  id_transaksi: number | null;
  jenis: string;
  isi: string;
  waktu_kirim: string;
  sudah_dibaca: boolean;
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

function NotifIcon({ jenis }: { jenis: string }) {
  switch (jenis) {
    case "pengajuan_baru":
      return <Inbox className="h-5 w-5 text-[var(--primary)]" />;
    case "pengajuan_disetujui":
      return <CheckCircle2 className="h-5 w-5 text-[var(--primary)]" />;
    case "pengajuan_ditolak":
    case "transaksi_dibatalkan":
    case "peringatan_terlambat":
      return <XCircle className="h-5 w-5 text-[var(--danger)]" />;
    case "serah_terima":
    case "transaksi_selesai":
      return <PackageCheck className="h-5 w-5 text-[var(--primary)]" />;
    case "pengembalian_barang":
    case "pengingat_pengembalian":
      return <RotateCcw className="h-5 w-5 text-[#8A5A00]" />;
    case "ulasan_baru":
      return <Star className="h-5 w-5 text-[#F5A623]" />;
    default:
      return <Clock className="h-5 w-5 text-[#8A5A00]" />;
  }
}

export default function NotifikasiPage() {
  const router = useRouter();
  const isFetchingRef = useRef(false);

  const [viewer, setViewer] = useState<SessionUser | null>(null);
  const [notifications, setNotifications] = useState<NotifikasiItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const loadNotifications = useCallback(
    async (silent = false) => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      if (!silent) setIsLoading(true);

      try {
        const res = await fetch("/api/notifikasi", { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const json = await res.json();
        if (res.ok && json.ok) {
          setViewer(json.viewer);
          setNotifications(json.notifications ?? []);
          setUnreadCount(json.unreadNotifications ?? 0);

          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("student-lend:refresh-badges"));
          }
        }
      } finally {
        isFetchingRef.current = false;
        if (!silent) setIsLoading(false);
      }
    },
    [router]
  );

  // Muat awal
  useEffect(() => {
    loadNotifications(false);
  }, [loadNotifications]);

  // Sinkronisasi realtime otomatis setiap 3 detik saat tab aktif
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadNotifications(true);
      }
    }, 3000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        loadNotifications(true);
      }
    };

    const handleFocus = () => {
      loadNotifications(true);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadNotifications]);

  async function handleMarkAllRead() {
    if (unreadCount === 0) return;
    setIsMarkingAll(true);
    try {
      const res = await fetch("/api/notifikasi", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, sudah_dibaca: true })));
        setUnreadCount(0);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("student-lend:refresh-badges"));
        }
      }
    } finally {
      setIsMarkingAll(false);
    }
  }

  async function handleOpenNotification(item: NotifikasiItem) {
    if (!item.sudah_dibaca) {
      await fetch("/api/notifikasi", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_notifikasi: item.id_notifikasi }),
      });
      setNotifications((prev) =>
        prev.map((n) =>
          n.id_notifikasi === item.id_notifikasi ? { ...n, sudah_dibaca: true } : n
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("student-lend:refresh-badges"));
      }
    }

    if (item.id_transaksi) {
      router.push(`/transaksi/${item.id_transaksi}`);
    }
  }

  if (!viewer && isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-sm text-[var(--text-2)]">
        Memuat Notifikasi...
      </div>
    );
  }

  if (!viewer) return null;

  return (
    <AppShell user={viewer} unreadNotifications={unreadCount}>
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm lg:p-6">
          <div>
            <h1 className="text-xl font-bold text-[var(--text)] lg:text-2xl">Notifikasi</h1>
            <p className="mt-0.5 text-xs text-[var(--text-2)]">
              Pembaruan pengajuan peminjaman, serah terima, pengembalian, dan ulasan.
            </p>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              disabled={isMarkingAll}
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--primary)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--primary)] transition hover:bg-[var(--secondary)]/40 disabled:opacity-60"
            >
              <CheckCheck className="h-4 w-4" />
              {isMarkingAll ? "Memproses..." : "Tandai semua dibaca"}
            </button>
          )}
        </div>

        <section className="mt-5 space-y-2.5">
          {isLoading ? (
            [1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 animate-pulse rounded-2xl border border-[var(--border)] bg-white"
              />
            ))
          ) : notifications.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-6 py-14 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--secondary)] text-[var(--primary)]">
                <Bell className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-[var(--text)]">Belum ada notifikasi</p>
              <p className="mt-1 text-xs text-[var(--text-2)]">
                Aktivitas terkait pengajuan dan peminjaman barang Anda akan muncul di sini.
              </p>
            </div>
          ) : (
            notifications.map((item) => (
              <button
                key={item.id_notifikasi}
                type="button"
                onClick={() => handleOpenNotification(item)}
                className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
                  item.sudah_dibaca
                    ? "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]/40"
                    : "border-[#B7E4CE] bg-[var(--secondary)]/35 hover:border-[var(--primary)]"
                }`}
              >
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-2xs">
                  <NotifIcon jenis={item.jenis} />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`text-xs leading-relaxed sm:text-sm ${
                        item.sudah_dibaca
                          ? "font-medium text-[var(--text)]"
                          : "font-bold text-[var(--text)]"
                      }`}
                    >
                      {item.isi}
                    </p>
                    {!item.sudah_dibaca && (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--primary)]" />
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-2)]">
                    {formatDateTimeId(item.waktu_kirim)}
                  </p>
                </div>
              </button>
            ))
          )}
        </section>
      </div>
    </AppShell>
  );
}