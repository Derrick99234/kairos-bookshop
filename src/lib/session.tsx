"use client";

/**
 * Sign-in state for the shop, backed by the PHP API (/api/auth/...).
 * Same names and shapes as the next-auth/react functions it replaces (useSession, signIn, signOut,
 * SessionProvider), so pages only had to change their import line.
 */

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export interface SessionUser {
  id: string;
  name?: string | null;
  email?: string | null;
  role?: string;
  image?: string;
}
export interface Session {
  user: SessionUser;
}
type Status = "loading" | "authenticated" | "unauthenticated";

interface SessionState {
  data: Session | null;
  status: Status;
  /** Re-reads the session from the server. The argument next-auth took is accepted and ignored: the server already has the change. */
  update: (data?: unknown) => Promise<Session | null>;
}

const SESSION_CHANGED = "kairos:session-changed";

const SessionContext = createContext<SessionState>({
  data: null,
  status: "loading",
  update: async () => null,
});

async function fetchSession(): Promise<Session | null> {
  try {
    const res = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) return null;
    const body = await res.json();
    return body?.user ? { user: body.user } : null;
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Session | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  const update = useCallback(async (_data?: unknown) => { // eslint-disable-line @typescript-eslint/no-unused-vars
    const s = await fetchSession();
    setData(s);
    setStatus(s ? "authenticated" : "unauthenticated");
    return s;
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = () => fetchSession().then((s) => {
      if (!active) return;
      setData(s);
      setStatus(s ? "authenticated" : "unauthenticated");
    });
    refresh();
    // signIn/signOut below announce changes, so every part of the page updates at once.
    const onChange = () => { refresh(); };
    window.addEventListener(SESSION_CHANGED, onChange);
    return () => { active = false; window.removeEventListener(SESSION_CHANGED, onChange); };
  }, []);

  return <SessionContext.Provider value={{ data, status, update }}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}

type CredentialsOptions = { email: string; password: string; redirect?: false };
type GoogleOptions = { redirectTo?: string; callbackUrl?: string };

/**
 * signIn("credentials", { email, password, redirect: false }) → { ok, error }
 * signIn("google", { redirectTo }) → leaves the page for Google's sign-in.
 */
export async function signIn(provider: "credentials", options: CredentialsOptions): Promise<{ ok: boolean; error: string | null }>;
export async function signIn(provider: "google", options?: GoogleOptions): Promise<void>;
export async function signIn(provider: "credentials" | "google", options?: CredentialsOptions | GoogleOptions): Promise<{ ok: boolean; error: string | null } | void> {
  if (provider === "google") {
    const o = (options ?? {}) as GoogleOptions;
    const back = o.redirectTo || o.callbackUrl || "/account";
    window.location.href = `/api/auth/signin/google?callbackUrl=${encodeURIComponent(back)}`;
    return;
  }
  const { email, password } = options as CredentialsOptions;
  try {
    const res = await fetch("/api/auth/signin", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { ok: false, error: body?.error || "CredentialsSignin" };
    }
    window.dispatchEvent(new Event(SESSION_CHANGED));
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: "NetworkError" };
  }
}

/** Signs out, then goes to callbackUrl (default: reload the current page, as next-auth did). */
export async function signOut(options?: { callbackUrl?: string }) {
  await fetch("/api/auth/signout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
  window.dispatchEvent(new Event(SESSION_CHANGED));
  window.location.href = options?.callbackUrl || window.location.href;
}
