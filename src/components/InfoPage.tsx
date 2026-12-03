import Link from "next/link";

const PAGES = [
  { href: "/shipping-info", label: "Shipping information" },
  { href: "/returns", label: "Returns & refunds" },
  { href: "/privacy-policy", label: "Privacy policy" },
  { href: "/terms-of-service", label: "Terms of service" },
];

/** Shared layout for the help / policy pages. Server component. */
export default function InfoPage({ current, title, updated, children }: { current: string; title: string; updated?: string; children: React.ReactNode }) {
  return (
    <main className="bg-page text-ink">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-5 lg:pt-10 pb-14 lg:pb-24 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-16 lg:items-start">
        <aside className="hidden lg:flex flex-col gap-1 sticky top-24">
          <span className="px-3.5 pb-2 text-[12.5px] font-semibold tracking-[0.08em] uppercase text-ink-muted">Help</span>
          <nav aria-label="Help pages" className="flex flex-col gap-1">
            {PAGES.map((p) => (
              <Link key={p.href} href={p.href} aria-current={p.href === current ? "page" : undefined}
                className={`px-3.5 py-2.5 rounded-[10px] text-[15px] transition-colors ${p.href === current ? "bg-tint text-primary font-semibold" : "text-ink font-medium hover:bg-tint-2"}`}>{p.label}</Link>
            ))}
          </nav>
          <div className="mt-5 rounded-[20px] bg-white border border-line p-[18px] flex flex-col gap-1.5">
            <b className="text-[15px]">Still need help?</b>
            <p className="text-sm text-ink-muted">Our team replies within one working day.</p>
            <Link href="/contact" className="font-semibold text-[14.5px] text-primary">Contact us</Link>
          </div>
        </aside>

        <div className="max-w-[760px] min-w-0">
          <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-2 text-[13.5px] text-ink-muted mb-3.5">
            <Link href="/" className="text-primary">Home</Link><span className="material-symbols-outlined text-[16px] text-[#8a86a3]">chevron_right</span><span>{title}</span>
          </nav>
          <h1 className="font-display font-extrabold text-[30px] lg:text-[44px] leading-[1.06] tracking-[-0.02em]">{title}</h1>
          {updated && <p className="mt-2 text-[13.5px] lg:text-sm text-ink-muted">Last updated {updated}</p>}

          <nav aria-label="Help pages" className="lg:hidden flex gap-[22px] overflow-x-auto no-scrollbar border-b border-line -mx-4 px-4 mt-4">
            {PAGES.map((p) => (
              <Link key={p.href} href={p.href} aria-current={p.href === current ? "page" : undefined}
                className={`shrink-0 py-3 text-[14.5px] ${p.href === current ? "font-semibold text-ink border-b-2 border-primary -mb-px" : "font-medium text-ink-muted"}`}>{p.label}</Link>
            ))}
          </nav>

          <div className="h-px bg-line my-6 hidden lg:block" />
          <div className="flex flex-col gap-8 mt-6 lg:mt-0 text-[15.5px] lg:text-[16.5px] leading-[1.7] text-ink-muted">{children}</div>
        </div>
      </div>
    </main>
  );
}

export function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="font-display font-bold text-[21px] lg:text-2xl leading-[1.2] text-ink">{title}</h2>
      {children}
    </section>
  );
}
