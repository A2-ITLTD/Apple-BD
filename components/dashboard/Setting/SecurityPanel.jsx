"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(",")];
  for (const r of rows) lines.push(r.map(esc).join(","));
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function fmtMinutes(seconds) {
  const s = Number(seconds) || 0;
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem ? `${m}m ${rem}s` : `${m}m`;
}

export default function SecurityPanel() {
  const [tab, setTab] = useState("events"); // "events" | "visitors"
  const [events, setEvents] = useState([]);
  const [visitors, setVisitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [error, setError] = useState("");

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "200" });
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`${API}/api/admin/security/events?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load security events");
      setEvents(data.items || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter]);

  const loadVisitors = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "300" });
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`${API}/api/admin/security/visitors?${params}`, {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load visitor logs");
      setVisitors(data.items || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    if (tab === "events") loadEvents();
    else loadVisitors();
  }, [tab, loadEvents, loadVisitors]);

  const toggleStatus = async (item) => {
    const next = item.status === "allowed" ? "blocked" : "allowed";
    try {
      const res = await fetch(`${API}/api/admin/security/events/${item._id}/status`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update");
      setEvents((prev) =>
        prev.map((e) => (e._id === item._id ? { ...e, status: next } : e)),
      );
    } catch (e) {
      setError(e.message);
    }
  };

  const deleteEvent = async (id) => {
    if (!confirm("Delete this security log entry?")) return;
    try {
      await fetch(`${API}/api/admin/security/events/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      setEvents((prev) => prev.filter((e) => e._id !== id));
    } catch {
      // ignore
    }
  };

  const exportEventsCsv = () => {
    downloadCsv(
      `security-events-${new Date().toISOString().slice(0, 10)}.csv`,
      ["IP", "Type", "Status", "Country", "City", "Route", "Reason", "Time"],
      events.map((e) => [
        e.ip,
        e.type,
        e.status,
        e.country,
        e.city,
        e.route,
        e.reason,
        e.createdAt ? new Date(e.createdAt).toLocaleString() : "",
      ]),
    );
  };

  const exportVisitorsCsv = () => {
    downloadCsv(
      `ip-tracker-${new Date().toISOString().slice(0, 10)}.csv`,
      ["IP", "Country", "City", "Visits", "Orders", "Time Spent", "Last Page", "Last Action", "Last Seen"],
      visitors.map((v) => [
        v.ip,
        v.country,
        v.city,
        v.visitCount || 0,
        v.orderCount || 0,
        fmtMinutes(v.totalSeconds),
        v.lastPath,
        v.lastAction,
        v.lastSeenAt ? new Date(v.lastSeenAt).toLocaleString() : "",
      ]),
    );
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Security</h1>
          <p className="mt-1 text-sm text-gray-600">
            Monitor blocked bot/spam attempts (honeypot &amp; rate limits) and track visitor IPs worldwide.
          </p>
        </div>
        <button
          type="button"
          onClick={tab === "events" ? exportEventsCsv : exportVisitorsCsv}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Export CSV
        </button>
      </header>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        <button
          type="button"
          onClick={() => setTab("events")}
          className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === "events"
              ? "border-slate-900 text-slate-900"
              : "border-transparent text-gray-500 hover:text-gray-800"
          }`}
        >
          Blocked &amp; Bot Attempts ({events.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("visitors")}
          className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === "visitors"
              ? "border-slate-900 text-slate-900"
              : "border-transparent text-gray-500 hover:text-gray-800"
          }`}
        >
          IP Tracker ({visitors.length})
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search IP, country, city, route…"
          className="w-64 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
        />
        {tab === "events" && (
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All types</option>
            <option value="honeypot">Honeypot</option>
            <option value="rate_limit">Rate Limit</option>
          </select>
        )}
        <button
          type="button"
          onClick={tab === "events" ? loadEvents : loadVisitors}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tab Content */}
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-10 text-center text-sm text-gray-400">Loading…</div>
        ) : tab === "events" ? (
          events.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-500">
              No blocked bot or rate-limit events recorded yet.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500 border-b">
                <tr>
                  <th className="px-4 py-3">IP</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Route / Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {events.map((ev) => (
                  <tr key={ev._id} className="hover:bg-gray-50/50">
                    <td className="px-4 py-3 font-mono text-xs text-gray-900">
                      {ev.ip}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                        {ev.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">
                      {[ev.city, ev.country].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-700 max-w-xs truncate" title={`${ev.route} — ${ev.reason}`}>
                      <span className="font-medium">{ev.route}</span>
                      {ev.reason && <span className="block text-gray-500">{ev.reason}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          ev.status === "allowed"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {ev.status === "allowed" ? "Allowed" : "Blocked"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                      {ev.createdAt ? new Date(ev.createdAt).toLocaleString() : "—"}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => toggleStatus(ev)}
                        className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        {ev.status === "allowed" ? "Block" : "Allow"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteEvent(ev._id)}
                        className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : visitors.length === 0 ? (
          <div className="p-10 text-center text-sm text-gray-500">
            No visitor IP logs yet.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500 border-b">
              <tr>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3 text-center">Visits</th>
                <th className="px-4 py-3 text-center">Orders</th>
                <th className="px-4 py-3">Time Spent</th>
                <th className="px-4 py-3">Last Page</th>
                <th className="px-4 py-3">Last Seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visitors.map((v) => (
                <tr key={v._id} className="hover:bg-gray-50/50">
                  <td className="px-4 py-3 font-mono text-xs text-gray-900">
                    {v.ip}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">
                    {[v.city, v.country].filter(Boolean).join(", ") || "—"}
                  </td>
                  <td className="px-4 py-3 text-center text-xs font-medium text-gray-800">
                    {v.visitCount || 0}
                  </td>
                  <td className="px-4 py-3 text-center text-xs font-semibold text-emerald-700">
                    {v.orderCount || 0}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-700">
                    {fmtMinutes(v.totalSeconds)}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600 max-w-xs truncate">
                    {v.lastPath || "/"}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                    {v.lastSeenAt ? new Date(v.lastSeenAt).toLocaleString() : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
