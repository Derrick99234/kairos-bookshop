"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import Header, { Wordmark } from "./Header";
import { AUTH_ROUTES } from "./auth/AuthUI";

const footerCols = [
  { title: "Shop", links: [["All books", "/books"], ["Blog", "/blog"], ["About us", "/about"], ["Contact", "/contact"]] },
  { title: "Help", links: [["My orders", "/account/orders"], ["Shipping info", "/shipping-info"], ["Returns", "/returns"], ["Privacy policy", "/privacy-policy"], ["Terms of service", "/terms-of-service"]] },
];

export default function PageShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Admin, the focused auth pages and checkout (own minimal header) render without the site header/footer.
  const bare = pathname.startsWith("/admin") || AUTH_ROUTES.includes(pathname) || pathname === "/checkout";

  return (
    <>
      {!bare && <Header />}
      {children}
      {!bare && (
        <footer className="bg-white border-t border-line w-full mt-auto pt-14 pb-8">
          <div className="max-w-[1240px] mx-auto px-4 lg:px-8">
            <div className="grid grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1.4fr] gap-8">
              <div className="col-span-2 lg:col-span-1 flex flex-col gap-3.5">
                <Link href="/" aria-label="Kairos Bookshop home" className="self-start"><Wordmark /></Link>
                <p className="text-ink-muted text-[14.5px] max-w-[38ch]">The publishing arm of Gospel Pillars International, sharing kingdom knowledge with readers everywhere.</p>
                <div className="flex flex-wrap gap-4 text-sm font-medium">
                  <a href="https://www.youtube.com/@ArkofLightforallNations" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">YouTube</a>
                  <a href="https://www.facebook.com/arkoflightforallnations" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Facebook</a>
                  <a href="https://www.instagram.com/gospelpillars" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Instagram</a>
                  <a href="https://wa.me/2348135672235" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">WhatsApp</a>
                </div>
              </div>
              {footerCols.map((col) => (
                <div key={col.title}>
                  <h4 className="mb-3.5 text-xs tracking-[0.12em] uppercase text-ink-muted font-semibold">{col.title}</h4>
                  <ul className="flex flex-col gap-2.5 text-[14.5px]">
                    {col.links.map(([label, href]) => <li key={href}><Link href={href} className="text-ink hover:text-primary transition-colors">{label}</Link></li>)}
                  </ul>
                </div>
              ))}
              <div className="col-span-2 lg:col-span-1">
                <h4 className="mb-3.5 text-xs tracking-[0.12em] uppercase text-ink-muted font-semibold">Visit or call</h4>
                <ul className="flex flex-col gap-2.5 text-[14.5px] text-ink-muted">
                  <li className="flex gap-2.5"><span className="material-symbols-outlined text-[19px] text-primary">location_on</span>180 Freedom Way, after Renee Supermarket, off Admiralty Way, Lekki Phase 1, Lagos</li>
                  <li className="flex gap-2.5"><span className="material-symbols-outlined text-[19px] text-primary">call</span><a href="tel:+2348135672235" className="hover:text-ink">+234 813 567 2235</a></li>
                  <li className="flex gap-2.5"><span className="material-symbols-outlined text-[19px] text-primary">mail</span><a href="mailto:info@kairosbookshop.org" className="hover:text-ink">info@kairosbookshop.org</a></li>
                </ul>
              </div>
            </div>
            <div className="mt-11 pt-5 border-t border-line flex flex-wrap gap-3 justify-between text-[13px] text-ink-muted">
              <span>&copy; {new Date().getFullYear()} Kairos Bookshop · Gospel Pillars International</span>
              <span>Visa · Mastercard · Verve · Bank transfer, via Paystack</span>
            </div>
          </div>
        </footer>
      )}
    </>
  );
}
