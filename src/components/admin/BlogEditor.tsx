"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BLOG_CATEGORIES, decodeEntities } from "./text";
import { api, btnDanger, btnPrimary, btnSecondary, btnSm, card, Field, Icon, input, PageHeader, textarea, uploadFile, useFilePicker, useToast } from "./ui";

export interface Post { id: string; title: string; slug: string; excerpt: string; content: string; author: string; category: string; imageUrl: string; published: boolean; updatedAt?: string }

const slugify = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

const TOOLS: { icon: string; label: string; run: () => void }[] = [
  { icon: "title", label: "Heading", run: () => document.execCommand("formatBlock", false, "h2") },
  { icon: "notes", label: "Normal text", run: () => document.execCommand("formatBlock", false, "p") },
  { icon: "format_bold", label: "Bold", run: () => document.execCommand("bold") },
  { icon: "format_italic", label: "Italic", run: () => document.execCommand("italic") },
  { icon: "format_list_bulleted", label: "Bulleted list", run: () => document.execCommand("insertUnorderedList") },
  { icon: "format_list_numbered", label: "Numbered list", run: () => document.execCommand("insertOrderedList") },
  { icon: "format_quote", label: "Quote or scripture", run: () => document.execCommand("formatBlock", false, "blockquote") },
];

export default function BlogEditor({ post }: { post: Post | null }) {
  const router = useRouter();
  const toast = useToast();
  const isNew = !post;
  const [title, setTitle] = useState(post ? decodeEntities(post.title) : "");
  const [slug, setSlug] = useState(post?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!!post);
  const [excerpt, setExcerpt] = useState(post ? decodeEntities(post.excerpt) : "");
  const [content, setContent] = useState(post?.content ?? "");
  const [author, setAuthor] = useState(post?.author ?? "Dr. Isaiah Macwealth");
  const [category, setCategory] = useState(post?.category ?? "Articles");
  const [imageUrl, setImageUrl] = useState(post?.imageUrl ?? "");
  const [published, setPublished] = useState(post?.published ?? false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const savedRange = useRef<Range | null>(null);

  // Load the existing HTML once; after that the editable area owns its content.
  useEffect(() => { if (editorRef.current) editorRef.current.innerHTML = post?.content ?? "<p></p>"; }, [post]);

  const payload = useMemo(() => ({ title: title.trim(), slug: slug || slugify(title), excerpt, content, author, category, imageUrl }), [title, slug, excerpt, content, author, category, imageUrl]);
  const [saved, setSaved] = useState(() => JSON.stringify(payload));
  const dirty = JSON.stringify(payload) !== saved;

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const rememberSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && editorRef.current?.contains(sel.anchorNode)) savedRange.current = sel.getRangeAt(0).cloneRange();
  };
  const restoreSelection = () => {
    editorRef.current?.focus();
    const sel = window.getSelection();
    if (savedRange.current && sel) { sel.removeAllRanges(); sel.addRange(savedRange.current); }
  };
  const sync = () => setContent(editorRef.current?.innerHTML ?? "");

  function addLink() {
    rememberSelection();
    const url = window.prompt("Paste the link (for a book, copy its address from the shop):", "https://");
    if (!url || url === "https://") return;
    restoreSelection();
    document.execCommand("createLink", false, url);
    sync();
  }

  const coverPicker = useFilePicker("image/*", async (f) => {
    setUploading("cover");
    try { setImageUrl(await uploadFile(f, "blog")); toast("Cover uploaded. Save to keep it."); } catch (e) { toast((e as Error).message, "error"); }
    setUploading(null);
  });
  const imagePicker = useFilePicker("image/*", async (f) => {
    setUploading("image");
    try {
      const url = await uploadFile(f, "blog");
      restoreSelection();
      document.execCommand("insertImage", false, url);
      sync();
    } catch (e) { toast((e as Error).message, "error"); }
    setUploading(null);
  });

  async function save(nextPublished = published, message?: string) {
    if (!payload.title) return toast("Give the post a title first.", "error");
    setSaving(true);
    try {
      const body = { ...payload, published: nextPublished };
      if (isNew) {
        const created = await api<{ id: string }>("/api/admin/blog", { method: "POST", json: body });
        toast(message ?? "Draft saved");
        router.replace(`/admin/blog/${created.id}`);
        return;
      }
      await api(`/api/admin/blog/${post!.id}`, { method: "PUT", json: body });
      setPublished(nextPublished);
      setSaved(JSON.stringify(payload));
      toast(message ?? "Saved");
    } catch (e) { toast((e as Error).message, "error"); }
    setSaving(false);
  }

  async function remove() {
    try {
      await api(`/api/admin/blog/${post!.id}`, { method: "DELETE" });
      toast("Post deleted");
      router.push("/admin/blog");
    } catch (e) { toast((e as Error).message, "error"); }
  }

  return (
    <div className="flex flex-col gap-5">
      {coverPicker.inputEl}{imagePicker.inputEl}
      <PageHeader
        crumbs={[{ label: "Blog", href: "/admin/blog" }, { label: isNew ? "New post" : published ? "Published post" : "Draft" }]}
        title={isNew ? "Write a post" : published ? "Edit post" : "Edit draft"}
        actions={<>
          <span className="text-[13px] text-ink-muted">{saving ? "Saving…" : dirty ? "Unsaved changes" : isNew ? "" : "All changes saved"}</span>
          {published && !isNew && <a href={`/blog/${post!.slug}`} target="_blank" rel="noopener" className={btnSecondary}><Icon name="open_in_new" />View on website</a>}
          {published ? (
            <button type="button" className={btnPrimary} disabled={saving || !dirty} onClick={() => save(true)}>Save changes</button>
          ) : (
            <>
              <button type="button" className={btnSecondary} disabled={saving || (!dirty && !isNew)} onClick={() => save(false)}>Save draft</button>
              <button type="button" className={btnPrimary} disabled={saving} onClick={() => save(true, "Published. It's on the website now.")}>Publish</button>
            </>
          )}
        </>}
      />

      <div className="flex flex-wrap gap-5 items-start">
        <article className={`${card} flex-[999_1_560px] min-w-0 p-5 sm:px-10 sm:py-8`}>
          {imageUrl ? (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt="" className="w-full max-h-[320px] object-cover rounded-xl" />
              <span className="absolute top-3 right-3 flex gap-2">
                <button type="button" className={`${btnSecondary} ${btnSm}`} onClick={coverPicker.open}>{uploading === "cover" ? "Uploading…" : "Replace"}</button>
                <button type="button" className={`${btnSecondary} ${btnSm}`} onClick={() => setImageUrl("")} aria-label="Remove cover image"><Icon name="delete" className="!text-[18px]" /></button>
              </span>
            </div>
          ) : (
            <button type="button" onClick={coverPicker.open} className="w-full h-44 rounded-xl border-[1.5px] border-dashed border-[#c9c4ff] bg-page text-primary flex flex-col items-center justify-center gap-1.5 text-sm font-semibold">
              <Icon name="add_photo_alternate" className="!text-[28px]" />{uploading === "cover" ? "Uploading…" : "Add a cover image"}
              <span className="text-[12.5px] font-normal text-ink-muted">Wide image, at least 1600 × 900. Shown at the top of the post and on the homepage.</span>
            </button>
          )}

          <label htmlFor="title" className="sr-only">Post title</label>
          <textarea id="title" rows={2} value={title} onChange={(e) => { setTitle(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} placeholder="Post title"
            className="block w-full mt-6 resize-none border-0 p-0 font-display font-bold text-[28px] sm:text-[34px] leading-[1.15] tracking-[-0.02em] text-ink placeholder:text-[#b3aecb] outline-none" />

          <div role="toolbar" aria-label="Formatting" className="sticky top-[60px] lg:top-0 z-10 flex flex-wrap gap-0.5 my-4 p-1 border border-line rounded-[10px] bg-white w-fit">
            {TOOLS.map((t) => (
              <button key={t.label} type="button" aria-label={t.label} title={t.label} onMouseDown={(e) => e.preventDefault()} onClick={() => { t.run(); sync(); }} className="w-9 h-9 rounded-lg grid place-items-center text-[#3d3a55] hover:bg-tint-2"><Icon name={t.icon} /></button>
            ))}
            <span aria-hidden="true" className="w-px bg-line my-1.5 mx-1" />
            <button type="button" aria-label="Link" title="Link" onMouseDown={(e) => e.preventDefault()} onClick={addLink} className="w-9 h-9 rounded-lg grid place-items-center text-[#3d3a55] hover:bg-tint-2"><Icon name="link" /></button>
            <button type="button" aria-label="Image" title="Insert image" onMouseDown={(e) => { e.preventDefault(); rememberSelection(); }} onClick={imagePicker.open} className="w-9 h-9 rounded-lg grid place-items-center text-[#3d3a55] hover:bg-tint-2"><Icon name={uploading === "image" ? "hourglass_top" : "image"} /></button>
          </div>

          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Post content"
            onInput={sync}
            onBlur={() => { rememberSelection(); sync(); }}
            onKeyUp={rememberSelection}
            onMouseUp={rememberSelection}
            className="blog-editor min-h-[360px] outline-none text-[17px] leading-[1.75] text-[#24223a] [&_h2]:font-display [&_h2]:text-[22px] [&_h2]:font-bold [&_h2]:text-ink [&_h2]:mt-6 [&_h2]:mb-2 [&_h3]:font-bold [&_h3]:text-lg [&_h3]:mt-5 [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:border-l-[3px] [&_blockquote]:border-lilac [&_blockquote]:pl-5 [&_blockquote]:italic [&_blockquote]:text-[#3d3a55] [&_a]:text-primary [&_a]:underline [&_img]:rounded-xl [&_img]:my-4 [&_img]:max-w-full"
          />
        </article>

        <aside className={`${card} flex-[1_1_300px] min-w-0 p-5 sm:p-[22px] flex flex-col gap-4 lg:sticky lg:top-6`}>
          <h2 className="text-[15px] font-bold">Post settings</h2>
          <p className={`flex items-center gap-1.5 text-[13.5px] font-semibold ${published ? "text-[#157347]" : "text-[#9a5b00]"}`}><Icon name={published ? "public" : "edit"} fill className="!text-[17px]" />{published ? "Published — everyone can read it" : "Draft — only admins can see it"}</p>
          <Field label="Category">
            <select className={input} value={category} onChange={(e) => setCategory(e.target.value)}>
              {[...new Set([category, ...BLOG_CATEGORIES])].map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Author"><input className={input} value={author} onChange={(e) => setAuthor(e.target.value)} /></Field>
          <Field label="Summary" help={`Shown on the blog page and when the post is shared. ${excerpt.length} of 160 characters.`}>
            <textarea rows={3} className={textarea} value={excerpt} maxLength={300} onChange={(e) => setExcerpt(e.target.value)} placeholder="One or two sentences about the post" />
          </Field>
          <Field label="Web address" help={`kairosbookshop.org/blog/${slug || slugify(title) || "…"}${published ? " · changing it breaks shared links" : ""}`}>
            <input className={input} value={slug} onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)); }} placeholder={slugify(title) || "post-address"} />
          </Field>
          {published && <button type="button" className={btnSecondary} disabled={saving} onClick={() => save(false, "Moved back to drafts")}>Unpublish</button>}
          {!isNew && (confirmDelete ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Delete this post for good?</span>
              <button type="button" className={`${btnDanger} ${btnSm}`} onClick={remove}>Yes, delete</button>
              <button type="button" className="font-semibold text-primary" onClick={() => setConfirmDelete(false)}>Cancel</button>
            </div>
          ) : (
            <button type="button" className={btnDanger} onClick={() => setConfirmDelete(true)}><Icon name="delete" />Delete post</button>
          ))}
        </aside>
      </div>
    </div>
  );
}
