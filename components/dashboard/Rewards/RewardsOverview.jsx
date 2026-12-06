"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { formatOrderId } from "@/lib/orderId";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

function fmt(date) {
  return new Date(date).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function RewardsOverview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("orders");
  const [program, setProgram] = useState(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState("");
  const [ruleSearch, setRuleSearch] = useState({});
  const [ruleResults, setRuleResults] = useState({});
  const [productNames, setProductNames] = useState({});

  useEffect(() => {
    fetch(`${API}/api/admin/rewards`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetch(`${API}/api/admin/rewards/settings`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then(async (d) => {
        const loaded = d?.rewardProgram || null;
        setProgram(loaded);
        const ids = [...new Set((loaded?.quantityRules || []).flatMap((rule) => rule.productIds || []))];
        if (ids.length) {
          const details = await Promise.all(ids.map((id) => fetch(`${API}/api/admin/products/${id}`, { credentials: "include" }).then((r) => r.ok ? r.json() : null).catch(() => null)));
          setProductNames(Object.fromEntries(details.filter((row) => row?.product).map((row) => [String(row.product._id), row.product.title])));
        }
      })
      .catch(() => setProgram(null))
      .finally(() => setSettingsLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-gray-400">
        <svg className="animate-spin h-4 w-4 text-gray-400" viewBox="0 0 24 24" fill="none"><circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>
        Loading rewards…
      </div>
    );
  }
  if (!data) {
    return (
      <div className="text-center py-16 text-red-500">
        Failed to load rewards.
      </div>
    );
  }

  const { stats, users, orders, pointsPerTk } = data;

  const saveProgram = async (event) => {
    event.preventDefault();
    setSavingSettings(true);
    setSettingsMessage("");
    try {
      const response = await fetch(`${API}/api/admin/rewards/settings`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rewardProgram: program }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save reward settings");
      setProgram(result.rewardProgram);
      setSettingsMessage("Reward settings saved.");
    } catch (error) {
      setSettingsMessage(error.message || "Could not save reward settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const updateRule = (index, key, value) => setProgram((current) => ({
    ...current,
    quantityRules: current.quantityRules.map((rule, i) => i === index ? { ...rule, [key]: value } : rule),
  }));

  const updateSpendRule = (index, key, value) => setProgram((current) => ({
    ...current,
    spendRules: current.spendRules.map((rule, i) => i === index ? { ...rule, [key]: value } : rule),
  }));

  const searchRuleProducts = async (index, query) => {
    setRuleSearch((current) => ({ ...current, [index]: query }));
    if (!query.trim()) return setRuleResults((current) => ({ ...current, [index]: [] }));
    try {
      const response = await fetch(`${API}/api/admin/products?q=${encodeURIComponent(query)}&limit=8`, { credentials: "include" });
      const result = await response.json();
      setRuleResults((current) => ({ ...current, [index]: result.items || [] }));
    } catch {
      setRuleResults((current) => ({ ...current, [index]: [] }));
    }
  };

  const addRuleProduct = (index, product) => {
    const rule = program.quantityRules[index];
    const ids = [...new Set([...(rule.productIds || []), String(product._id)])];
    updateRule(index, "productIds", ids);
    setProductNames((current) => ({ ...current, [String(product._id)]: product.title }));
    setRuleSearch((current) => ({ ...current, [index]: "" }));
    setRuleResults((current) => ({ ...current, [index]: [] }));
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#1F2937] work-sans">All Rewards</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          Customer reward points — {pointsPerTk} points = ৳1
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-xs text-gray-500 uppercase">Total balance</p>
          <p className="text-2xl font-bold text-[#1D1D1F]">
            {stats.totalBalance}
          </p>
          <p className="text-xs text-gray-400">≈ ৳{stats.totalBalanceTk}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-xs text-gray-500 uppercase">Users with points</p>
          <p className="text-2xl font-bold">{stats.usersWithBalance}</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-xs text-gray-500 uppercase">
            Points awarded
          </p>
          <p className="text-2xl font-bold text-green-600">
            {stats.totalEarned}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-xs text-gray-500 uppercase">Points redeemed</p>
          <p className="text-2xl font-bold text-amber-600">
            {stats.totalRedeemed}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-xs text-gray-500 uppercase">Points expired</p>
          <p className="text-2xl font-bold text-gray-600">{stats.totalExpired || 0}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("settings")}
          className={`px-4 py-2 rounded-full text-sm font-medium ${tab === "settings" ? "bg-gray-700 text-white" : "bg-gray-100 text-gray-600"}`}
        >Reward point settings</button>
        <button
          type="button"
          onClick={() => setTab("activity")}
          className={`px-4 py-2 rounded-full text-sm font-medium ${tab === "activity" ? "bg-gray-700 text-white" : "bg-gray-100 text-gray-600"}`}
        >Points ledger ({data.activity?.length || 0})</button>
        <button
          type="button"
          onClick={() => setTab("orders")}
          className={`px-4 py-2 rounded-full text-sm font-medium ${
            tab === "orders"
              ? "bg-gray-700 text-white"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          Reward activity ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("users")}
          className={`px-4 py-2 rounded-full text-sm font-medium ${
            tab === "users"
              ? "bg-gray-700 text-white"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          Users ({users.length})
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {tab === "settings" ? (
          settingsLoading ? (
            <p className="p-8 text-gray-500">Loading reward settings…</p>
          ) : !program ? (
            <p className="p-8 text-red-600">Could not load reward settings.</p>
          ) : (
            <form onSubmit={saveProgram} className="p-5 sm:p-7 space-y-7">
              <div>
                <h2 className="text-lg font-semibold text-[#1F2937]">Reward point settings</h2>
                <p className="text-sm text-gray-500 mt-1">Existing customer balances stay available and do not expire. Orders already placed keep their saved reward terms.</p>
              </div>
              <label className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 p-4">
                <span><b className="block text-sm">Reward program active</b><small className="text-gray-500">Turn off to stop signup and purchase rewards.</small></span>
                <input type="checkbox" checked={program.enabled !== false} onChange={(e) => setProgram({ ...program, enabled: e.target.checked })} />
              </label>
              <div className="grid md:grid-cols-2 gap-4">
                <label className="text-sm font-medium">New account signup bonus
                  <input className="mt-1 block w-full rounded-lg border border-gray-300 p-3" type="number" min="0" step="1" value={program.signupBonusPoints ?? 0} onChange={(e) => setProgram({ ...program, signupBonusPoints: Number(e.target.value) })} />
                  <small className="font-normal text-gray-500">Granted once when a new customer account is created.</small>
                </label>
                <label className="text-sm font-medium">Purchase reward method
                  <select className="mt-1 block w-full rounded-lg border border-gray-300 p-3" value={program.purchaseMode || "product"} onChange={(e) => setProgram({ ...program, purchaseMode: e.target.value })}>
                    <option value="product">Use each product&apos;s reward point setting</option>
                    <option value="spend">Calculate as a percentage of selling price</option>
                  </select>
                </label>
                {program.purchaseMode === "spend" && <label className="text-sm font-medium">Reward points as a percentage of selling price
                  <input className="mt-1 block w-full rounded-lg border border-gray-300 p-3" type="number" min="0" max="100" step="0.1" value={program.spendRewardPercent ?? 0} onChange={(e) => setProgram({ ...program, spendRewardPercent: Number(e.target.value) })} />
                  <small className="font-normal text-gray-500">Example: 5% of a ৳2,000 item awards 100 points. The item’s selling price is used.</small>
                </label>}
                <label className="text-sm font-medium">Points expire after (days)
                  <input className="mt-1 block w-full rounded-lg border border-gray-300 p-3" type="number" min="0" step="1" value={program.expiryDays ?? 0} onChange={(e) => setProgram({ ...program, expiryDays: Number(e.target.value) })} />
                  <small className="font-normal text-gray-500">Enter 0 for points that never expire. Existing balances remain non-expiring.</small>
                </label>
                <label className="text-sm font-medium">Points needed to redeem ৳1
                  <input className="mt-1 block w-full rounded-lg border border-gray-300 p-3" type="number" min="1" max="1000000" step="1" value={program.pointsPerTk ?? 100} onChange={(e) => setProgram({ ...program, pointsPerTk: Number(e.target.value) })} />
                  <small className="font-normal text-gray-500">For example, 100 means 100 points = ৳1. The default is 100.</small>
                </label>
              </div>
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h3 className="font-semibold">Quantity bonus rules</h3><p className="text-xs text-gray-500">Each rule grants its bonus once per qualifying order.</p></div>
                  <button type="button" onClick={() => setProgram({ ...program, quantityRules: [...(program.quantityRules || []), { minQuantity: 10, bonusPoints: 0, productIds: [] }] })} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">Add rule</button>
                </div>
                {(program.quantityRules || []).length === 0 && <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">No quantity bonuses configured.</p>}
                {(program.quantityRules || []).map((rule, index) => (
                  <div key={index} className="grid md:grid-cols-[1fr_1fr_2fr_auto] gap-3 rounded-xl border border-gray-200 p-4">
                    <label className="text-xs font-medium">Minimum quantity<input className="mt-1 block w-full rounded-lg border border-gray-300 p-2.5 text-sm" type="number" min="1" step="1" value={rule.minQuantity} onChange={(e) => updateRule(index, "minQuantity", Number(e.target.value))} /></label>
                    <label className="text-xs font-medium">Bonus points<input className="mt-1 block w-full rounded-lg border border-gray-300 p-2.5 text-sm" type="number" min="0" step="1" value={rule.bonusPoints} onChange={(e) => updateRule(index, "bonusPoints", Number(e.target.value))} /></label>
                    <div className="text-xs font-medium">Products <input className="mt-1 block w-full rounded-lg border border-gray-300 p-2.5 text-sm font-normal" placeholder="Search products; blank means all" value={ruleSearch[index] || ""} onChange={(e) => searchRuleProducts(index, e.target.value)} />
                      {ruleResults[index]?.length > 0 && <div className="mt-1 max-h-36 overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">{ruleResults[index].map((product) => <button key={product._id} type="button" onClick={() => addRuleProduct(index, product)} className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50">{product.title}</button>)}</div>}
                      {(rule.productIds || []).length > 0 && <div className="mt-2 flex flex-wrap gap-1">{rule.productIds.map((id) => <button key={id} type="button" title={`Remove ${productNames[id] || id}`} onClick={() => updateRule(index, "productIds", rule.productIds.filter((value) => value !== id))} className="rounded bg-gray-100 px-2 py-1 font-normal">{productNames[id] || id.slice(-6)} ×</button>)}</div>}
                    </div>
                    <div className="flex gap-1 self-end"><button type="button" onClick={() => updateRule(index, "productIds", [])} className="rounded-lg px-2 py-2 text-xs text-gray-600 hover:bg-gray-50">All</button><button type="button" onClick={() => setProgram({ ...program, quantityRules: program.quantityRules.filter((_, i) => i !== index) })} className="rounded-lg px-2 py-2 text-sm text-red-600 hover:bg-red-50">Remove</button></div>
                  </div>
                ))}
              </section>
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h3 className="font-semibold">Minimum spend bonus rules</h3><p className="text-xs text-gray-500">Uses the product subtotal before shipping, coupons, and points. The highest matching threshold applies once per order.</p></div>
                  <button type="button" onClick={() => setProgram({ ...program, spendRules: [...(program.spendRules || []), { minSpend: 5000, bonusPoints: 0 }] })} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">Add spend rule</button>
                </div>
                {(program.spendRules || []).length === 0 && <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">No minimum spend bonuses configured.</p>}
                {(program.spendRules || []).map((rule, index) => (
                  <div key={index} className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 rounded-xl border border-gray-200 p-4">
                    <label className="text-xs font-medium">Minimum product subtotal (৳)<input className="mt-1 block w-full rounded-lg border border-gray-300 p-2.5 text-sm" type="number" min="0" step="1" value={rule.minSpend} onChange={(e) => updateSpendRule(index, "minSpend", Number(e.target.value))} /></label>
                    <label className="text-xs font-medium">Bonus points<input className="mt-1 block w-full rounded-lg border border-gray-300 p-2.5 text-sm" type="number" min="0" step="1" value={rule.bonusPoints} onChange={(e) => updateSpendRule(index, "bonusPoints", Number(e.target.value))} /></label>
                    <button type="button" onClick={() => setProgram({ ...program, spendRules: program.spendRules.filter((_, i) => i !== index) })} className="self-end rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50">Remove</button>
                  </div>
                ))}
              </section>
              <div className="flex flex-wrap items-center gap-3">
                <button disabled={savingSettings} className="rounded-lg bg-[#1D1D1F] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{savingSettings ? "Saving…" : "Save reward settings"}</button>
                {settingsMessage && <p className="text-sm text-gray-600">{settingsMessage}</p>}
              </div>
            </form>
          )
        ) : tab === "activity" ? (
          !data.activity?.length ? (
            <p className="text-center py-12 text-gray-400">No reward ledger entries yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50/60 text-xs font-semibold uppercase tracking-wider text-[#1D1D1F]">
                  <tr><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Activity</th><th className="px-4 py-3">Points</th><th className="px-4 py-3">Expires</th><th className="px-4 py-3">Date</th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.activity.map((entry) => <tr key={entry._id}>
                    <td className="px-4 py-3">{entry.user?.name || entry.user?.email || "Unknown customer"}<span className="block text-xs text-gray-500">{entry.user?.email || ""}</span></td>
                    <td className="px-4 py-3"><span className="capitalize">{entry.kind.replaceAll("_", " ")}</span><span className="block text-xs text-gray-500">{entry.note}</span></td>
                    <td className={`px-4 py-3 font-semibold ${entry.points > 0 ? "text-green-700" : "text-gray-600"}`}>{entry.points > 0 ? "+" : ""}{entry.points}</td>
                    <td className="px-4 py-3">{entry.expiresAt ? fmt(entry.expiresAt) : "Never"}</td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{fmt(entry.createdAt)}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "orders" ? (
          orders.length === 0 ? (
            <p className="text-center py-12 text-gray-400">
              No reward activity yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50/60 text-xs font-semibold uppercase tracking-wider text-[#1D1D1F]">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Earned</th>
                    <th className="px-4 py-3">Redeemed</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {orders.map((o) => (
                    <tr key={o._id} className="hover:bg-gray-50/30">
                      <td className="px-4 py-3">
                        <Link
                          href={`/dashboard/orders/${o._id}`}
                          className="font-mono text-xs text-[#1D1D1F] hover:underline"
                        >
                          {formatOrderId(o)}
                        </Link>
                      </td>
                      <td className="px-4 py-3">{o.customerName || "—"}</td>
                      <td className="px-4 py-3 font-medium text-green-700">
                        +{o.rewardPointsEarned}
                        {(o.rewardPointsBonus > 0 || o.rewardPointsSpendBonus > 0) && <span className="block text-xs font-normal text-gray-500">Bonuses: {o.rewardPointsBonus || 0} quantity + {o.rewardPointsSpendBonus || 0} spend</span>}
                      </td>
                      <td className="px-4 py-3 text-amber-700">
                        {o.rewardPointsRedeemed > 0
                          ? `-${o.rewardPointsRedeemed} (৳${o.rewardPointsDiscount})`
                          : "—"}
                      </td>
                      <td className="px-4 py-3 capitalize">{o.status}</td>
                      <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                        {fmt(o.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : users.length === 0 ? (
          <p className="text-center py-12 text-gray-400">
            No users with reward balance.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50/60 text-xs font-semibold uppercase tracking-wider text-[#1D1D1F]">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Balance</th>
                  <th className="px-4 py-3">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-medium">{u.name || "—"}</td>
                    <td className="px-4 py-3 text-gray-600">{u.email}</td>
                    <td className="px-4 py-3 font-bold text-[#1D1D1F]">
                      {u.rewardPointsBalance}
                    </td>
                    <td className="px-4 py-3">
                      ৳{Math.floor((u.rewardPointsBalance || 0) / pointsPerTk)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
