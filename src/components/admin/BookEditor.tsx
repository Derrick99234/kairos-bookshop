"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AUDIO_PLATFORMS, type AudioLink } from "@/lib/audiobook";
import { useCurrency } from "@/lib/useCurrency";
import { api, btnDanger, btnPrimary, btnSecondary, btnSm, card, Cover, Field, Icon, input, naira, PageHeader, Status, Switch, textarea, uploadFile, useFilePicker, useToast } from "./ui";

interface Variant { id?: string; format: string; price: number; comparePrice: number; priceUsd: number; comparePriceUsd: number; stock: number; sku: string; downloadUrl: string }
export interface EditorBook {
  id: string; slug: string; title: string; author: string; description: string; isbn: string; pages: number;
  categoryId: string; imageUrl: string; images: string; featured: boolean; published: boolean;
  variants: Variant[]; audioLinks: AudioLink[]; _count?: { orderItems: number };
}

interface Format { on: boolean; price: string; comparePrice: string; priceUsd: string; comparePriceUsd: string; stock: string; sku: string; downloadUrl: string }
const emptyFormat = (on: boolean): Format => ({ on, price: "", comparePrice: "", priceUsd: "", comparePriceUsd: "", stock: "", sku: "", downloadUrl: "" });
const fromVariant = (v?: Variant): Format => v ? {
  on: true, price: v.price ? String(v.price) : "", comparePrice: v.comparePrice ? String(v.comparePrice) : "",
  priceUsd: v.priceUsd ? String(v.priceUsd) : "", comparePriceUsd: v.comparePriceUsd ? String(v.comparePriceUsd) : "",
  stock: String(v.stock ?? 0), sku: v.sku ?? "", downloadUrl: v.downloadUrl ?? "",
} : emptyFormat(false);
const num = (s: string) => Number(String(s).replace(/,/g, "")) || 0;
const fileName = (url: string) => (url.includes("drive.google.com") ? "PDF on Google Drive" : decodeURIComponent(url.split("/").pop() || "PDF"));

