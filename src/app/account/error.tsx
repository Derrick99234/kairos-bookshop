"use client";

import Link from "next/link";

export default function AccountError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="bg-page min-h-[70vh] grid place-items-center px-4 py-16 text-center">
      <div className="flex flex-col items-center gap-3 max-w-md">
        <span className="w-16 h-16 rounded-2xl bg-blush text-secondary grid place-items-center"><span className="material-symbols-outlined text-[32px]">error</span></span>
        <h1 className="font-display font-extrabold text-3xl tracking-[-0.02em]">We couldn&apos;t load your account</h1>
        <p className="text-ink-muted">Something went wrong on our side. Please try again.</p>
        <div className="flex gap-2.5 mt-2">
          <button onClick={reset} className="h-12 px-5 rounded-xl bg-primary text-white font-semibold hover:bg-[#25168a]">Try again</button>
          <Link href="/" className="h-12 px-5 rounded-xl border border-line bg-white font-semibold inline-flex items-center">Go home</Link>
        </div>
      </div>
    </main>
  );
}
