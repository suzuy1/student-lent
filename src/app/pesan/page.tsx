"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ChevronLeft,
  MessageCircle,
  Search,
  Send,
  X,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import type { SessionUser } from "@/lib/session";

interface ChatThread {
  key: string;
  id_barang: number;
  counterpart_nim: string;
  last_message: string;
  last_time: string;
  unread_count: number;
  barang: {
    id_barang: number;
    nim_pemilik: string;
    foto: string;
    nama_barang: string;
    status: "Tersedia" | "Dipesan" | "Sedang Dipinjam";
    jenis_pinjam: "Gratis" | "Sewa";
    biaya_sewa: string | null;
  };
  counterpart: {
    nim: string;
    nama_lengkap: string;
    fakultas_prodi: string;
  };
}

interface ChatMessage {
  id_pesan: number;
  id_barang: number;
  nim_pengirim: string;
  nim_penerima: string;
  isi_pesan: string;
  waktu_kirim: string;
  sudah_dibaca: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MHS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatThreadTime(isoStr: string): string {
  const date = new Date(isoStr);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
  const targetTime = date.getTime();

  if (targetTime >= todayStart) {
    const hh = String(date.getHours()).padStart(2, "0");
    const mm = String(date.getMinutes()).padStart(2, "0");
    return `${hh}.${mm} WIB`;
  }
  if (targetTime >= yesterdayStart) {
    return "Kemarin";
  }
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

function formatBubbleTime(isoStr: string): string {
  const date = new Date(isoStr);
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}.${mm}`;
}

function formatDateDivider(isoStr: string): string {
  const date = new Date(isoStr);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
  const targetTime = date.getTime();

  if (targetTime >= todayStart) return "Hari ini";
  if (targetTime >= yesterdayStart) return "Kemarin";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function BarangStatusPill({ status }: { status: ChatThread["barang"]["status"] }) {
  if (status === "Dipesan") {
    return (
      <span className="shrink-0 rounded-full bg-[var(--st-dipesan-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--st-dipesan-text)] sm:px-2.5 sm:text-[11px]">
        Dipesan
      </span>
    );
  }
  if (status === "Sedang Dipinjam") {
    return (
      <span className="shrink-0 rounded-full bg-[var(--st-dipinjam-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--st-dipinjam-text)] sm:px-2.5 sm:text-[11px]">
        Sedang Dipinjam
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-[var(--st-tersedia-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--st-tersedia-text)] sm:px-2.5 sm:text-[11px]">
      Tersedia
    </span>
  );
}

function PesanContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isFetchingRef = useRef(false);
  const lastThreadKeyRef = useRef<string | null>(null);
  const lastMessageIdRef = useRef<number | null>(null);
  const isNearBottomRef = useRef(true);
  const isProgrammaticScrollRef = useRef(false);
  const programmaticScrollTimerRef = useRef<number | null>(null);

  const paramBarang = searchParams.get("barang") ?? "";
  const paramTo = searchParams.get("to") ?? "";

  const [viewer, setViewer] = useState<SessionUser | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileShowRoom, setMobileShowRoom] = useState(Boolean(paramBarang && paramTo));
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const [draftText, setDraftText] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const container = messagesContainerRef.current;
    if (!container) return;

    isProgrammaticScrollRef.current = true;
    isNearBottomRef.current = true;
    setShowScrollBottom(false);

    if (programmaticScrollTimerRef.current) {
      window.clearTimeout(programmaticScrollTimerRef.current);
    }

    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });

    programmaticScrollTimerRef.current = window.setTimeout(
      () => {
        isProgrammaticScrollRef.current = false;
      },
      behavior === "smooth" ? 450 : 80
    );
  }, []);

  const handleMessagesScroll = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const isScrollable = container.scrollHeight > container.clientHeight + 24;
    const nearBottom = !isScrollable || distanceFromBottom < 100;

    if (nearBottom) {
      isProgrammaticScrollRef.current = false;
      isNearBottomRef.current = true;
      setShowScrollBottom(false);
      return;
    }

    if (isProgrammaticScrollRef.current) return;

    isNearBottomRef.current = false;
    setShowScrollBottom(true);
  }, []);

  useEffect(() => {
    return () => {
      if (programmaticScrollTimerRef.current) {
        window.clearTimeout(programmaticScrollTimerRef.current);
      }
    };
  }, []);

  const loadThreads = useCallback(
    async (barangId?: string, toNim?: string, silent = false) => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      if (!silent) setIsLoading(true);

      try {
        const params = new URLSearchParams();
        if (barangId) params.set("barang", barangId);
        if (toNim) params.set("to", toNim);

        const res = await fetch(
          `/api/pesan${params.toString() ? `?${params.toString()}` : ""}`,
          { cache: "no-store" }
        );
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const json = await res.json();
        if (res.ok && json.ok) {
          setViewer(json.viewer);
          setUnreadNotifications(json.unreadNotifications ?? 0);
          setThreads(json.threads ?? []);
          setActiveKey(json.activeKey ?? null);
          setMessages(json.messages ?? []);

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

  useEffect(() => {
    setMobileShowRoom(Boolean(paramBarang && paramTo));
    setShowScrollBottom(false);
    loadThreads(paramBarang, paramTo, false);
  }, [paramBarang, paramTo, loadThreads]);

  // Sinkronisasi otomatis setiap 2.5 detik tanpa refresh
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadThreads(paramBarang, paramTo, true);
      }
    }, 2500);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        loadThreads(paramBarang, paramTo, true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [paramBarang, paramTo, loadThreads]);

  // Auto-scroll internal saat pindah percakapan atau ada pesan baru
  useEffect(() => {
    if (!viewer) return;

    const newestMsg = messages.length > 0 ? messages[messages.length - 1] : null;
    const newestId = newestMsg ? newestMsg.id_pesan : null;
    const threadChanged = activeKey !== lastThreadKeyRef.current;
    const hasNewMessage = newestId !== null && newestId !== lastMessageIdRef.current;

    if (threadChanged) {
      setShowScrollBottom(false);
      requestAnimationFrame(() => scrollToBottom("auto"));
    } else if (hasNewMessage) {
      const sentByMe = newestMsg?.nim_pengirim === viewer.nim;
      if (sentByMe || isNearBottomRef.current) {
        requestAnimationFrame(() => scrollToBottom("smooth"));
      } else {
        setShowScrollBottom(true);
      }
    }

    lastThreadKeyRef.current = activeKey;
    lastMessageIdRef.current = newestId;
  }, [activeKey, messages, viewer, scrollToBottom]);

  // Penyesuaian tinggi otomatis kolom ketik pesan
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [draftText]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.counterpart.nama_lengkap.toLowerCase().includes(q) ||
        t.barang.nama_barang.toLowerCase().includes(q) ||
        t.last_message.toLowerCase().includes(q)
    );
  }, [threads, searchQuery]);

  const activeThread = threads.find((t) => t.key === activeKey) ?? null;
  const isMobileRoomOpen = Boolean(mobileShowRoom && activeThread);

  // Kunci scroll layar belakang (html & body) saat ruang obrolan terbuka di mobile
  useEffect(() => {
    if (!isMobileRoomOpen) return;

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isMobileRoomOpen]);

  function handleSelectThread(thread: ChatThread) {
    setSendError(null);
    setMobileShowRoom(true);
    setShowScrollBottom(false);
    isNearBottomRef.current = true;
    router.replace(
      `/pesan?barang=${thread.id_barang}&to=${encodeURIComponent(thread.counterpart_nim)}`,
      { scroll: false }
    );
  }

  async function submitMessage() {
    if (!activeThread || !draftText.trim() || isSending) return;

    setSendError(null);
    setIsSending(true);

    try {
      const res = await fetch("/api/pesan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_barang: activeThread.id_barang,
          nim_penerima: activeThread.counterpart_nim,
          isi_pesan: draftText.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setSendError(json.message || "Gagal mengirim pesan.");
        return;
      }

      setDraftText("");
      isNearBottomRef.current = true;
      await loadThreads(
        String(activeThread.id_barang),
        activeThread.counterpart_nim,
        true
      );
      requestAnimationFrame(() => scrollToBottom("smooth"));
    } catch {
      setSendError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsSending(false);
    }
  }

  function handleSendMessage(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitMessage();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  }

  if (!viewer && isLoading) {
    return <div className="min-h-[100dvh] bg-[var(--bg)]" />;
  }

  if (!viewer) return null;

  return (
    <AppShell user={viewer} unreadNotifications={unreadNotifications}>
      {/* Desktop: Full-bleed split screen | Mobile (402x874): Daftar mengikuti AppShell, Room full-screen */}
      <div className="w-full bg-[var(--surface)] lg:fixed lg:inset-x-0 lg:top-16 lg:bottom-0 lg:z-10 lg:flex lg:overflow-hidden lg:border-t lg:border-[var(--border)]">
        {/* Panel Kiri: Daftar Percakapan */}
        <aside
          className={`w-full flex-col bg-[var(--surface)] lg:h-full lg:min-h-0 lg:w-[370px] lg:shrink-0 lg:border-r lg:border-[var(--border)] xl:w-[410px] ${
            isMobileRoomOpen ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Header Sidebar & Pencarian */}
          <div className="sticky top-0 z-10 shrink-0 space-y-2.5 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-5 sm:py-3.5 lg:static">
            <div className="flex items-center justify-between">
              <h1 className="text-base font-bold text-[var(--text)]">Pesan</h1>
              <span className="text-[11px] font-medium text-[var(--text-2)] lg:hidden">
                {threads.length} obrolan
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-2)] sm:h-3.5 sm:w-3.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari mahasiswa atau barang..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)]/70 py-2 pr-8 pl-9 text-base text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:bg-[var(--surface)] sm:pl-8.5 sm:text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-[var(--text-2)] hover:text-[var(--text)]"
                >
                  <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Daftar Thread */}
          <div className="min-h-0 flex-1 lg:overflow-y-auto">
            {filteredThreads.length === 0 ? (
              <div className="flex min-h-[52vh] flex-col items-center justify-center px-6 py-14 text-center lg:h-full lg:min-h-0">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--secondary)] text-[var(--primary)]">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <p className="text-xs font-bold text-[var(--text)]">
                  {searchQuery ? "Percakapan tidak ditemukan" : "Belum ada percakapan"}
                </p>
                <p className="mt-1 max-w-[260px] text-[11px] leading-relaxed text-[var(--text-2)]">
                  {searchQuery ? (
                    "Coba kata kunci nama mahasiswa atau barang lain."
                  ) : (
                    <>
                      Gunakan tombol <strong>Tanya Pemilik</strong> pada halaman detail
                      barang untuk mulai mengobrol.
                    </>
                  )}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {filteredThreads.map((thread) => {
                  const isSelected = thread.key === activeKey;
                  const hasUnread = thread.unread_count > 0;

                  return (
                    <button
                      key={thread.key}
                      type="button"
                      onClick={() => handleSelectThread(thread)}
                      className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition active:bg-[var(--secondary)]/55 sm:gap-3.5 sm:px-5 sm:py-4 ${
                        isSelected
                          ? "bg-[var(--secondary)]/45"
                          : "hover:bg-[var(--bg)]/60"
                      }`}
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--secondary)] text-sm font-bold text-[var(--primary)]">
                        {getInitials(thread.counterpart.nama_lengkap)}
                      </span>

                      <div className="min-w-0 flex-1">
                        {/* Baris 1: Nama Lawan Bicara & Waktu */}
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[13.5px] font-bold text-[var(--text)] sm:text-sm">
                            {thread.counterpart.nama_lengkap}
                          </p>
                          <span
                            className={`shrink-0 text-[11px] sm:text-xs ${
                              hasUnread
                                ? "font-semibold text-[var(--primary)]"
                                : "text-[var(--text-2)]"
                            }`}
                          >
                            {formatThreadTime(thread.last_time)}
                          </span>
                        </div>

                        {/* Baris 2: Nama Barang & Badge Status */}
                        <div className="mt-0.5 flex items-center gap-1.5 sm:mt-1 sm:gap-2">
                          <p className="truncate text-xs font-medium text-[var(--primary)]">
                            {thread.barang.nama_barang}
                          </p>
                          <BarangStatusPill status={thread.barang.status} />
                        </div>

                        {/* Baris 3: Cuplikan Pesan & Titik Hijau Belum Dibaca */}
                        <div className="mt-1 flex items-center justify-between gap-2.5 sm:gap-3">
                          <p
                            className={`truncate text-xs ${
                              hasUnread
                                ? "font-semibold text-[var(--text)]"
                                : "text-[var(--text-2)]"
                            }`}
                          >
                            {thread.last_message}
                          </p>
                          {hasUnread && (
                            <span
                              aria-label="Pesan belum dibaca"
                              className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--primary)]"
                            />
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Panel Kanan: Ruang Obrolan Aktif (Full-Screen di Mobile di atas navbar) */}
        <section
          className={`${
            isMobileRoomOpen
              ? "fixed inset-0 z-[60] flex h-[100dvh] w-full flex-col overflow-hidden overscroll-none bg-[var(--surface)] lg:static lg:z-auto lg:h-full lg:min-h-0 lg:min-w-0 lg:flex-1"
              : "hidden lg:flex lg:h-full lg:min-h-0 lg:min-w-0 lg:flex-1 lg:flex-col"
          }`}
        >
          {activeThread ? (
            <>
              {/* Header 2 Tingkat (Terkunci di Atas + Safe Area iOS) */}
              <div className="shrink-0 touch-none border-b border-[var(--border)] bg-white pt-[env(safe-area-inset-top)]">
                {/* Tingkat 1: Profil Lawan Bicara */}
                <div className="flex items-center gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileShowRoom(false);
                      setShowScrollBottom(false);
                      router.replace("/pesan", { scroll: false });
                    }}
                    aria-label="Kembali ke daftar pesan"
                    className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text)] active:bg-[var(--bg)] hover:bg-[var(--bg)] lg:hidden"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>

                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--secondary)] text-xs font-bold text-[var(--primary)] sm:h-10 sm:w-10">
                    {getInitials(activeThread.counterpart.nama_lengkap)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/mahasiswa/${activeThread.counterpart.nim}`}
                      className="block truncate text-[13.5px] font-bold text-[var(--text)] hover:text-[var(--primary)] sm:text-sm"
                    >
                      {activeThread.counterpart.nama_lengkap}
                    </Link>
                    <p className="truncate text-[11px] text-[var(--text-2)] sm:text-xs">
                      {activeThread.counterpart.fakultas_prodi}
                    </p>
                  </div>
                </div>

                {/* Tingkat 2: Konteks Barang & Badge Status */}
                <Link
                  href={`/barang/${activeThread.barang.id_barang}`}
                  className="flex items-center gap-2.5 border-t border-[var(--border)]/80 bg-[var(--bg)]/50 px-3.5 py-2 transition active:bg-[var(--secondary)]/35 hover:bg-[var(--secondary)]/30 sm:gap-3 sm:px-6 sm:py-2.5"
                >
                  <img
                    src={activeThread.barang.foto}
                    alt={activeThread.barang.nama_barang}
                    className="h-9 w-9 shrink-0 rounded-xl bg-[var(--secondary)] object-cover sm:h-10 sm:w-10"
                  />
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2 sm:block">
                    <p className="truncate text-xs font-bold text-[var(--text)]">
                      {activeThread.barang.nama_barang}
                    </p>
                    <div className="shrink-0 sm:mt-0.5">
                      <BarangStatusPill status={activeThread.barang.status} />
                    </div>
                  </div>
                </Link>
              </div>

              {/* Wrapper Relatif untuk Area Pesan + Tombol Scroll ke Bawah */}
              <div className="relative min-h-0 flex-1 overflow-hidden">
                {/* Area Gelembung Pesan (Scroll Mandiri di Dalam Sini) */}
                <div
                  ref={messagesContainerRef}
                  onScroll={handleMessagesScroll}
                  style={{
                    backgroundImage:
                      "radial-gradient(color-mix(in srgb, var(--border) 65%, transparent) 1px, transparent 1px)",
                    backgroundSize: "18px 18px",
                  }}
                  className="h-full overflow-y-auto overscroll-none bg-[var(--bg)]/55 px-3 py-3 sm:px-6 sm:py-4 lg:px-10"
                >
                  <div className="mx-auto flex min-h-full max-w-4xl flex-col justify-end space-y-2 sm:space-y-2.5">
                    {messages.length === 0 ? (
                      <div className="my-auto px-2 py-10 text-center">
                        <span className="inline-block rounded-2xl border border-[var(--border)] bg-white/95 px-4 py-3 text-xs leading-relaxed text-[var(--text-2)] shadow-2xs">
                          Tanyakan ketersediaan, kondisi fisik, atau waktu titik temu
                          untuk{" "}
                          <strong className="text-[var(--text)]">
                            {activeThread.barang.nama_barang}
                          </strong>
                          .
                        </span>
                      </div>
                    ) : (
                      messages.map((msg, idx) => {
                        const isMine = msg.nim_pengirim === viewer.nim;
                        const currentDateLabel = formatDateDivider(msg.waktu_kirim);
                        const prevDateLabel =
                          idx > 0
                            ? formatDateDivider(messages[idx - 1].waktu_kirim)
                            : null;
                        const showDateBadge = currentDateLabel !== prevDateLabel;

                        return (
                          <div key={msg.id_pesan} className="space-y-2 sm:space-y-2.5">
                            {showDateBadge && (
                              <div className="sticky top-1 z-[1] flex justify-center py-1">
                                <span className="rounded-full border border-[var(--border)] bg-white/95 px-3 py-0.5 text-[10.5px] font-medium text-[var(--text-2)] shadow-2xs backdrop-blur-xs sm:text-[11px]">
                                  {currentDateLabel}
                                </span>
                              </div>
                            )}

                            <div
                              className={`flex ${
                                isMine ? "justify-end" : "justify-start"
                              }`}
                            >
                              <div
                                className={`max-w-[84%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed shadow-2xs sm:max-w-[68%] sm:px-4 sm:py-2.5 sm:text-sm ${
                                  isMine
                                    ? "rounded-br-xs bg-[var(--primary)] text-white"
                                    : "rounded-bl-xs border border-[var(--border)] bg-white text-[var(--text)]"
                                }`}
                              >
                                <p className="break-words whitespace-pre-line">
                                  {msg.isi_pesan}
                                </p>
                                <p
                                  className={`mt-1 text-right text-[10px] ${
                                    isMine ? "text-white/75" : "text-[var(--text-2)]"
                                  }`}
                                >
                                  {formatBubbleTime(msg.waktu_kirim)}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Tombol Melayang ke Pesan Terbaru */}
                {showScrollBottom && (
                  <button
                    type="button"
                    onClick={() => scrollToBottom("smooth")}
                    aria-label="Gulir ke pesan terbaru"
                    className="absolute right-3.5 bottom-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-white text-[var(--primary)] shadow-md transition active:scale-95 hover:bg-[var(--secondary)] sm:right-6 sm:bottom-4 sm:h-10 sm:w-10"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Form Kirim Pesan (Terkunci di Bawah + Safe Area Home Bar iPhone) */}
              <div className="shrink-0 touch-none border-t border-[var(--border)] bg-white px-3 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3 lg:px-10">
                <div className="mx-auto max-w-4xl">
                  {sendError && (
                    <p className="mb-1.5 text-xs font-medium text-[var(--danger)]">
                      {sendError}
                    </p>
                  )}

                  <form
                    onSubmit={handleSendMessage}
                    className="flex items-end gap-2 sm:gap-2.5"
                  >
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      maxLength={1000}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Tulis pesan..."
                      className="max-h-28 min-h-[40px] flex-1 resize-none rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 px-3.5 py-2 text-base text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:bg-white sm:min-h-[42px] sm:rounded-xl sm:px-4 sm:py-2.5 sm:text-sm"
                    />
                    <button
                      type="submit"
                      disabled={isSending || !draftText.trim()}
                      aria-label="Kirim pesan"
                      className="inline-flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-white shadow-sm transition active:scale-95 hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-55 sm:h-[42px] sm:w-[42px] sm:rounded-xl"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              </div>
            </>
          ) : (
            <div
              style={{
                backgroundImage:
                  "radial-gradient(color-mix(in srgb, var(--border) 65%, transparent) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
              }}
              className="flex flex-1 flex-col items-center justify-center bg-[var(--bg)]/55 p-8 text-center"
            >
              <div className="rounded-3xl border border-[var(--border)] bg-white/95 px-8 py-7 shadow-2xs">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--secondary)] text-[var(--primary)]">
                  <MessageCircle className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-bold text-[var(--text)]">
                  Pilih percakapan untuk mulai mengobrol
                </p>
                <p className="mt-1 max-w-xs text-xs text-[var(--text-2)]">
                  Semua pertanyaan dan koordinasi serah terima barang antar mahasiswa
                  tersimpan di sini.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

export default function PesanPage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[var(--bg)]" />}>
      <PesanContent />
    </Suspense>
  );
}