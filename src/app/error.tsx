"use client";

import Link from "next/link";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="bg-page text-ink min-h-[70vh] grid place-items-center px-4 py-16 text-center">
      <div className="flex flex-col items-center gap-3 max-w-md">
        <span className="w-16 h-16 rounded-2xl bg-blush text-secondary grid place-items-center"><span className="material-symbols-outlined text-[32px]">error</span></span>
        <h1 className="font-display font-extrabold text-[30px] lg:text-[36px] leading-[1.1] tracking-[-0.02em]">Something went wrong</h1>
        <p className="text-ink-muted">Sorry, this page didn&apos;t load properly. Please try again.</p>
        <div className="flex flex-col sm:flex-row gap-2.5 mt-2 w-full sm:w-auto">
          <button onClick={reset} className="h-12 px-5 rounded-xl bg-primary text-white font-semibold hover:bg-[#25168a]">Try again</button>
          <Link href="/" className="h-12 px-5 rounded-xl border border-line bg-white font-semibold inline-flex items-center justify-center">Go home</Link>
        </div>
      </div>
    </main>
  );
}
