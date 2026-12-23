"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export default function DeveloperBox() {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState(
    "We are currently performing scheduled maintenance. Please check back soon.",
  );
  const [endsAt, setEndsAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`${API}/api/admin/developer-box`, {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to load settings");
        if (!active) return;
        const mm = d.maintenanceMode || {};
        setEnabled(Boolean(mm.enabled));
        setMessage(
          mm.message ||
            "We are currently performing scheduled maintenance. Please check back soon.",
        );
        setEndsAt(toLocalInput(mm.endsAt));
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (nextEnabled = enabled) => {
    setSaving(true);
    setError("");
    setStatus("");
    try {
      const res = await fetch(`${API}/api/admin/developer-box`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: nextEnabled,
          message,
          endsAt: endsAt ? fromLocalInput(endsAt) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save settings");
      setEnabled(Boolean(data.maintenanceMode?.enabled));
      setStatus(
        data.maintenanceMode?.enabled
          ? "Maintenance mode is now ON for the storefront."
          : "Maintenance mode is now OFF. Storefront is live.",
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Developer Box</h1>
        <p className="mt-1 text-sm text-gray-600">
          System controls for maintenance mode and storefront availability.
        </p>
      </header>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              Maintenance Mode
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Blocks all storefront pages (including product &amp; category slugs) with an Under Maintenance screen. The admin dashboard stays accessible.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              enabled
                ? "bg-red-100 text-red-700"
                : "bg-emerald-100 text-emerald-700"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                enabled ? "bg-red-600 animate-pulse" : "bg-emerald-600"
              }`}
            />
            {enabled ? "Maintenance ON" : "Site Live"}
          </span>
        </div>

        {loading ? (
          <div className="h-32 animate-pulse rounded-xl bg-gray-100" />
        ) : (
          <div className="space-y-4">
            <label className="flex items-center gap-3 cursor-pointer rounded-xl border border-gray-200 bg-gray-50 p-3.5">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300"
              />
              <span className="text-sm font-medium text-gray-900">
                Enable Maintenance Mode for Storefront
              </span>
            </label>

            <label className="block text-sm font-medium text-gray-800">
              Maintenance Message
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                placeholder="We are currently performing scheduled maintenance. Please check back soon."
              />
            </label>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-gray-800">
                Back Online Timer{" "}
                <span className="text-xs font-normal text-gray-500">
                  (optional — if set, a live countdown shows and maintenance ends automatically when it hits 0)
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="rounded-xl border border-gray-300 px-3 py-2 text-sm"
                />
                {endsAt && (
                  <button
                    type="button"
                    onClick={() => setEndsAt("")}
                    className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"
                  >
                    Clear timer
                  </button>
                )}
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            {status && (
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {status}
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(enabled)}
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save Settings"}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(!enabled)}
                className={`rounded-xl px-5 py-2.5 text-sm font-semibold border transition disabled:opacity-50 ${
                  enabled
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "border-red-300 bg-red-50 text-red-700 hover:bg-red-100"
                }`}
              >
                {enabled ? "Turn OFF Maintenance" : "Turn ON Maintenance Now"}
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
