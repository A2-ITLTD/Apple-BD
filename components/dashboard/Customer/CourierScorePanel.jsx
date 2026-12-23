"use client";

import React, { useEffect } from "react";
import { saveCustomerTier } from "./RiskMeterIcon";

const COURIER_DISPLAY = [
  { key: "pathao", name: "Pathao" },
  { key: "steadfast", name: "SteadFast" },
  { key: "redx", name: "REDX" },
];

const TIER_STYLES = {
  new_customer: {
    stroke: "#9ca3af",
    text: "text-gray-600",
    badge: "bg-gray-100 text-gray-700 border-gray-200",
    label: "New Customer",
  },
  risky_customer: {
    stroke: "#ef4444",
    text: "text-red-600",
    badge: "bg-red-50 text-red-700 border-red-200",
    label: "Risky Customer",
  },
  bad_customer: {
    stroke: "#ef4444",
    text: "text-red-600",
    badge: "bg-red-50 text-red-700 border-red-200",
    label: "Risky Customer",
  },
  blocked: {
    stroke: "#dc2626",
    text: "text-red-700",
    badge: "bg-red-100 text-red-800 border-red-300",
    label: "Blocked",
  },
  moderate_customer: {
    stroke: "#f59e0b",
    text: "text-amber-600",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    label: "Moderate Customer",
  },
  regular_customer: {
    stroke: "#3b82f6",
    text: "text-blue-600",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    label: "Regular Customer",
  },
  good_customer: {
    stroke: "#3b82f6",
    text: "text-blue-600",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    label: "Good Customer",
  },
  excellent_customer: {
    stroke: "#10b981",
    text: "text-emerald-600",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    label: "Excellent Customer",
  },
};

function resolveTierFromCourier(row) {
  if (!row || !row.configured) {
    return { ...TIER_STYLES.new_customer, label: "Not connected", inactive: true };
  }
  if (row.error) {
    return { ...TIER_STYLES.risky_customer, label: "Error", inactive: true, error: row.error };
  }
  if (row.ratingBased) {
    const style = TIER_STYLES[row.rating] || TIER_STYLES.new_customer;
    return style;
  }
  const total = Number(row.total) || 0;
  const rate = Number(row.successRate) || 0;
  if (total <= 0) return TIER_STYLES.new_customer;
  if (rate >= 90) return TIER_STYLES.excellent_customer;
  if (rate >= 75) return TIER_STYLES.good_customer;
  if (rate >= 50) return TIER_STYLES.moderate_customer;
  return TIER_STYLES.risky_customer;
}

