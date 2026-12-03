"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import AccountShell from "@/components/account/AccountShell";
import { NIGERIAN_STATES } from "@/lib/nigeria";

interface Address { id: string; label: string; street: string; city: string; state: string; country: string; isDefault: boolean }
type Form = Omit<Address, "id">;

const BLANK: Form = { label: "", street: "", city: "", state: "", country: "Nigeria", isDefault: false };
const inputCls = "w-full h-12 px-3.5 rounded-xl border border-line bg-white text-[15px] text-ink placeholder:text-[#8a86a3] outline-none focus:border-primary focus:ring-[3px] focus:ring-tint transition-shadow";

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return <div><label htmlFor={id} className="block mb-1.5 text-sm font-semibold">{label}</label>{children}</div>;
}

export default function AddressesPage() {
  const { status } = useSession();
  const [list, setList] = useState<Address[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<Form>(BLANK);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    fetch("/api/account/addresses").then((r) => r.json()).then((d) => setList(Array.isArray(d) ? d : [])).catch(() => setList([]));
  }, []);
  useEffect(() => { if (status === "authenticated") load(); }, [status, load]);

  function openNew() { setForm({ ...BLANK, isDefault: !list?.length }); setEditing("new"); setError(""); }
  function openEdit(a: Address) { setForm({ label: a.label, street: a.street, city: a.city, state: a.state, country: a.country || "Nigeria", isDefault: a.isDefault }); setEditing(a.id); setError(""); }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.street.trim() || !form.city.trim() || !form.state) { setError("Add the street, city and state."); return; }
    setSaving(true);
    setError("");
    try {
      const isNew = editing === "new";
      const res = await fetch(isNew ? "/api/account/addresses" : `/api/account/addresses/${editing}`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, label: form.label.trim() || "Home" }),
      });
      if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || "We couldn't save this address."); return; }
      setEditing(null);
      load();
    } finally { setSaving(false); }
  }

  async function remove(a: Address) {
    if (!confirm(`Remove the address "${a.label}"?`)) return;
    setList((cur) => cur?.filter((x) => x.id !== a.id) ?? cur);
    await fetch(`/api/account/addresses/${a.id}`, { method: "DELETE" }).catch(() => {});
    load();
  }

  async function makeDefault(a: Address) {
    setList((cur) => cur?.map((x) => ({ ...x, isDefault: x.id === a.id })) ?? cur);
    await fetch(`/api/account/addresses/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isDefault: true }) }).catch(() => {});
    load();
  }

  const formPanel = editing && (
    <form onSubmit={save} className="bg-white border border-line rounded-[20px] p-5 lg:p-[26px] flex flex-col gap-4">
      <h2 className="font-display font-bold text-xl">{editing === "new" ? "New address" : "Edit address"}</h2>
      <Field label="Label" id="label"><input id="label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="e.g. Home, Office" className={inputCls} /></Field>
      <Field label="Street address" id="street"><input id="street" autoComplete="street-address" value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} placeholder="House number and street" className={inputCls} /></Field>
      <div className="grid sm:grid-cols-3 gap-4">
        <Field label="City" id="city"><input id="city" autoComplete="address-level2" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="e.g. Ikeja" className={inputCls} /></Field>
        <Field label="State" id="state">
          <div className="relative">
            {form.country === "Nigeria" ? (
              <select id="state" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className={`${inputCls} appearance-none pr-10`}>
                <option value="">Choose a state</option>
                {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                {form.state && !NIGERIAN_STATES.includes(form.state) && <option value={form.state}>{form.state}</option>}
              </select>
            ) : <input id="state" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="State or region" className={inputCls} />}
            {form.country === "Nigeria" && <span className="material-symbols-outlined absolute right-3 top-3 text-ink-muted pointer-events-none">expand_more</span>}
          </div>
        </Field>
        <Field label="Country" id="country"><input id="country" autoComplete="country-name" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className={inputCls} /></Field>
      </div>
      <label className="flex gap-2.5 items-center text-[14.5px]"><input type="checkbox" checked={form.isDefault} onChange={(e) => setForm({ ...form, isDefault: e.target.checked })} className="w-4 h-4 accent-primary" />Make this my default address</label>
      {error && <p role="alert" className="rounded-xl bg-blush text-secondary px-3.5 py-3 text-sm">{error}</p>}
      <div className="flex gap-2.5">
        <button type="submit" disabled={saving} className="h-12 px-5 rounded-xl bg-primary text-white font-semibold hover:bg-[#25168a] disabled:opacity-60">{saving ? "Saving…" : "Save address"}</button>
        <button type="button" onClick={() => setEditing(null)} className="h-12 px-5 rounded-xl border border-line bg-white font-semibold">Cancel</button>
      </div>
    </form>
  );

  return (
    <AccountShell title="Addresses" sub="Where we deliver your printed copies.">
      {list === null ? (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">{[0, 1].map((i) => <div key={i} className="h-48 rounded-[20px] bg-tint-2" />)}</div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {list.map((a) => (
              <div key={a.id} className={`bg-white rounded-[20px] p-[22px] flex flex-col gap-3 ${a.isDefault ? "border-2 border-primary" : "border border-line"}`}>
                <div className="flex justify-between items-center gap-2">
                  <b className="text-base truncate">{a.label || "Address"}</b>
                  {a.isDefault && <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary"><span className="material-symbols-outlined text-[17px]">check_circle</span>Default</span>}
                </div>
                <p className="flex-1 text-[14.5px] text-ink-muted leading-relaxed">{a.street}<br />{a.city}, {a.state}<br />{a.country}</p>
                <div className="flex gap-[18px] pt-3.5 border-t border-line text-sm font-semibold">
                  <button type="button" onClick={() => openEdit(a)} className="text-primary">Edit</button>
                  {!a.isDefault && <button type="button" onClick={() => makeDefault(a)} className="text-primary">Make default</button>}
                  <button type="button" onClick={() => remove(a)} className="text-secondary ml-auto">Remove</button>
                </div>
              </div>
            ))}
            {editing !== "new" && (
              <button type="button" onClick={openNew} className="min-h-[190px] rounded-[20px] border-[1.5px] border-dashed border-lilac flex flex-col items-center justify-center gap-2.5 text-primary font-semibold hover:bg-white transition-colors">
                <span className="w-11 h-11 rounded-xl bg-tint grid place-items-center"><span className="material-symbols-outlined">add</span></span>Add a new address
              </button>
            )}
          </div>
          {formPanel}
        </div>
      )}
    </AccountShell>
  );
}
