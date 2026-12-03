"use client";

import { useEffect, useState } from "react";
import { api, btnPrimary, btnSecondary, card, Field, Icon, input, PageHeader, Spinner, textarea, useToast } from "@/components/admin/ui";

interface Category { id: string; name: string; slug: string; description: string; imageUrl: string; icon: string; sortOrder: number; _count: { books: number } }

const ICONS = ["self_improvement", "bolt", "church", "volunteer_activism", "healing", "lock_open", "payments", "visibility", "spa", "local_fire_department", "shield", "menu_book", "trending_up", "person", "groups", "favorite", "auto_stories", "school", "event", "category"];
const slugify = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
type Draft = { id?: string; name: string; slug: string; description: string; icon: string; books: number };

export default function CategoriesPage() {
  const toast = useToast();
  const [cats, setCats] = useState<Category[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = () => api<Category[]>("/api/admin/categories").then((c) => { setCats(c); return c; });
  useEffect(() => {
    load().then((c) => { const first = c.find((x) => x._count.books > 0) ?? c[0]; if (first) select(first); }).catch((e) => toast(e.message, "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function select(c: Category) {
    setDraft({ id: c.id, name: c.name, slug: c.slug, description: c.description, icon: c.icon || "category", books: c._count.books });
    setSlugTouched(true);
    setConfirmDelete(false);
  }
  function startNew() {
    setDraft({ name: "", slug: "", description: "", icon: "category", books: 0 });
    setSlugTouched(false);
    setConfirmDelete(false);
  }

  async function save() {
    if (!draft) return;
    if (!draft.name.trim()) return toast("Give the category a name.", "error");
    setSaving(true);
    try {
      const body = { name: draft.name.trim(), slug: draft.slug || slugify(draft.name), description: draft.description, icon: draft.icon };
      const saved = await api<Category>(draft.id ? `/api/admin/categories/${draft.id}` : "/api/admin/categories", { method: draft.id ? "PUT" : "POST", json: body });
      const fresh = await load();
      const match = fresh.find((c) => c.id === saved.id);
      if (match) select(match);
      toast(draft.id ? "Category saved" : "Category added. It stays hidden until it has a book.");
    } catch (e) { toast((e as Error).message, "error"); }
    setSaving(false);
  }

  async function remove() {
    if (!draft?.id) return;
    try {
      await api(`/api/admin/categories/${draft.id}`, { method: "DELETE" });
      toast("Category deleted");
      const fresh = await load();
      if (fresh[0]) select(fresh[0]); else setDraft(null);
    } catch (e) { toast((e as Error).message, "error"); }
    setConfirmDelete(false);
  }

  async function move(c: Category, by: number) {
    if (!cats) return;
    const shown = cats.filter((x) => x._count.books > 0);
    const i = shown.findIndex((x) => x.id === c.id);
    const j = i + by;
    if (j < 0 || j >= shown.length) return;
    [shown[i], shown[j]] = [shown[j], shown[i]];
    const order = [...shown, ...cats.filter((x) => x._count.books === 0)];
    setCats(order);
    try { await api("/api/admin/categories/reorder", { method: "POST", json: { ids: order.map((x) => x.id) } }); }
    catch (e) { toast((e as Error).message, "error"); load(); }
  }

  if (!cats) return <Spinner />;
  const shown = cats.filter((c) => c._count.books > 0);
  const empty = cats.filter((c) => c._count.books === 0);

  const row = (c: Category, i: number, canMove: boolean) => {
    const on = draft?.id === c.id;
    return (
      <li key={c.id} className={`flex items-center gap-2 pr-3 border-b border-[#efedf6] ${on ? "bg-tint" : "bg-white hover:bg-page"}`}>
        {canMove ? (
          <span className="flex flex-col pl-2">
            <button type="button" aria-label={`Move ${c.name} up`} disabled={i === 0} onClick={() => move(c, -1)} className="h-5 w-7 grid place-items-center text-ink-muted hover:text-ink disabled:opacity-25"><Icon name="keyboard_arrow_up" className="!text-[18px]" /></button>
            <button type="button" aria-label={`Move ${c.name} down`} disabled={i === shown.length - 1} onClick={() => move(c, 1)} className="h-5 w-7 grid place-items-center text-ink-muted hover:text-ink disabled:opacity-25"><Icon name="keyboard_arrow_down" className="!text-[18px]" /></button>
          </span>
        ) : <span className="w-9" />}
        <button type="button" onClick={() => select(c)} aria-current={on ? "true" : undefined} className="flex-1 min-w-0 flex items-center gap-3 py-2.5 text-left">
          <span className={`w-[34px] h-[34px] rounded-[10px] grid place-items-center shrink-0 ${c._count.books ? "bg-tint text-primary" : "bg-tint-2 text-[#6e6a88]"}`}><Icon name={c.icon || "category"} className="!text-[19px]" /></span>
          <span className="flex-1 min-w-0">
            <span className={`block text-[14.5px] font-semibold truncate ${c._count.books ? "" : "text-ink-muted"}`}>{c.name}</span>
            {c._count.books > 0 && <span className="block text-[12.5px] text-ink-muted">/books?category={c.slug}</span>}
          </span>
          <span className={`text-sm font-semibold w-10 text-right ${c._count.books ? "" : "text-[#6e6a88]"}`}>{c._count.books}</span>
        </button>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Categories"
        description="Customers browse the shop by these topics. Each book belongs to one. A category with no books is hidden from the shop."
        actions={<button type="button" className={btnPrimary} onClick={startNew}><Icon name="add" />New category</button>}
      />

      <div className="flex flex-wrap gap-5 items-start">
        <section aria-label="All categories" className={`${card} flex-[999_1_480px] min-w-0 overflow-hidden`}>
          <div className="flex justify-between px-5 py-3.5 border-b border-line text-[12.5px] font-semibold text-ink-muted"><span>Shown on the shop · use the arrows to reorder</span><span>Books</span></div>
          <ul>{shown.map((c, i) => row(c, i, true))}</ul>
          {empty.length > 0 && <>
            <div className="px-5 py-3.5 border-b border-line bg-page text-[12.5px] font-semibold text-ink-muted">Hidden — no books yet ({empty.length})</div>
            <ul>{empty.map((c, i) => row(c, i, false))}</ul>
          </>}
        </section>

        {draft && (
          <aside aria-labelledby="edit" className={`${card} flex-[1_1_320px] min-w-0 p-5 sm:p-[22px] flex flex-col gap-4 lg:sticky lg:top-6`}>
            <div>
              <h2 id="edit" className="text-[17px] font-bold">{draft.id ? `Edit ${draft.name || "category"}` : "New category"}</h2>
              <p className="mt-1 text-[12.5px] text-ink-muted">{!draft.id ? "It stays hidden until you put a book in it." : draft.books ? `${draft.books} ${draft.books === 1 ? "book is" : "books are"} in this category.` : "No books yet, so it's hidden from the shop."}</p>
            </div>
            <Field label="Name"><input className={input} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value, ...(!slugTouched && { slug: slugify(e.target.value) }) })} placeholder="e.g. Revival" /></Field>
            <Field label="Web address" help={draft.id ? "Changing it breaks old links to this topic." : "Filled in from the name."}>
              <span className="flex items-center border border-[#d9d5ea] rounded-[10px] overflow-hidden focus-within:border-primary">
                <span className="px-2.5 h-10 flex items-center text-[13px] text-ink-muted bg-page border-r border-[#d9d5ea]">category=</span>
                <input value={draft.slug} onChange={(e) => { setSlugTouched(true); setDraft({ ...draft, slug: slugify(e.target.value) }); }} className="flex-1 min-w-0 h-10 px-2.5 text-sm outline-none" aria-label="Web address" />
              </span>
            </Field>
            <Field label="Short description" optional><textarea rows={3} className={textarea} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="One line shown on the topic page" /></Field>
            <div className="flex flex-col gap-1.5 text-[13.5px] font-semibold">Icon
              <div role="radiogroup" aria-label="Icon" className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2">
                {ICONS.map((name) => (
                  <button key={name} type="button" role="radio" aria-checked={draft.icon === name} aria-label={name.replace(/_/g, " ")} onClick={() => setDraft({ ...draft, icon: name })}
                    className={`h-[42px] rounded-[10px] grid place-items-center ${draft.icon === name ? "bg-tint text-primary border-[1.5px] border-primary" : "bg-white text-ink-muted border border-line hover:bg-tint-2"}`}>
                    <Icon name={name} />
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 border-t border-[#efedf6] pt-4">
              <button type="button" className={`${btnPrimary} flex-1`} disabled={saving} onClick={save}>{saving ? "Saving…" : draft.id ? "Save" : "Add category"}</button>
              {draft.id && !confirmDelete && <button type="button" className={`${btnSecondary} !text-secondary`} onClick={() => setConfirmDelete(true)}>Delete</button>}
            </div>
            {confirmDelete && (
              <div className="flex flex-wrap items-center gap-2.5 text-sm">
                {draft.books ? <span className="text-ink-muted">Move its {draft.books} {draft.books === 1 ? "book" : "books"} to another category first.</span> : <>
                  <span>Delete for good?</span>
                  <button type="button" className={`${btnSecondary} !h-9 !text-secondary`} onClick={remove}>Yes, delete</button>
                </>}
                <button type="button" className="font-semibold text-primary" onClick={() => setConfirmDelete(false)}>Cancel</button>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