function CourierMeterCard({ name, row }) {
  const tier = resolveTierFromCourier(row);
  const p = tier.inactive ? 0 : Math.min(100, Math.max(0, Number(row?.successRate) || 0));
  const r = 42;
  const c = 2 * Math.PI * r;
  const half = c / 2;
  const offset = half - (p / 100) * half;

  return (
    <div className="flex flex-col items-center rounded-xl border border-gray-200 bg-white p-4 text-center shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
        {name}
      </p>

      <svg width="112" height="66" viewBox="0 0 112 66" className="overflow-visible">
        <path
          d="M 14 58 A 42 42 0 0 1 98 58"
          fill="none"
          stroke="#e5e7eb"
          strokeWidth="10"
          strokeLinecap="round"
        />
        {!tier.inactive && (
          <path
            d="M 14 58 A 42 42 0 0 1 98 58"
            fill="none"
            stroke={tier.stroke}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${half} ${c}`}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 0.5s ease, stroke 0.3s ease" }}
          />
        )}
      </svg>

      <p className={`text-xl font-bold -mt-2 ${tier.inactive ? "text-gray-400" : tier.text}`}>
        {tier.inactive ? "—" : `${p.toFixed(0)}%`}
      </p>

      <span
        className={`mt-2 inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${tier.badge}`}
        title={tier.error || ""}
      >
        {tier.label}
      </span>

      {row?.ratingBased && row?.addressCount > 0 && (
        <p className="mt-1.5 text-[10px] text-gray-400">
          {row.addressCount} address{row.addressCount !== 1 ? "es" : ""} on record
        </p>
      )}
      {tier.error && (
        <p className="mt-1.5 text-[10px] text-red-500 leading-tight line-clamp-2">
          {tier.error}
        </p>
      )}
    </div>
  );
}

function SummaryCard({ icon, label, value, tint }) {
  return (
    <div className={`rounded-xl border p-4 flex items-center gap-3 ${tint}`}>
      <div className="text-2xl">{icon}</div>
      <div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="text-2xl font-bold tracking-tight text-[#1F2937] work-sans">
          {value}
        </p>
      </div>
    </div>
  );
}

export default function CourierScorePanel({
  lifetime,
  phone,
  loading,
  onRefresh,
}) {
  // Save the checked customer's tier locally so the Order Board dot updates
  // immediately and persists across reloads without extra API calls.
  useEffect(() => {
    if (!phone || !lifetime || lifetime.error) return;
    const summary = lifetime.summary || {};
    const tierKey = summary.customerTier?.key;
    const rate = summary.deliverySuccessRate ?? null;
    if (tierKey) {
      saveCustomerTier(phone, tierKey, rate);
    }
  }, [phone, lifetime]);

  if (!phone) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
        No customer mobile number — a 01XXXXXXXXX number is required for the
        courier score check.
      </div>
    );
  }

  if (loading && !lifetime) {
    return (
      <div className="rounded-2xl border bg-white p-10 text-center text-gray-400 text-sm">
        Loading lifetime history from courier panels…
      </div>
    );
  }

  if (lifetime?.error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        {lifetime.error}
      </div>
    );
  }

  if (!lifetime) return null;

  const summary = lifetime.summary || {};
  const couriers = lifetime.couriers || {};
  const storeStats = lifetime.storeStats || null;
  const totalCount = storeStats ? storeStats.total : (summary.totalParcels ?? 0);
  const deliveredCount = storeStats ? storeStats.delivered : (summary.totalDelivered ?? 0);
  const cancelledCount = storeStats ? storeStats.cancelled : (summary.totalCancelled ?? 0);

  return (
    <div className="rounded-2xl border bg-white shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3 bg-gray-50/80">
        <div>
          <h2 className="text-base font-bold text-gray-900">Courier Score</h2>
          <p className="text-xs text-gray-500">{phone}</p>
        </div>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        )}
      </div>

      <div className="p-5 space-y-5">
        {/* 3 Separate Courier Meter Panels */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {COURIER_DISPLAY.map(({ key, name }) => (
            <CourierMeterCard key={key} name={name} row={couriers[key] || {}} />
          ))}
        </div>

        {/* 3 Store Order History Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SummaryCard
            icon="📦"
            label="Store Orders"
            value={totalCount}
            tint="bg-gray-50 border-gray-200"
          />
          <SummaryCard
            icon="🚚"
            label="Delivered"
            value={deliveredCount}
            tint="bg-emerald-50 border-emerald-200"
          />
          <SummaryCard
            icon="✕"
            label="Cancelled / Returned"
            value={cancelledCount}
            tint="bg-red-50 border-red-200"
          />
        </div>

        {/* Scale Legend */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-gray-100 pt-3">
          <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
            Scale:
          </span>
          <span className="rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-700">
            New (0)
          </span>
          <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-medium text-red-700">
            Risky (&lt;50%)
          </span>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
            Moderate (50–74%)
          </span>
          <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">
            Good (75–89%)
          </span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
            Excellent (90%+)
          </span>
        </div>

        {lifetime.fetchedAt && (
          <p className="text-[11px] text-gray-400">
            Updated {new Date(lifetime.fetchedAt).toLocaleString()}
            {lifetime.cached ? " (cached)" : ""}
          </p>
        )}
      </div>
    </div>
  );
}
