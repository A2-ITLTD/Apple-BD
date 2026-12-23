"use client";

import React, { useEffect, useState } from "react";

const STORAGE_KEY = "applebd_customer_tiers_v1";

const DOT_CONFIG = {
  new_customer: { color: "bg-gray-400", label: "New Customer" },
  risky_customer: { color: "bg-red-500", label: "Risky Customer" },
  bad_customer: { color: "bg-red-500", label: "Risky Customer" },
  blocked: { color: "bg-red-700", label: "Blocked" },
  moderate_customer: { color: "bg-amber-500", label: "Moderate Customer" },
  regular_customer: { color: "bg-blue-500", label: "Good Customer" },
  good_customer: { color: "bg-blue-500", label: "Good Customer" },
  excellent_customer: { color: "bg-emerald-500", label: "Excellent Customer" },
};

function normalizePhone(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("880")) digits = digits.slice(3);
  if (digits.startsWith("88") && digits.length === 13) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("1")) digits = `0${digits}`;
  return digits;
}

export function saveCustomerTier(phone, tierKey, percent = null) {
  const key = normalizePhone(phone);
  if (!key || !tierKey) return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[key] = { tierKey, percent, updatedAt: Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent("customerTierUpdated", { detail: { phone: key, tierKey, percent } }));
  } catch {
    // ignore storage quota errors
  }
}

export function getSavedCustomerTier(phone) {
  const key = normalizePhone(phone);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return map[key] || null;
  } catch {
    return null;
  }
}

/**
 * Small color-coded round dot indicating a customer's cached risk tier.
 * Zero API requests — reads from localStorage and updates live when
 * a customer's Courier Score modal is opened or refreshed.
 */
export default function RiskMeterIcon({
  phone = null,
  tierKey = null,
  percent = null,
  className = "",
}) {
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    if (!phone) return;
    setSaved(getSavedCustomerTier(phone));
    const norm = normalizePhone(phone);
    const handler = (e) => {
      if (e?.detail?.phone === norm) {
        setSaved({ tierKey: e.detail.tierKey, percent: e.detail.percent });
      }
    };
    window.addEventListener("customerTierUpdated", handler);
    return () => window.removeEventListener("customerTierUpdated", handler);
  }, [phone]);

  const activeTierKey = tierKey || saved?.tierKey || null;
  const activePercent = percent ?? saved?.percent ?? null;
  const cfg = (activeTierKey && DOT_CONFIG[activeTierKey]) || null;

  const title = cfg
    ? activePercent !== null && activePercent !== undefined
      ? `${cfg.label} (${Math.round(activePercent)}%)`
      : cfg.label
    : "Not checked yet — click name to check score";

  return (
    <span
      title={title}
      aria-label={title}
      className={`inline-block h-2.5 w-2.5 rounded-full ring-2 ring-white shadow-sm shrink-0 ${
        cfg ? cfg.color : "bg-gray-200"
      } ${className}`}
    />
  );
}
