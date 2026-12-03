import Link from "next/link";
import NotFoundSearch from "@/components/NotFoundSearch";

export default function NotFound() {
  return (
    <main className="bg-page text-ink">
      <div className="max-w-[720px] mx-auto px-4 lg:px-8 pt-10 lg:pt-[72px] pb-16 lg:pb-[120px] flex flex-col items-center text-center gap-4">
        <span aria-hidden="true" className="font-display font-extrabold text-[96px] lg:text-[150px] leading-[0.9] tracking-[-0.04em] text-tint [-webkit-text-stroke:2px_var(--color-primary)]">404</span>
        <h1 className="font-display font-extrabold text-[30px] lg:text-[40px] leading-[1.08] tracking-[-0.02em]">We couldn&apos;t find that page</h1>
        <p className="text-base text-ink-muted max-w-[44ch]">The link may be old, or the page has moved. Try searching for a book, or head back to the shop.</p>
        <NotFoundSearch />
        <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
          <Link href="/books" className="h-[50px] px-5 rounded-xl bg-primary text-white font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#25168a]">Go to the shop<span className="material-symbols-outlined text-[20px]">arrow_forward</span></Link>
          <Link href="/" className="h-[50px] px-5 rounded-xl border border-line bg-white font-semibold inline-flex items-center justify-center hover:border-primary/50">Back to home</Link>
        </div>
      </div>
    </main>
  );
}
