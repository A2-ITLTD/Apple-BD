"use client";

import { useEffect, useState } from "react";
import { uploadAdminImage } from "@/lib/uploadImage";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";
const slugify = (name) =>
  String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const fromLocalInput = (val) => {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

const getOfferStatus = (page) => {
  if (!page?.hasTimer) return "none";
  const now = Date.now();
  const start = page.offerStartAt ? new Date(page.offerStartAt).getTime() : null;
  const end = page.offerEndAt ? new Date(page.offerEndAt).getTime() : null;
  if (!end) return "none";
  if (start && now < start) return "upcoming";
  if (now >= end) return "ended";
  return "live";
};

const EMPTY = {
  name: "",
  description: "",
  banner: { url: "", public_id: "", alt: "" },
  cardImage: { url: "", public_id: "", alt: "" },
  isActive: true,
  hasTimer: false,
  offerStartAt: "",
  offerEndAt: "",
  showOnOffersPage: true,
  showOfferBadge: true,
  sortOrder: 0,
  offerItems: [],
};

export default function SpecialPagesManager() {
  const [pages, setPages] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Product search state for offer items picker
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const load = async () => {
    const response = await fetch(`${API}/api/admin/special-pages`, {
      credentials: "include",
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load pages");
    setPages(data.items || []);
  };

  useEffect(() => {
    let active = true;
    fetch(`${API}/api/admin/special-pages`, {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load pages");
        if (active) setPages(data.items || []);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced product search
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `${API}/api/products?q=${encodeURIComponent(q)}&limit=8`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (active && res.ok) {
          setSearchResults(data.items || []);
        }
      } catch {
        // ignore search error
      } finally {
        if (active) setSearching(false);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const reset = () => {
    setForm(EMPTY);
    setEditing(null);
    setError("");
    setSearchQuery("");
    setSearchResults([]);
  };

  const edit = (page) => {
    const hydratedOfferItems = Array.isArray(page.offerItems)
      ? page.offerItems
          .map((item) => {
            const p = item?.productId;
            if (!p) return null;
            const pid = typeof p === "object" ? p._id : p;
            return {
              productId: String(pid),
              title: typeof p === "object" ? p.title : String(pid),
              originalPrice:
                typeof p === "object"
                  ? Number(p.compareAtPrice > p.price ? p.compareAtPrice : p.price) || 0
                  : 0,
              image: typeof p === "object" ? p.images?.[0]?.url || "" : "",
              offerPrice: item.offerPrice ?? "",
            };
          })
          .filter(Boolean)
      : [];

    setForm({
      name: page.name || "",
      description: page.description || "",
      banner: page.banner || EMPTY.banner,
      cardImage: page.cardImage || EMPTY.cardImage,
      isActive: page.isActive !== false,
      hasTimer: Boolean(page.hasTimer),
      offerStartAt: toLocalInput(page.offerStartAt),
      offerEndAt: toLocalInput(page.offerEndAt),
      showOnOffersPage: page.showOnOffersPage !== false,
      showOfferBadge: page.showOfferBadge !== false,
      sortOrder: page.sortOrder || 0,
      offerItems: hydratedOfferItems,
    });
    setEditing(page._id);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const addOfferProduct = (prod) => {
    const pid = String(prod._id);
    if (form.offerItems.some((i) => i.productId === pid)) return;
    const basePrice = Number(prod.originalPrice || prod.price) || 0;
    setForm((old) => ({
      ...old,
      offerItems: [
        ...old.offerItems,
        {
          productId: pid,
          title: prod.title,
          originalPrice: basePrice,
          image: prod.images?.[0]?.url || "",
          offerPrice: basePrice,
        },
      ],
    }));
    setSearchQuery("");
    setSearchResults([]);
  };

  const updateOfferPrice = (pid, value) => {
    setForm((old) => ({
      ...old,
      offerItems: old.offerItems.map((i) =>
        i.productId === pid ? { ...i, offerPrice: value } : i,
      ),
    }));
  };

  const removeOfferProduct = (pid) => {
    setForm((old) => ({
      ...old,
      offerItems: old.offerItems.filter((i) => i.productId !== pid),
    }));
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) return setError("Page name is required.");
    if (form.hasTimer && !form.offerEndAt) {
      return setError("End date/time is required when countdown timer is enabled.");
    }
    for (const item of form.offerItems) {
      const p = Number(item.offerPrice);
      if (item.offerPrice === "" || !Number.isFinite(p) || p < 0) {
        return setError(`Enter a valid offer price for "${item.title}".`);
      }
    }

    setBusy(true);
    setError("");
    try {
      const payload = {
        name: form.name,
        description: form.description,
        banner: form.banner,
        cardImage: form.cardImage,
        isActive: form.isActive,
        hasTimer: form.hasTimer,
        offerStartAt: form.hasTimer ? fromLocalInput(form.offerStartAt) : null,
        offerEndAt: form.hasTimer ? fromLocalInput(form.offerEndAt) : null,
        showOnOffersPage: form.showOnOffersPage,
        showOfferBadge: form.showOfferBadge,
        sortOrder: Number(form.sortOrder) || 0,
        offerItems: form.offerItems.map((i) => ({
          productId: i.productId,
          offerPrice: Number(i.offerPrice),
        })),
      };

      const response = await fetch(
        `${API}/api/admin/special-pages${editing ? `/${editing}` : ""}`,
        {
          method: editing ? "PUT" : "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save page");
      await load();
      reset();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (page) => {
    if (
      !confirm(
        `Delete “${page.name}”? Products assigned to it will stay in your catalog.`,
      )
    )
      return;
    try {
      const response = await fetch(
        `${API}/api/admin/special-pages/${page._id}`,
        { method: "DELETE", credentials: "include" },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete page");
      setPages((items) => items.filter((item) => item._id !== page._id));
      if (editing === page._id) reset();
    } catch (e) {
      setError(e.message);
    }
  };

  const uploadBanner = async (file, field = "banner") => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const data = await uploadAdminImage(file, "applebd/special-pages");
      setForm((old) => ({
        ...old,
        [field]: {
          ...old[field],
          url: data.asset.url,
          public_id: data.asset.public_id,
        },
      }));
    } catch (e) {
      setError(e.message || "Image upload failed");
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = (status) => {
    if (status === "live")
      return (
        <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
          Live Offer
        </span>
      );
    if (status === "upcoming")
      return (
        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
          Upcoming
        </span>
      );
    if (status === "ended")
      return (
        <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
          Ended
        </span>
      );
    return null;
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Special Pages &amp; Offers</h1>
        <p className="mt-1 text-sm text-gray-600">
          Create landing pages for Mega Sale, timed flash offers, bundles, and curated product groups.
        </p>
      </header>

      <form
        onSubmit={save}
        className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
      >
        <h2 className="font-semibold text-gray-900">
          {editing ? "Edit page" : "Create a page"}
        </h2>

        <label className="block text-sm font-medium">
          Page name
          <input
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="Eid Flash Sale"
          />
        </label>
        <p className="-mt-2 text-xs text-gray-500">
          Page URL: /special/{slugify(form.name) || "your-page-name"}/ (generated from the name)
        </p>

        <label className="block text-sm font-medium">
          Description
          <textarea
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
            rows={3}
            value={form.description || ""}
            onChange={(e) =>
              setForm((p) => ({ ...p, description: e.target.value }))
            }
            placeholder="A short introduction for this page"
          />
        </label>

        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-gray-900">
            Banner image
          </span>
          <div className="flex items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800">
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span>
                {busy
                  ? "Uploading…"
                  : form.banner?.url
                    ? "Change Banner Image"
                    : "Choose Banner Image"}
              </span>
              <input
                className="sr-only"
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={(e) => uploadBanner(e.target.files?.[0])}
              />
            </label>
            {form.banner?.url && (
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({
                    ...p,
                    banner: { url: "", public_id: "", alt: "" },
  cardImage: { url: "", public_id: "", alt: "" },
                  }))
                }
                className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                Remove
              </button>
            )}
          </div>
        </div>
        {form.banner?.url && (
          <img
            src={form.banner.url}
            alt="Page banner preview"
            className="max-h-56 w-full rounded-lg object-cover"
          />
        )}
        {form.banner?.url && (
          <label className="block text-sm font-medium">
            Banner alt text
            <input
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              value={form.banner.alt || ""}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  banner: { ...p.banner, alt: e.target.value },
                }))
              }
            />
          </label>
        )}

        {/* Card Image (optional, for /offers cards) */}
        <div className="space-y-1.5 border-t border-gray-100 pt-3">
          <span className="block text-sm font-medium text-gray-900">
            Card image <span className="text-xs font-normal text-gray-500">(optional — shown on /offers, recommended 16:9 e.g. 1280×720)</span>
          </span>
          <div className="flex items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 shadow-sm transition hover:bg-gray-50">
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span>
                {busy
                  ? "Uploading…"
                  : form.cardImage?.url
                    ? "Change Card Image"
                    : "Choose Card Image"}
              </span>
              <input
                className="sr-only"
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={(e) => uploadBanner(e.target.files?.[0], "cardImage")}
              />
            </label>
            {form.cardImage?.url && (
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({
                    ...p,
                    cardImage: { url: "", public_id: "", alt: "" },
                  }))
                }
                className="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                Remove
              </button>
            )}
          </div>
          {form.cardImage?.url && (
            <img
              src={form.cardImage.url}
              alt="Card image preview"
              className="mt-2 aspect-[16/9] max-h-48 rounded-lg object-cover"
            />
          )}
          {!form.cardImage?.url && (
            <p className="text-xs text-gray-500">
              If empty, the banner image above will be used on /offers cards.
            </p>
          )}
        </div>

        {/* Timer & Offers Page Settings */}
        <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4">
          <div className="flex flex-wrap items-center gap-6">
            <label className="flex items-center gap-2 text-sm font-medium text-gray-900">
              <input
                type="checkbox"
                checked={form.hasTimer}
                onChange={(e) =>
                  setForm((p) => ({ ...p, hasTimer: e.target.checked }))
                }
              />
              Enable Countdown Timer (Timed Offer)
            </label>

            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={form.showOnOffersPage}
                onChange={(e) =>
                  setForm((p) => ({ ...p, showOnOffersPage: e.target.checked }))
                }
              />
              Show on /offers page
            </label>

            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={form.showOfferBadge !== false}
                onChange={(e) =>
                  setForm((p) => ({ ...p, showOfferBadge: e.target.checked }))
                }
              />
              Show &ldquo;Limited Offer&rdquo; badge on cards
            </label>

            <label className="flex items-center gap-2 text-sm text-gray-700">
              Sort order
              <input
                type="number"
                className="w-20 rounded border border-gray-300 bg-white px-2 py-1 text-sm"
                value={form.sortOrder}
                onChange={(e) =>
                  setForm((p) => ({ ...p, sortOrder: e.target.value }))
                }
              />
            </label>
          </div>

          {form.hasTimer && (
            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
              <label className="block text-sm font-medium text-gray-700">
                Start date &amp; time (optional)
                <input
                  type="datetime-local"
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                  value={form.offerStartAt}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, offerStartAt: e.target.value }))
                  }
                />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                End date &amp; time *
                <input
                  type="datetime-local"
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                  value={form.offerEndAt}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, offerEndAt: e.target.value }))
                  }
                />
              </label>
            </div>
          )}

          {/* Product & Offer Price Picker */}
          <div className="space-y-2 pt-2 border-t border-gray-200">
            <p className="text-sm font-medium text-gray-900">
              Offer Products &amp; Limited-Time Prices
            </p>
            <p className="text-xs text-gray-500">
              Search and add products with individual offer prices. Original product prices are never overwritten and automatically return when the timer ends.
            </p>
            <div className="relative">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products by name to add..."
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
              />
              {(searching || searchResults.length > 0) && (
                <div className="absolute left-0 right-0 z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                  {searching && (
                    <div className="p-3 text-xs text-gray-500">Searching…</div>
                  )}
                  {!searching &&
                    searchResults.map((prod) => {
                      const alreadyAdded = form.offerItems.some(
                        (i) => i.productId === String(prod._id),
                      );
                      return (
                        <button
                          key={prod._id}
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() => addOfferProduct(prod)}
                          className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-gray-50 disabled:opacity-50"
                        >
                          {prod.images?.[0]?.url ? (
                            <img
                              src={prod.images[0].url}
                              alt=""
                              className="h-9 w-9 rounded object-cover"
                            />
                          ) : (
                            <div className="h-9 w-9 rounded bg-gray-100" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-gray-900">
                              {prod.title}
                            </p>
                            <p className="text-xs text-gray-500">
                              Original: ৳{Number(prod.originalPrice || prod.price || 0).toLocaleString()}
                            </p>
                          </div>
                          <span className="text-xs font-medium text-blue-600">
                            {alreadyAdded ? "Added" : "+ Add"}
                          </span>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>

            {form.offerItems.length > 0 && (
              <div className="mt-2 space-y-2">
                {form.offerItems.map((item) => (
                  <div
                    key={item.productId}
                    className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-white p-2.5"
                  >
                    {item.image ? (
                      <img
                        src={item.image}
                        alt=""
                        className="h-10 w-10 rounded object-cover shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded bg-gray-100 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-gray-900">
                        {item.title}
                      </p>
                      {item.originalPrice > 0 && (
                        <p className="text-xs text-gray-500">
                          Original: ৳{item.originalPrice.toLocaleString()}
                        </p>
                      )}
                    </div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-gray-700">
                      Offer ৳
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.offerPrice}
                        onChange={(e) =>
                          updateOfferPrice(item.productId, e.target.value)
                        }
                        className="w-28 rounded border border-gray-300 px-2 py-1 text-sm"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => removeOfferProduct(item.productId)}
                      className="rounded px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.isActive !== false}
            onChange={(e) =>
              setForm((p) => ({ ...p, isActive: e.target.checked }))
            }
          />
          Published and visible on the storefront
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            disabled={busy}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy ? "Saving…" : editing ? "Save page" : "Create page"}
          </button>
          {editing && (
            <button
              type="button"
              onClick={reset}
              className="rounded-lg border px-4 py-2 text-sm"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="font-semibold">Your pages</h2>
        {pages.length === 0 ? (
          <p className="rounded-xl border border-dashed p-8 text-center text-sm text-gray-500">
            No special pages yet.
          </p>
        ) : (
          pages.map((page) => {
            const status = getOfferStatus(page);
            return (
              <article
                key={page._id}
                className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center"
              >
                {page.banner?.url && (
                  <img
                    src={page.banner.url}
                    alt=""
                    className="h-20 w-full rounded-md object-cover sm:w-36"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{page.name}</h3>
                    {!page.isActive && (
                      <span className="text-xs text-gray-500">(unpublished)</span>
                    )}
                    {statusBadge(status)}
                  </div>
                  <a
                    className="text-sm text-blue-700 underline"
                    href={`/special/${page.slug}/`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    /special/{page.slug}/
                  </a>
                  <p className="mt-1 text-xs text-gray-500">
                    {page.hasTimer && page.offerEndAt
                      ? `Ends: ${new Date(page.offerEndAt).toLocaleString()} · `
                      : ""}
                    {Array.isArray(page.offerItems) && page.offerItems.length > 0
                      ? `${page.offerItems.length} offer product(s)`
                      : "Assign products here or in each product’s create/edit form."}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => edit(page)}
                    className="rounded-md border px-3 py-2 text-sm"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(page)}
                    className="rounded-md border border-red-200 px-3 py-2 text-sm text-red-700"
                  >
                    Delete
                  </button>
                </div>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
