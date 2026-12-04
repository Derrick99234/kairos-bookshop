/** Kairos Bookshop's official contact details and social accounts, shared by the footer and Contact page. */

export const WHATSAPP_URL = "https://wa.me/2348135672235";

export const ADDRESSES = [
  { name: "Ark of Light", lines: "11 Kudirat Abiola Way, Alausa, Ikeja, Lagos" },
  { name: "", lines: "180 Freedom Way, after Renee Supermarket, off Admiralty Way, Lekki Phase 1, Lagos" },
];

type Network = "whatsapp" | "instagram" | "facebook" | "tiktok";

export const SOCIAL_LINKS: { id: Network; label: string; href: string }[] = [
  { id: "whatsapp", label: "WhatsApp", href: WHATSAPP_URL },
  { id: "instagram", label: "Instagram", href: "https://www.instagram.com/kairosbookshop/" },
  { id: "facebook", label: "Facebook", href: "https://www.facebook.com/kairosbookshop/" },
  { id: "tiktok", label: "TikTok", href: "https://www.tiktok.com/@kairos_bookshop" },
];

/** Brand marks drawn as outline icons (Tabler "brand" set) so they sit well beside the Material icons. */
const PATHS: Record<Network, string[]> = {
  whatsapp: ["M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21", "M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1"],
  instagram: ["M4 8a4 4 0 0 1 4 -4h8a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-8a4 4 0 0 1 -4 -4z", "M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0", "M16.5 7.5v.01"],
  facebook: ["M7 10v4h3v7h4v-7h3l1 -4h-4v-2a1 1 0 0 1 1 -1h3v-4h-3a5 5 0 0 0 -5 5v2h-3"],
  tiktok: ["M21 7.917v4.034a9.948 9.948 0 0 1 -5 -1.951v4.5a6.5 6.5 0 1 1 -8 -6.326v4.326a2.5 2.5 0 1 0 4 2v-11.5h4.083a6.005 6.005 0 0 0 4.917 4.917z"],
};

export function SocialIcon({ id, className = "w-5 h-5" }: { id: Network; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {PATHS[id].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

/** Row of round icon links to the social accounts. */
export function SocialLinks({ className = "" }: { className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {SOCIAL_LINKS.map((s) => (
        <li key={s.id}>
          <a
            href={s.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Kairos Bookshop on ${s.label}`}
            title={s.label}
            className="w-11 h-11 rounded-full border border-line bg-white text-primary grid place-items-center hover:bg-tint hover:border-tint transition-colors"
          >
            <SocialIcon id={s.id} />
          </a>
        </li>
      ))}
    </ul>
  );
}
