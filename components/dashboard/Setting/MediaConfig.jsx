"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  return `${(b / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

export default function MediaConfig() {
  const [usage, setUsage] = useState(null);
  const [usageLoading, setUsageLoading] = useState(true);
  const [resources, setResources] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [prefix, setPrefix] = useState("");
  const [folders, setFolders] = useState([]);
  const [error, setError] = useState("");

  const loadUsage = useCallback(async () => {
    setUsageLoading(true);
    try {
      const res = await fetch(`${API}/api/admin/media-config/usage`, {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load usage");
      setUsage(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setUsageLoading(false);
    }
  }, []);

  const loadResources = useCallback(
    async ({ cursor = null, append = false, folderPrefix = "" } = {}) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ limit: "40" });
        if (cursor) params.set("nextCursor", cursor);
        if (folderPrefix.trim()) params.set("prefix", folderPrefix.trim());

        const res = await fetch(
          `${API}/api/admin/media-config/resources?${params.toString()}`,
          { credentials: "include", cache: "no-store" },
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load images");
        setResources((prev) =>
          append ? [...prev, ...(data.resources || [])] : data.resources || [],
        );
        setNextCursor(data.nextCursor || null);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [],
  );

  useEffect(() => {
    loadUsage();
    loadResources();
    fetch(`${API}/api/admin/media-config/folders`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : { folders: [] }))
      .then((d) => setFolders(d.folders || []))
      .catch(() => setFolders([]));
  }, [loadUsage, loadResources]);

  const handleDelete = async (item) => {
    if (
      !confirm(
        `Delete "${item.publicId}" from Cloudinary permanently? This cannot be undone.`,
      )
    ) {
      return;
    }
    setDeletingId(item.publicId);
    setError("");
    try {
      const res = await fetch(`${API}/api/admin/media-config/resource`, {
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicId: item.publicId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      setResources((prev) => prev.filter((r) => r.publicId !== item.publicId));
      loadUsage();
    } catch (e) {
      setError(e.message);
    } finally {
      setDeletingId(null);
    }
  };

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    loadResources({ folderPrefix: prefix });
  };

  const storagePercent = Math.min(
    100,
    Math.max(0, Number(usage?.storage?.usedPercent || usage?.credits?.usedPercent || 0)),
  );

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Media Config</h1>
          <p className="mt-1 text-sm text-gray-600">
            Monitor Cloudinary storage usage and delete unnecessary images directly from Cloudinary.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadUsage();
            loadResources({ folderPrefix: prefix });
          }}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
        >
          Refresh
        </button>
      </header>

      {/* Storage Usage Overview */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-base font-semibold text-gray-900">
            Cloudinary Storage Usage
          </h2>
          {usage?.plan && (
            <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
              Plan: {usage.plan}
            </span>
          )}
        </div>

        {usageLoading ? (
          <div className="h-24 animate-pulse rounded-xl bg-gray-100" />
        ) : usage ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Storage Used
                </p>
                <p className="mt-1 text-2xl font-bold text-gray-900">
                  {formatBytes(usage.storage?.usage)}
                </p>
                {usage.storage?.limit > 0 && (
                  <p className="mt-0.5 text-xs text-gray-500">
                    of {formatBytes(usage.storage.limit)}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Bandwidth Used
                </p>
                <p className="mt-1 text-2xl font-bold text-gray-900">
                  {formatBytes(usage.bandwidth?.usage)}
                </p>
                {usage.bandwidth?.limit > 0 && (
                  <p className="mt-0.5 text-xs text-gray-500">
                    of {formatBytes(usage.bandwidth.limit)}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Total Files
                </p>
                <p className="mt-1 text-2xl font-bold text-gray-900">
                  {(usage.objects || usage.resources || 0).toLocaleString()}
                </p>
                {usage.credits?.limit > 0 && (
                  <p className="mt-0.5 text-xs text-gray-500">
                    Credits: {Number(usage.credits.usage || 0).toFixed(2)} / {usage.credits.limit}
                  </p>
                )}
              </div>
            </div>

            {storagePercent > 0 && (
              <div>
                <div className="mb-1 flex justify-between text-xs text-gray-600">
                  <span>Usage</span>
                  <span className="font-semibold">{storagePercent.toFixed(1)}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-200">
                  <div
                    className={`h-full rounded-full transition-all ${
                      storagePercent >= 85
                        ? "bg-red-500"
                        : storagePercent >= 65
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                    }`}
                    style={{ width: `${storagePercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-gray-500">Could not load usage metrics.</p>
        )}
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Images Grid */}
      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-gray-900">
            Cloudinary Images ({resources.length} loaded)
          </h2>
          <form onSubmit={handleFilterSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder="Subfolder (e.g. products, reviews)"
              className="w-64 rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              Filter
            </button>
          </form>
        </div>

        {folders.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setPrefix("");
                loadResources({ folderPrefix: "" });
              }}
              className={`rounded-full px-3 py-1 text-xs font-medium border transition ${
                prefix === ""
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
              }`}
            >
              All
            </button>
            {folders.map((f) => (
              <button
                key={f.path}
                type="button"
                onClick={() => {
                  setPrefix(f.name);
                  loadResources({ folderPrefix: f.name });
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium border transition ${
                  prefix === f.name
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                }`}
              >
                {f.name}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-48 animate-pulse rounded-xl bg-gray-100" />
            ))}
          </div>
        ) : resources.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-500">
            No images found.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {resources.map((item) => (
                <div
                  key={item.publicId}
                  className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white"
                >
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block aspect-square bg-gray-100 overflow-hidden"
                  >
                    <img
                      src={item.url}
                      alt={item.publicId}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </a>
                  <div className="flex flex-1 flex-col p-2.5 text-xs">
                    <p
                      className="truncate font-medium text-gray-900"
                      title={item.publicId}
                    >
                      {item.publicId.split("/").pop()}
                    </p>
                    <p className="mt-0.5 text-gray-500">
                      {formatBytes(item.bytes)}
                      {item.width && item.height
                        ? ` · ${item.width}×${item.height}`
                        : ""}
                    </p>
                    {item.folder && (
                      <p className="truncate text-[10px] text-gray-400" title={item.folder}>
                        {item.folder}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={deletingId === item.publicId}
                      onClick={() => handleDelete(item)}
                      className="mt-2 w-full rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      {deletingId === item.publicId ? "Deleting…" : "Delete"}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {nextCursor && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() =>
                    loadResources({
                      cursor: nextCursor,
                      append: true,
                      folderPrefix: prefix,
                    })
                  }
                  className="rounded-xl border border-gray-300 bg-white px-5 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
                >
                  {loadingMore ? "Loading…" : "Load More Images"}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
