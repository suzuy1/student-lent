"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

function RollingBarWatcher({ forceShow = false }: { forceShow?: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, setIsNavigating] = useState(false);

  // Hentikan animasi begitu halaman tujuan selesai dimuat
  useEffect(() => {
    setIsNavigating(false);
  }, [pathname, searchParams]);

  // Deteksi klik pada link internal untuk langsung memulai animasi bergulir
  useEffect(() => {
    const handleLinkClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) {
        return;
      }

      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || anchor.target === "_blank") return;

      try {
        const targetUrl = new URL(href, window.location.origin);
        if (targetUrl.origin !== window.location.origin) return;

        const currentFull = `${window.location.pathname}${window.location.search}`;
        const targetFull = `${targetUrl.pathname}${targetUrl.search}`;

        if (currentFull !== targetFull) {
          setIsNavigating(true);
        }
      } catch {
        // Abaikan jika URL tidak valid
      }
    };

    document.addEventListener("click", handleLinkClick);
    return () => document.removeEventListener("click", handleLinkClick);
  }, []);

  // Pengaman agar bar tidak terjebak jika navigasi dibatalkan
  useEffect(() => {
    if (!isNavigating) return;
    const timeout = window.setTimeout(() => setIsNavigating(false), 8000);
    return () => window.clearTimeout(timeout);
  }, [isNavigating]);

  if (!isNavigating && !forceShow) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-[var(--secondary)]/70"
    >
      <div className="animate-top-bar-glide h-full w-1/2 rounded-full bg-[var(--primary)] shadow-[0_0_8px_var(--primary)]" />
    </div>
  );
}

export default function TopRollingLoader({ forceShow = false }: { forceShow?: boolean }) {
  return (
    <Suspense fallback={null}>
      <RollingBarWatcher forceShow={forceShow} />
    </Suspense>
  );
}
