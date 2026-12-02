"use client";

import { useEffect, useState } from "react";
import { uploadAdminImage } from "@/lib/uploadImage";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";
const slugify = (name) => String(name || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const EMPTY = { name: "", description: "", banner: { url: "", public_id: "", alt: "" }, isActive: true };

export default function SpecialPagesManager() {
  const [pages, setPages] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = async () => {
    const response = await fetch(`${API}/api/admin/special-pages`, { credentials: "include", cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load pages");
    setPages(data.items || []);
  };
  useEffect(() => {
    let active = true;
    fetch(`${API}/api/admin/special-pages`, { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load pages");
        if (active) setPages(data.items || []);
      })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, []);

  const reset = () => { setForm(EMPTY); setEditing(null); setError(""); };
  const edit = (page) => { setForm({ ...page, banner: page.banner || EMPTY.banner }); setEditing(page._id); setError(""); };
  const save = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) return setError("Page name is required.");
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/api/admin/special-pages${editing ? `/${editing}` : ""}`, {
        method: editing ? "PUT" : "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save page");
      await load(); reset();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  const remove = async (page) => {
    if (!confirm(`Delete “${page.name}”? Products assigned to it will stay in your catalog.`)) return;
    try {
      const response = await fetch(`${API}/api/admin/special-pages/${page._id}`, { method: "DELETE", credentials: "include" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete page");
      setPages((items) => items.filter((item) => item._id !== page._id));
      if (editing === page._id) reset();
    } catch (e) { setError(e.message); }
  };
  const uploadBanner = async (file) => {
    if (!file) return;
    setBusy(true); setError("");
    try {
      const data = await uploadAdminImage(file, "applebd/special-pages");
      setForm((old) => ({ ...old, banner: { ...old.banner, url: data.asset.url, public_id: data.asset.public_id } }));
    } catch (e) { setError(e.message || "Banner upload failed"); }
    finally { setBusy(false); }
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Special Pages</h1>
        <p className="mt-1 text-sm text-gray-600">Create landing pages for Mega Sale, bundles, campaigns, and curated product groups.</p>
      </header>
      <form onSubmit={save} className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold">{editing ? "Edit page" : "Create a page"}</h2>
        <label className="block text-sm font-medium">Page name
          <input className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="Mega Sale" />
        </label>
        <p className="-mt-2 text-xs text-gray-500">Page URL: /special/{slugify(form.name) || "your-page-name"}/ (generated from the name)</p>
        <label className="block text-sm font-medium">Description
          <textarea className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" rows={3} value={form.description || ""} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="A short introduction for this page" />
        </label>
        <label className="block text-sm font-medium">Banner image
          <input className="mt-1 block w-full text-sm" type="file" accept="image/*" onChange={(e) => uploadBanner(e.target.files?.[0])} />
        </label>
        {form.banner?.url && <img src={form.banner.url} alt="Page banner preview" className="max-h-56 w-full rounded-lg object-cover" />}
        {form.banner?.url && <label className="block text-sm font-medium">Banner alt text<input className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={form.banner.alt || ""} onChange={(e) => setForm((p) => ({ ...p, banner: { ...p.banner, alt: e.target.value } }))} /></label>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive !== false} onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))} /> Published and visible on the storefront</label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2"><button disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? "Saving…" : editing ? "Save page" : "Create page"}</button>{editing && <button type="button" onClick={reset} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>}</div>
      </form>
      <section className="space-y-3">
        <h2 className="font-semibold">Your pages</h2>
        {pages.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-gray-500">No special pages yet.</p> : pages.map((page) => (
          <article key={page._id} className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center">
            {page.banner?.url && <img src={page.banner.url} alt="" className="h-20 w-full rounded-md object-cover sm:w-36" />}
            <div className="min-w-0 flex-1"><h3 className="font-semibold">{page.name} {!page.isActive && <span className="text-xs text-gray-500">(unpublished)</span>}</h3><a className="text-sm text-blue-700 underline" href={`/special/${page.slug}/`} target="_blank" rel="noreferrer">/special/{page.slug}/</a><p className="mt-1 text-xs text-gray-500">Assign products to this page in each product’s create/edit form.</p></div>
            <div className="flex gap-2"><button type="button" onClick={() => edit(page)} className="rounded-md border px-3 py-2 text-sm">Edit</button><button type="button" onClick={() => remove(page)} className="rounded-md border border-red-200 px-3 py-2 text-sm text-red-700">Delete</button></div>
          </article>
        ))}
      </section>
    </main>
  );
}
