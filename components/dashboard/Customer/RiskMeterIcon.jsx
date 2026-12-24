"use client";

import React, { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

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

// Shared in-memory cache hydrated once per page session from MongoDB
let dbTiersMap = null;
let dbTiersPromise = null;

function loadTiersFromMongo() {
  if (dbTiersMap) return Promise.resolve(dbTiersMap);
  if (!dbTiersPromise) {
    dbTiersPromise = fetch(`${API}/api/admin/couriers/saved-tiers`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : { tiers: {} }))
      .then((data) => {
        dbTiersMap = data?.tiers || {};
        return dbTiersMap;
      })
      .catch(() => {
        dbTiersMap = {};
        return dbTiersMap;
      });
  }
  return dbTiersPromise;
}

export function saveCustomerTier(phone, tierKey, percent = null) {
  const key = normalizePhone(phone);
  if (!key || !tierKey) return;
  if (!dbTiersMap) dbTiersMap = {};
  dbTiersMap[key] = { tierKey, successRate: percent, updatedAt: Date.now() };
  try {
    window.dispatchEvent(
      new CustomEvent("customerTierUpdated", {
        detail: { phone: key, tierKey, percent },
      }),
    );
  } catch {
    // ignore outside browser
  }
}

export function getSavedCustomerTier(phone) {
  const key = normalizePhone(phone);
  if (!key || !dbTiersMap) return null;
  const entry = dbTiersMap[key];
  return entry
    ? { tierKey: entry.tierKey, percent: entry.successRate ?? entry.percent ?? null }
    : null;
}

/**
 * Small color-coded round dot indicating a customer's saved risk tier
 * loaded from MongoDB (`customercourierscores`). Zero courier API calls —
 * every admin account sees the exact same saved colors.
 */
export default function RiskMeterIcon({
  phone = null,
  tierKey = null,
  percent = null,
  className = "",
}) {
  const [saved, setSaved] = useState(() => getSavedCustomerTier(phone));

  useEffect(() => {
    if (!phone) return;
    const norm = normalizePhone(phone);
    let active = true;

    loadTiersFromMongo().then(() => {
      if (active) setSaved(getSavedCustomerTier(norm));
    });

    const handler = (e) => {
      if (e?.detail?.phone === norm) {
        setSaved({ tierKey: e.detail.tierKey, percent: e.detail.percent });
      }
    };
    window.addEventListener("customerTierUpdated", handler);
    return () => {
      active = false;
      window.removeEventListener("customerTierUpdated", handler);
    };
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
