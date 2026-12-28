"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { useTexts } from "@/lib/i18n/client";

const REFRESH_AFTER = 60_000;
const COUNTED = "notifications-counted";

// The notifications page has just counted, so the bell shows the same number at once.
export function TellBell({ count }: { count: number }) {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(COUNTED, { detail: count }));
  }, [count]);
  return null;
}

export function NotificationBell() {
  return (
    <Suspense fallback={<BellLink count={0} />}>
      <LiveBell />
    </Suspense>
  );
}

// Asks again after every page, when the person comes back to the app, and each minute
// while the app is visible.
function LiveBell() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch("/notifications/unread", {
          signal: request.signal,
        });
        // After signing out the answer is the sign-in page.
        if (response.redirected || !response.ok) return;
        setCount((await response.json()).count);
      } catch {
        // Without a connection the last known number stays.
      }
    };
    void refresh();
    const timer = setInterval(refresh, REFRESH_AFTER);
    const show = (event: Event) => setCount((event as CustomEvent).detail);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener(COUNTED, show);
    return () => {
      request.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener(COUNTED, show);
    };
  }, [pathname]);

  return <BellLink count={count} />;
}

function BellLink({ count }: { count: number }) {
  const t = useTexts().notifications;
  return (
    <Link
      href="/notifications"
      aria-label={count ? `${t.title}: ${t.unread(count)}` : t.title}
      className={buttonVariants({
        variant: "ghost",
        size: "icon",
        className: "relative ml-auto",
      })}
    >
      <Bell aria-hidden />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute top-0.5 right-0.5 min-w-4.5 rounded-full bg-danger px-1 text-center text-xs leading-4.5 text-white tabular-nums"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
