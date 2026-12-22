"use client";

import React from "react";

const METER_CONFIG = {
  new_customer: { color: "#9ca3af", angle: -70, label: "New Customer" },
  risky_customer: { color: "#ef4444", angle: -45, label: "Risky Customer" },
  moderate_customer: { color: "#f59e0b", angle: 0, label: "Moderate Customer" },
  good_customer: { color: "#3b82f6", angle: 42, label: "Good Customer" },
  excellent_customer: { color: "#10b981", angle: 70, label: "Excellent Customer" },
};

/**
 * Compact semi-circle speedometer icon color-coded by customer risk tier.
 */
export default function RiskMeterIcon({
  tierKey = null,
  percent = null,
  className = "",
}) {
  const cfg = (tierKey && METER_CONFIG[tierKey]) || null;
  const color = cfg ? cfg.color : "#d1d5db";
  const angle = cfg ? cfg.angle : -70;
  const title = cfg
    ? percent !== null && percent !== undefined
      ? `${cfg.label} (${percent}%)`
      : cfg.label
    : "Click to check Courier Score";

  return (
    <span
      title={title}
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <svg
        width="18"
        height="11"
        viewBox="0 0 24 14"
        fill="none"
        aria-label={title}
      >
        {/* Background track */}
        <path
          d="M 3 12 A 9 9 0 0 1 21 12"
          stroke="#e5e7eb"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Active colored arc */}
        {cfg && (
          <path
            d="M 3 12 A 9 9 0 0 1 21 12"
            stroke={color}
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}
        {/* Needle */}
        <g transform={`rotate(${angle} 12 12)`}>
          <line
            x1="12"
            y1="12"
            x2="12"
            y2="4.5"
            stroke={cfg ? color : "#9ca3af"}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
        <circle cx="12" cy="12" r="1.8" fill={cfg ? color : "#9ca3af"} />
      </svg>
    </span>
  );
}
