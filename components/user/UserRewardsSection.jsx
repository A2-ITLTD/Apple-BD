"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { formatOrderId } from "@/lib/orderId";
import { useLanguage } from "@/components/context/LanguageContext";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

function fmt(date) {
  return new Date(date).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function UserRewardsSection() {
  const { t } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    fetch(`${API}/api/user/rewards`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 text-center text-gray-400">
        {t("rewards.loading")}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <h2 className="text-xl font-bold text-[#1F2937] mb-2">
          {t("rewards.title")}
        </h2>
        <p className="text-gray-600">{t("rewards.login_prompt")}</p>
      </div>
    );
  }

  const { balance, balanceValueTk, pointsPerTk, totals, orders } = data;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <h2 className="text-xl md:text-2xl font-bold text-[#1F2937] mb-1">
          {t("rewards.title")}
        </h2>
        <p className="text-sm text-[#6B7280] mb-6">
          {t("rewards.desc_prefix")} {pointsPerTk} {t("rewards.points_rate")}
        </p>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="rounded-xl bg-gray-100 border border-gray-100 p-4">
            <p className="text-xs text-[#1D1D1F] uppercase font-semibold">
              {t("rewards.available")}
            </p>
            <p className="text-3xl font-bold text-black mt-1">{balance}</p>
            <p className="text-sm text-[#1D1D1F] mt-0.5">
              ≈ ৳{balanceValueTk} off
            </p>
          </div>
          <div className="rounded-xl bg-green-50 border border-green-100 p-4">
            <p className="text-xs text-green-700 uppercase font-semibold">
              {t("rewards.earned")}
            </p>
            <p className="text-3xl font-bold text-green-800 mt-1">
              {totals.earned}
            </p>
            <p className="text-sm text-green-700 mt-0.5">
              {t("rewards.earned_desc")}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-100 p-4">
            <p className="text-xs text-amber-700 uppercase font-semibold">
              {t("rewards.pending")}
            </p>
            <p className="text-3xl font-bold text-amber-800 mt-1">
              {totals.pending}
            </p>
            <p className="text-sm text-amber-700 mt-0.5">
              {t("rewards.pending_desc")}
            </p>
          </div>
        </div>
      </div>

      {data.activity?.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h3 className="font-semibold text-[#1F2937]">Points activity</h3>
            <p className="text-xs text-[#6B7280] mt-0.5">Recent signup, order, redemption, refund, and expiry entries.</p>
          </div>
          <ul className="divide-y divide-gray-100">
            {data.activity.map((entry) => (
              <li key={entry._id} className="flex items-center justify-between gap-4 px-6 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium capitalize text-gray-800">{entry.kind.replaceAll("_", " ")}</span>
                  <span className="block text-xs text-gray-500">{entry.note || fmt(entry.createdAt)}{entry.expiresAt ? ` · Expires ${fmt(entry.expiresAt)}` : ""}</span>
                </span>
                <span className={`shrink-0 font-semibold ${entry.points > 0 ? "text-green-700" : "text-gray-600"}`}>
                  {entry.points > 0 ? "+" : ""}{entry.points} pts
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-[#1F2937]">
            {t("rewards.orders_title")}
          </h3>
          <p className="text-xs text-[#6B7280] mt-0.5">
            {t("rewards.orders_desc")}
          </p>
        </div>

        {orders.length === 0 ? (
          <p className="text-center py-10 text-gray-400 text-sm">
            {t("rewards.no_orders")}{" "}
            <Link href="/" className="text-[#1D1D1F] hover:underline">
              {t("rewards.start_shopping")}
            </Link>
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {orders.map((order) => (
              <li key={order._id}>
                <button
                  type="button"
                  onClick={() =>
                    setExpanded(expanded === order._id ? null : order._id)
                  }
                  className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-gray-50"
                >
                  <div>
                    <p className="font-mono text-sm font-semibold text-gray-800">
                      {formatOrderId(order)}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {fmt(order.createdAt)} ·{" "}
                      <span className="capitalize">{order.status}</span>
                      {order.credited && (
                        <span className="text-green-600 ml-1">· credited</span>
                      )}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-[#1D1D1F]">
                      +{order.orderPoints} pts
                    </p>
                    {order.rewardPointsRedeemed > 0 && (
                      <p className="text-xs text-gray-500">
                        {t("rewards.used_pts")} {order.rewardPointsRedeemed} pts
                      </p>
                    )}
                  </div>
                </button>
                {expanded === order._id && (
                  <div className="px-6 pb-4 bg-gray-100/40">
                    <ul className="space-y-2 text-sm">
                      {order.items.map((item, i) => (
                        <li
                          key={i}
                          className="flex justify-between text-gray-700 border-b border-gray-100 pb-2 last:border-0"
                        >
                          <span>
                            {item.title} × {item.quantity}
                            <span className="text-gray-400 text-xs block">
                              {item.rewardPoints} {t("rewards.pts_each")}
                            </span>
                          </span>
                          <span className="font-semibold text-[#1D1D1F]">
                            {item.lineRewardPoints} pts
                          </span>
                        </li>
                      ))}
                    </ul>
                    {order.rewardPointsBonus > 0 && (
                      <p className="text-sm text-green-700 mt-3">Quantity bonus: +{order.rewardPointsBonus} pts</p>
                    )}
                    {order.rewardPointsSpendBonus > 0 && (
                      <p className="text-sm text-green-700 mt-1">Minimum spend bonus: +{order.rewardPointsSpendBonus} pts</p>
                    )}
                    <p className="text-sm font-semibold text-[#1F2937] mt-3 pt-2 border-t border-gray-100">
                      {t("rewards.order_total")} {order.orderPoints} pts
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
