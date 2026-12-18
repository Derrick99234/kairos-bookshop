"use client";

import { usePathname } from "next/navigation";
import { useCallback, useSyncExternalStore } from "react";

/**
 * One part of the address, read in the browser: usePathParam(1) on /books/the-key-of-revival
 * gives "the-key-of-revival". Undefined until the page has loaded.
 *
 * Why not useParams(): the site is exported as static files, so each per-item page (/books/…,
 * /blog/…, …) is built once as a template at "/books/_/" and the server's .htaccess serves that
 * template for every book. useParams() would always say "_"; the address bar has the real value.
 */
export function usePathParam(position: number): string | undefined {
  const pathname = usePathname(); // re-read when moving between items without a full reload

  const read = useCallback(() => {
    void pathname;
    const part = window.location.pathname.split("/").filter(Boolean)[position];
    return part && part !== "_" ? decodeURIComponent(part) : undefined;
  }, [pathname, position]);

  // The prebuilt HTML has no id, so the first render matches it; the browser value follows.
  return useSyncExternalStore(subscribe, read, () => undefined);
}

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}