export default function BookEditor({ book, featuredCount }: { book: EditorBook | null; featuredCount: number }) {
  const router = useRouter();
  const toast = useToast();
  const { usdRate } = useCurrency();
  const isNew = !book;

  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [title, setTitle] = useState(book?.title ?? "");
  const [author, setAuthor] = useState(book?.author ?? "Dr. Isaiah Macwealth");
  const [categoryId, setCategoryId] = useState(book?.categoryId ?? "");
  const [description, setDescription] = useState(book?.description ?? "");
  const [isbn, setIsbn] = useState(book?.isbn ?? "");
  const [pages, setPages] = useState(book?.pages ? String(book.pages) : "");
  const [imageUrl, setImageUrl] = useState(book?.imageUrl ?? "");
  const [images, setImages] = useState<string[]>(() => { try { const a = JSON.parse(book?.images || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } });
  const [soft, setSoft] = useState<Format>(book ? fromVariant(book.variants.find((v) => v.format === "SOFTCOPY")) : emptyFormat(true));
  const [print, setPrint] = useState<Format>(fromVariant(book?.variants.find((v) => v.format === "HARDCOPY")));
  const [audio, setAudio] = useState<AudioLink[]>(book?.audioLinks ?? []);
  const [audioOn, setAudioOn] = useState((book?.audioLinks?.length ?? 0) > 0);
  const [published, setPublished] = useState(book?.published ?? false);
  const [featured, setFeatured] = useState(book?.featured ?? false);
  const [usdOpen, setUsdOpen] = useState(!!(book?.variants.some((v) => v.priceUsd > 0)));
  const [uploading, setUploading] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => { api<{ id: string; name: string }[]>("/api/admin/categories").then(setCategories).catch(() => {}); }, []);

  const payload = useMemo(() => ({
    title: title.trim(), author: author.trim(), categoryId, description, isbn: isbn.trim(), pages: Math.floor(num(pages)),
    imageUrl, images: JSON.stringify(images), featured,
    variants: [
      ...(soft.on ? [{ format: "SOFTCOPY", price: num(soft.price), comparePrice: num(soft.comparePrice), priceUsd: usdOpen ? num(soft.priceUsd) : 0, comparePriceUsd: usdOpen ? num(soft.comparePriceUsd) : 0, stock: 0, sku: "", downloadUrl: soft.downloadUrl }] : []),
      ...(print.on ? [{ format: "HARDCOPY", price: num(print.price), comparePrice: num(print.comparePrice), priceUsd: usdOpen ? num(print.priceUsd) : 0, comparePriceUsd: usdOpen ? num(print.comparePriceUsd) : 0, stock: Math.floor(num(print.stock)), sku: print.sku.trim(), downloadUrl: "" }] : []),
    ],
    audioLinks: audioOn ? audio.filter((l) => l.url.trim()).map((l, i) => ({ ...l, sortOrder: i })) : [],
  }), [title, author, categoryId, description, isbn, pages, imageUrl, images, featured, soft, print, audio, audioOn, usdOpen]);

  const [saved, setSaved] = useState(() => JSON.stringify(payload));
  const dirty = JSON.stringify(payload) !== saved;

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const checks = [
    { label: "Title", ok: !!title.trim() },
    { label: "Description", ok: description.trim().length >= 40 },
    { label: "Category", ok: !!categoryId },
    { label: "Cover image", ok: !!imageUrl },
    { label: "At least one format with a price", ok: (soft.on && num(soft.price) > 0) || (print.on && num(print.price) > 0) },
    ...(soft.on ? [{ label: "PDF for the softcopy", ok: !!soft.downloadUrl, key: "pdf" }] : []),
  ];
  const ready = checks.every((c) => c.ok);
  const left = checks.filter((c) => !c.ok).length;

  async function save(nextPublished = published, message?: string) {
    if (!title.trim()) return toast("Give the book a title first.", "error");
    if (!categoryId) return toast("Choose a category.", "error");
    if (!payload.variants.length) return toast("Turn on at least one format: softcopy or printed copy.", "error");
    setSaving(true);
    try {
      const body = { ...payload, published: nextPublished };
      if (isNew) {
        const created = await api<{ slug: string }>("/api/admin/books", { method: "POST", json: body });
        toast(message ?? "Book saved");
        router.replace(`/admin/books/${created.slug}`);
        return;
      }
      await api(`/api/admin/books/${book!.slug}`, { method: "PUT", json: body });
      setPublished(nextPublished);
      setSaved(JSON.stringify(payload));
      toast(message ?? "Changes saved");
    } catch (e) { toast((e as Error).message, "error"); }
    setSaving(false);
  }

  async function upload(file: File, kind: "cover" | "photo" | "pdf") {
    if (kind === "pdf" && file.type !== "application/pdf") return toast("That file isn't a PDF.", "error");
    if (kind === "pdf" && file.size > 50 * 1024 * 1024) return toast("The PDF is over 50 MB. Compress it and try again.", "error");
    if (kind !== "pdf" && !file.type.startsWith("image/")) return toast("Choose a JPG or PNG image.", "error");
    setUploading(kind);
    try {
      const url = await uploadFile(file, kind === "pdf" ? "pdf" : "cover");
      if (kind === "cover") setImageUrl(url);
      if (kind === "photo") setImages((xs) => [...xs, url]);
      if (kind === "pdf") setSoft((s) => ({ ...s, downloadUrl: url }));
      toast(kind === "pdf" ? `${file.name} uploaded. Save to keep it.` : "Image uploaded. Save to keep it.");
    } catch (e) { toast((e as Error).message, "error"); }
    setUploading(null);
  }

  const coverPicker = useFilePicker("image/*", (f) => upload(f, "cover"));
  const photoPicker = useFilePicker("image/*", (f) => upload(f, "photo"));
  const pdfPicker = useFilePicker("application/pdf", (f) => upload(f, "pdf"));

  async function remove() {
    try {
      await api(`/api/admin/books/${book!.slug}`, { method: "DELETE" });
      toast("Book deleted");
      router.push("/admin/books");
    } catch (e) { toast((e as Error).message, "error"); setConfirmDelete(false); }
  }

  const categoryName = categories.find((c) => c.id === categoryId)?.name ?? "No category";
  const previewPrice = Math.min(...[soft.on && num(soft.price), print.on && num(print.price)].filter((n): n is number => typeof n === "number" && n > 0), Infinity);
  const formatsLabel = [soft.on && "Softcopy", print.on && "Printed", audioOn && audio.length && "Audiobook"].filter(Boolean).join(" · ");
  const full = featuredCount >= 4 && !book?.featured;

  const priceRow = (f: Format, set: (f: Format) => void, label: string) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      <Field label="Price (₦)" help={num(f.price) > 0 && !usdOpen ? <>Shown in dollars as ${(num(f.price) / usdRate).toFixed(2)}. <button type="button" onClick={() => setUsdOpen(true)} className="font-semibold text-primary hover:underline">Set a dollar price</button></> : undefined}>
        <input className={input} inputMode="numeric" value={f.price} onChange={(e) => set({ ...f, price: e.target.value })} placeholder="e.g. 3500" aria-label={`${label} price in naira`} />
      </Field>
      <Field label="Was-price (₦)" optional help="Shown crossed out next to the price.">
        <input className={input} inputMode="numeric" value={f.comparePrice} onChange={(e) => set({ ...f, comparePrice: e.target.value })} placeholder="e.g. 5000" />
      </Field>
      {usdOpen && <>
        <Field label="Price ($)" optional help="Leave empty to convert from naira."><input className={input} inputMode="decimal" value={f.priceUsd} onChange={(e) => set({ ...f, priceUsd: e.target.value })} /></Field>
        <Field label="Was-price ($)" optional><input className={input} inputMode="decimal" value={f.comparePriceUsd} onChange={(e) => set({ ...f, comparePriceUsd: e.target.value })} /></Field>
      </>}
    </div>
  );

  const formatHead = (icon: string, title: string, help: string, on: boolean, set: (v: boolean) => void, tint = on) => (
    <div className="flex gap-3.5 items-start">
      <span className={`w-10 h-10 rounded-xl grid place-items-center shrink-0 ${tint ? "bg-tint text-primary" : "bg-tint-2 text-ink-muted"}`}><Icon name={icon} /></span>
      <div className="flex-1 min-w-0"><p className="text-[15px] font-semibold">{title}</p><p className="mt-0.5 text-[12.5px] text-ink-muted">{help}</p></div>
      <Switch checked={on} onChange={set} label={title} />
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      {coverPicker.inputEl}{photoPicker.inputEl}{pdfPicker.inputEl}
      <PageHeader
        crumbs={[{ label: "Books", href: "/admin/books" }, { label: isNew ? "New book" : book!.title }]}
        title={isNew ? "Add a book" : <span className="capitalize">{book!.title.toLowerCase()}</span>}
        description={isNew ? "Fill in the details, add the cover and PDF, then put it on the store." : undefined}
        actions={<>
          <span className="text-[13px] text-ink-muted">{saving ? "Saving…" : dirty ? "Unsaved changes" : isNew ? "" : "All changes saved"}</span>
          {!isNew && <a href={`/books/${book!.slug}`} target="_blank" rel="noopener" className={btnSecondary}><Icon name="open_in_new" />View on store</a>}
          <button type="button" className={btnPrimary} disabled={saving || (!dirty && !isNew)} onClick={() => save()}>{isNew ? "Save book" : "Save changes"}</button>
        </>}
      />
      {!isNew && (
        <Status tone={published ? "green" : "muted"} icon={published ? "check_circle" : "visibility_off"} className="-mt-2 !text-[14.5px]">
          {published ? "On the store — customers can buy it" : "Hidden — customers can't see it"}
        </Status>
      )}

      <div className="flex flex-wrap gap-5 items-start">
        <div className="flex-[999_1_540px] min-w-0 flex flex-col gap-5">
          <section aria-labelledby="s1" className={`${card} p-5 sm:p-6 flex flex-col gap-4`}>
            <div><h2 id="s1" className="text-[17px] font-bold">1. About the book</h2><p className="mt-1 text-[12.5px] text-ink-muted">This is what customers read on the book page.</p></div>
            <Field label="Title"><input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. The Key of Revival" /></Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="Author"><input className={input} value={author} onChange={(e) => setAuthor(e.target.value)} /></Field>
              <Field label="Category" help="Each book sits in one category on the shop.">
                <select className={input} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">Choose a category</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Description" help="Use blank lines between paragraphs. Start a line with “•” for a bullet point.">
              <textarea rows={7} className={textarea} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <details open={!!(isbn || pages)}>
              <summary className="cursor-pointer text-sm font-semibold text-primary">More details (ISBN, number of pages)</summary>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-3.5">
                <Field label="ISBN" optional><input className={input} value={isbn} onChange={(e) => setIsbn(e.target.value)} placeholder="978-…" /></Field>
                <Field label="Pages" optional><input className={input} inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value)} placeholder="e.g. 184" /></Field>
              </div>
            </details>
          </section>

          <section aria-labelledby="s2" className={`${card} p-5 sm:p-6 flex flex-col gap-4`}>
            <div><h2 id="s2" className="text-[17px] font-bold">2. Cover and photos</h2><p className="mt-1 text-[12.5px] text-ink-muted">JPG or PNG, at least 800 px tall. The cover shows everywhere; extra photos show on the book page.</p></div>
            <div className="flex flex-wrap gap-3.5 items-end">
              <div className="flex flex-col gap-2">
                {imageUrl ? <Cover src={imageUrl} className="w-[132px] h-[186px] !rounded-[4px_8px_8px_4px]" /> : (
                  <button type="button" onClick={coverPicker.open} className="w-[132px] h-[186px] rounded-lg border-[1.5px] border-dashed border-[#c9c4ff] bg-page text-primary flex flex-col items-center justify-center gap-1.5 text-[13px] font-semibold">
                    <Icon name="add_photo_alternate" />{uploading === "cover" ? "Uploading…" : "Add cover"}
                  </button>
                )}
                {imageUrl && <span className="flex gap-1.5">
                  <button type="button" className={`${btnSecondary} !h-[34px] !px-2.5 !text-[13px]`} onClick={coverPicker.open} disabled={!!uploading}>{uploading === "cover" ? "Uploading…" : "Replace"}</button>
                  <button type="button" className={`${btnSecondary} !h-[34px] !px-2.5`} onClick={() => setImageUrl("")} aria-label="Remove cover"><Icon name="delete" className="!text-[18px]" /></button>
                </span>}
              </div>
              {images.map((src) => (
                <div key={src} className="relative">
                  <Cover src={src} className="w-[104px] h-[146px]" />
                  <button type="button" onClick={() => setImages((xs) => xs.filter((x) => x !== src))} aria-label="Remove photo" className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-white border border-line grid place-items-center shadow"><Icon name="close" className="!text-[16px]" /></button>
                </div>
              ))}
              <button type="button" onClick={photoPicker.open} disabled={!!uploading} className="w-[104px] h-[146px] rounded-lg border-[1.5px] border-dashed border-[#c9c4ff] bg-page text-primary flex flex-col items-center justify-center gap-1.5 text-[13px] font-semibold">
                <Icon name="add_photo_alternate" />{uploading === "photo" ? "Uploading…" : "Add photo"}
              </button>
            </div>
          </section>

          <section aria-labelledby="s3" className={`${card} px-5 sm:px-6 pt-5 sm:pt-6 pb-2`}>
            <div><h2 id="s3" className="text-[17px] font-bold">3. Formats and prices</h2><p className="mt-1 text-[12.5px] text-ink-muted">Turn on each way people can get this book. Prices are in naira; dollar prices follow your exchange rate unless you set your own.</p></div>

            <div className="border-t border-[#efedf6] mt-4 py-[18px]">
              {formatHead("picture_as_pdf", "Softcopy (PDF)", "Goes to the buyer's library straight after payment. No stock to manage.", soft.on, (v) => setSoft({ ...soft, on: v }))}
              {soft.on && (
                <div className="mt-4 sm:ml-[54px] flex flex-col gap-3.5">
                  {priceRow(soft, setSoft, "Softcopy")}
                  {soft.downloadUrl ? (
                    <div className="flex flex-wrap items-center gap-3.5 p-3.5 border border-line rounded-xl">
                      <Icon name="task" fill className="text-[#157347] !text-[26px]" />
                      <div className="flex-[1_1_200px] min-w-0"><p className="text-[14.5px] font-semibold truncate">{fileName(soft.downloadUrl)}</p><p className="text-[12.5px] text-ink-muted">Buyers download this file.</p></div>
                      <a href={soft.downloadUrl} target="_blank" rel="noopener" className={`${btnSecondary} ${btnSm}`}>Open</a>
                      <button type="button" className={`${btnSecondary} ${btnSm}`} onClick={pdfPicker.open} disabled={!!uploading}>{uploading === "pdf" ? "Uploading…" : "Replace"}</button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3.5 p-4 border-[1.5px] border-dashed border-[#e8a29c] rounded-xl bg-[#fff8f7]">
                      <Icon name="upload_file" className="text-secondary !text-[28px]" />
                      <div className="flex-[1_1_220px] min-w-0"><p className="text-[14.5px] font-semibold">Upload the PDF buyers will download</p><p className="text-[12.5px] text-ink-muted">Needed before this book can go on the store. Up to 50 MB.</p></div>
                      <button type="button" className={btnPrimary} onClick={pdfPicker.open} disabled={!!uploading}><Icon name="upload" />{uploading === "pdf" ? "Uploading…" : "Upload PDF"}</button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-[#efedf6] py-[18px]">
              {formatHead("import_contacts", "Printed copy", "You ship it. Customers are told delivery fees depend on the destination and to contact support.", print.on, (v) => setPrint({ ...print, on: v }))}
              {print.on && (
                <div className="mt-4 sm:ml-[54px] flex flex-col gap-3.5">
                  {priceRow(print, setPrint, "Printed copy")}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Field label="Copies in stock" help={num(print.stock) <= 5 ? "Low stock shows on your home screen." : "We warn you at 5 left."}><input className={input} inputMode="numeric" value={print.stock} onChange={(e) => setPrint({ ...print, stock: e.target.value })} /></Field>
                    <Field label="SKU" optional><input className={input} value={print.sku} onChange={(e) => setPrint({ ...print, sku: e.target.value })} placeholder="Your own code" /></Field>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-[#efedf6] py-[18px]">
              {formatHead("headphones", "Audiobook links", "Point listeners to Spotify, Audible, YouTube and others. Not sold here.", audioOn, (v) => { setAudioOn(v); if (v && !audio.length) setAudio([{ platform: "spotify", label: "", url: "" }]); })}
              {audioOn && (
                <div className="mt-4 sm:ml-[54px] flex flex-col gap-2.5">
                  {audio.map((l, i) => (
                    <div key={i} className="grid grid-cols-[minmax(0,160px)_minmax(0,1fr)_40px] gap-2.5 items-center">
                      <select aria-label="Platform" className={input} value={l.platform} onChange={(e) => setAudio(audio.map((x, j) => (j === i ? { ...x, platform: e.target.value } : x)))}>
                        {AUDIO_PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                      </select>
                      <input aria-label="Link" className={input} type="url" inputMode="url" placeholder="https://…" value={l.url} onChange={(e) => setAudio(audio.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
                      <button type="button" aria-label="Remove link" onClick={() => setAudio(audio.filter((_, j) => j !== i))} className="w-10 h-10 grid place-items-center text-ink-muted hover:text-ink"><Icon name="close" /></button>
                      {l.platform === "other" && <input aria-label="Name shown to customers" className={`${input} col-span-3`} placeholder="Name shown to customers, e.g. Church app" value={l.label ?? ""} onChange={(e) => setAudio(audio.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />}
                    </div>
                  ))}
                  <button type="button" className={`${btnSecondary} ${btnSm} self-start`} onClick={() => setAudio([...audio, { platform: "spotify", label: "", url: "" }])}><Icon name="add" className="!text-[18px]" />Add another link</button>
                </div>
              )}
            </div>
          </section>

          {!isNew && (
            <section className="flex flex-wrap items-center gap-3 px-1">
              {confirmDelete ? (
                <>
                  <span className="text-sm">Delete this book for good?</span>
                  <button type="button" className={`${btnDanger} ${btnSm}`} onClick={remove}>Yes, delete</button>
                  <button type="button" className={`${btnSecondary} ${btnSm}`} onClick={() => setConfirmDelete(false)}>Keep it</button>
                </>
              ) : (
                <button type="button" className="text-sm font-semibold text-secondary hover:underline" onClick={() => setConfirmDelete(true)}>Delete this book</button>
              )}
              {(book?._count?.orderItems ?? 0) > 0 && <span className="text-[12.5px] text-ink-muted">It has been ordered, so you can only hide it.</span>}
            </section>
          )}
        </div>

        <aside className="flex-[1_1_300px] min-w-0 flex flex-col gap-5 lg:sticky lg:top-6">
          <section aria-labelledby="pv" className={`${card} p-5`}>
            <h2 id="pv" className="text-[15px] font-bold mb-3.5">How it looks on the shop</h2>
            <div className="flex gap-3.5">
              <Cover src={imageUrl} className="w-24 h-[134px] !rounded-[4px_7px_7px_4px]" />
              <div className="flex flex-col gap-1 min-w-0">
                <span className="text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ink-muted">{categoryName}</span>
                <span className="text-[15px] font-semibold leading-snug capitalize">{(title || "Book title").toLowerCase()}</span>
                <span className="text-[13px] text-ink-muted">{formatsLabel || "No formats yet"}</span>
                {previewPrice < Infinity && <span className="text-base font-bold mt-1">{soft.on && print.on ? "from " : ""}{naira(previewPrice)}</span>}
              </div>
            </div>
          </section>

          <section aria-labelledby="rd" className={`${card} p-5`}>
            <h2 id="rd" className="text-[15px] font-bold">Ready to sell?</h2>
            <p className="mt-1 mb-3.5 text-[12.5px] text-ink-muted">{ready ? "Everything is in place." : `${left} ${left === 1 ? "thing" : "things"} left before customers can buy it.`}</p>
            <ul className="flex flex-col gap-2.5">
              {checks.map((c) => (
                <li key={c.label} className={`flex items-center gap-2.5 text-sm ${c.ok ? "text-ink" : "text-secondary font-semibold"}`}><Icon name={c.ok ? "check_circle" : "error"} fill className="!text-[19px]" />{c.label}</li>
              ))}
            </ul>
            <div className="border-t border-[#efedf6] mt-4 pt-4 flex flex-col gap-2.5">
              {published ? (
                <button type="button" className={btnSecondary} disabled={saving} onClick={() => save(false, "Hidden from the store")}>Hide from the store</button>
              ) : (
                <button type="button" className={btnPrimary} disabled={saving || !ready} onClick={() => save(true, "It's on the store")}>Put on the store</button>
              )}
              <p className="text-center text-[12.5px] text-ink-muted">{published ? "Hiding keeps the book and its orders; it just leaves the shop." : ready ? "It appears on the shop straight away." : checks.find((c) => !c.ok)?.label === "PDF for the softcopy" ? "Upload the PDF first." : "Finish the list above first."}</p>
              <label className="flex gap-2.5 items-start text-[13.5px] text-[#3d3a55] mt-1">
                <input type="checkbox" className="w-[18px] h-[18px] accent-primary mt-px" checked={featured} disabled={full} onChange={(e) => setFeatured(e.target.checked)} />
                <span>Feature on the homepage
                  <span className="block text-[12.5px] text-ink-muted">{full ? <>All 4 spots are taken. <Link href="/admin/books#homepage" className="font-semibold text-primary">Manage homepage picks</Link></> : `${featuredCount + (featured && !book?.featured ? 1 : 0) - (!featured && book?.featured ? 1 : 0)} of 4 spots used`}</span>
                </span>
              </label>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
