"use client";

import { useEffect, useRef, useState } from "react";
import { audioLinkName, platformInfo, type AudioLink } from "@/lib/audiobook";

function ChannelRow({ link, big }: { link: AudioLink; big?: boolean }) {
  const info = platformInfo(link.platform);
  const name = audioLinkName(link);
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      role="menuitem"
      className="flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-ink hover:bg-tint-2 focus-visible:bg-tint-2 outline-none transition-colors"
    >
      <span className={`${big ? "w-10 h-10" : "w-9 h-9"} shrink-0 rounded-[10px] grid place-items-center text-white font-display font-extrabold text-[15px]`} style={{ background: info.color }} aria-hidden="true">
        {info.mark}
      </span>
      <span className="flex-1 min-w-0">
        <b className="block text-[15px] font-semibold truncate">{name}</b>
        <span className="text-[13px] text-ink-muted">Opens in {name}</span>
      </span>
      <span className="material-symbols-outlined text-[20px] text-ink-muted" aria-hidden="true">open_in_new</span>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** "Listen to the audiobook" button: dropdown on desktop, bottom sheet on mobile. Renders nothing without links. */
export default function AudiobookMenu({ links, title, cover }: { links: AudioLink[]; title: string; cover?: string }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: MouseEvent) => {
      // Desktop dropdown: close when clicking outside. The mobile sheet has its own backdrop.
      if (window.matchMedia("(min-width: 1024px)").matches && wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const mobile = !window.matchMedia("(min-width: 1024px)").matches;
    if (mobile) document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  if (!links.length) return null;
  const count = `${links.length} ${links.length === 1 ? "channel" : "channels"}`;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`w-full h-[52px] rounded-xl border bg-white text-ink text-[15px] font-semibold flex items-center gap-3 px-4 transition-colors ${open ? "border-primary" : "border-line hover:border-primary/50"}`}
      >
        <span className="material-symbols-outlined text-primary" aria-hidden="true">headphones</span>
        <span className="flex-1 text-left">Listen to the audiobook</span>
        <span className="text-[13px] font-medium text-ink-muted">{count}</span>
        <span className="material-symbols-outlined" aria-hidden="true">{open ? "expand_less" : "expand_more"}</span>
      </button>

      {/* Desktop dropdown */}
      {open && (
        <div role="menu" aria-label="Listen on" className="hidden lg:block absolute left-0 right-0 top-[calc(100%+8px)] z-30 bg-white border border-line rounded-2xl p-2 shadow-[0_24px_60px_-20px_rgba(26,14,110,0.35)]">
          <p className="mx-3 mt-1.5 mb-1 text-xs font-semibold tracking-[0.08em] uppercase text-[#8a86a3]">Listen on</p>
          {links.map((l) => <ChannelRow key={l.id ?? l.url} link={l} />)}
        </div>
      )}

      {/* Mobile bottom sheet */}
      <div className={`lg:hidden fixed inset-0 z-[100] transition-opacity duration-200 ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`} aria-hidden={!open}>
        <div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
        <div role="dialog" aria-modal="true" aria-label="Listen to the audiobook" className={`absolute inset-x-0 bottom-0 bg-white rounded-t-3xl px-3 pt-2 pb-6 max-h-[85%] overflow-y-auto transition-transform duration-200 ease-out ${open ? "translate-y-0" : "translate-y-full"}`}>
          <div className="w-10 h-1 rounded-full bg-line mx-auto mt-1.5 mb-3.5" />
          <div className="flex items-center gap-3.5 px-2 pb-4 mb-2 border-b border-line">
            {cover && <img src={cover} alt="" className="w-11 aspect-[3/4.4] object-cover rounded-[3px_6px_6px_3px]" />}
            <div className="flex-1 min-w-0">
              <b className="block text-base">Listen to the audiobook</b>
              <span className="text-[13px] text-ink-muted line-clamp-1 capitalize">{title.toLowerCase()}</span>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="w-10 h-10 grid place-items-center text-ink"><span className="material-symbols-outlined">close</span></button>
          </div>
          <div role="menu" aria-label="Listen on">
            {links.map((l) => <ChannelRow key={l.id ?? l.url} link={l} big />)}
          </div>
        </div>
      </div>
    </div>
  );
}
