"use client";

import { useEffect, useRef, useState } from "react";

function formatRemaining(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds };
}

const pad = (n) => String(n).padStart(2, "0");

/**
 * Reusable countdown timer synced to optional `serverTime` (ISO string or ms).
 * Calls `onExpire` once when remaining time reaches 0.
 */
export default function CountdownTimer({
  targetDate,
  serverTime,
  label = "Offer ends in",
  compact = false,
  variant = "bar", // "bar" | "card"
  onExpire,
  className = "",
}) {
  const offsetRef = useRef(0);
  const expiredRef = useRef(false);

  const computeRemaining = () => {
    if (!targetDate) return 0;
    const targetMs = new Date(targetDate).getTime();
    if (Number.isNaN(targetMs)) return 0;
    return Math.max(0, targetMs - (Date.now() + offsetRef.current));
  };

  const [remaining, setRemaining] = useState(() => {
    if (serverTime) {
      const serverMs = new Date(serverTime).getTime();
      if (!Number.isNaN(serverMs)) {
        offsetRef.current = serverMs - Date.now();
      }
    }
    return computeRemaining();
  });

  useEffect(() => {
    expiredRef.current = false;
    if (serverTime) {
      const serverMs = new Date(serverTime).getTime();
      if (!Number.isNaN(serverMs)) {
        offsetRef.current = serverMs - Date.now();
      }
    }
    const tick = () => {
      const next = computeRemaining();
      setRemaining(next);
      if (next <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        if (onExpire) onExpire();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetDate, serverTime]);

  if (!targetDate) return null;

  const { days, hours, minutes, seconds } = formatRemaining(remaining);

  if (remaining <= 0) {
    return (
      <div
        className={`inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600 ${className}`}
      >
        Offer ended
      </div>
    );
  }

  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 rounded-full bg-gray-900 px-2.5 py-1 text-xs font-semibold tabular-nums text-white ${className}`}
      >
        <span className="text-gray-300 font-normal">{label}</span>
        <span>
          {days > 0 ? `${days}d ` : ""}
          {pad(hours)}:{pad(minutes)}:{pad(seconds)}
        </span>
      </div>
    );
  }

  if (variant === "card") {
    const units = [
      { value: pad(days), unit: "DAY" },
      { value: pad(hours), unit: "HRS" },
      { value: pad(minutes), unit: "MIN" },
      { value: pad(seconds), unit: "SEC" },
    ];
    return (
      <div
        className={`flex items-center justify-between rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-[0_2px_12px_rgba(0,0,0,0.06)] tabular-nums ${className}`}
      >
        {units.map((u, idx) => (
          <div key={u.unit} className="flex flex-1 items-center">
            {idx > 0 && <span className="h-7 w-px bg-gray-200" />}
            <div className="flex flex-1 flex-col items-center">
              <span className="text-lg font-bold leading-tight text-gray-900">
                {u.value}
              </span>
              <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-gray-500">
                {u.unit}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`mx-auto flex max-w-2xl flex-col items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-gray-900 px-5 py-3.5 text-white shadow-sm sm:flex-row sm:gap-5 ${className}`}
    >
      <span className="text-xs font-semibold uppercase tracking-wider text-gray-300">
        {label}
      </span>
      <div className="flex items-center gap-2 tabular-nums">
        {days > 0 && (
          <>
            <div className="flex min-w-[52px] flex-col items-center rounded-lg bg-white/10 px-2.5 py-1.5">
              <span className="text-lg font-bold leading-none sm:text-xl">
                {pad(days)}
              </span>
              <span className="mt-0.5 text-[10px] uppercase text-gray-300">
                Days
              </span>
            </div>
            <span className="text-lg font-bold text-gray-400">:</span>
          </>
        )}
        <div className="flex min-w-[52px] flex-col items-center rounded-lg bg-white/10 px-2.5 py-1.5">
          <span className="text-lg font-bold leading-none sm:text-xl">
            {pad(hours)}
          </span>
          <span className="mt-0.5 text-[10px] uppercase text-gray-300">
            Hrs
          </span>
        </div>
        <span className="text-lg font-bold text-gray-400">:</span>
        <div className="flex min-w-[52px] flex-col items-center rounded-lg bg-white/10 px-2.5 py-1.5">
          <span className="text-lg font-bold leading-none sm:text-xl">
            {pad(minutes)}
          </span>
          <span className="mt-0.5 text-[10px] uppercase text-gray-300">
            Min
          </span>
        </div>
        <span className="text-lg font-bold text-gray-400">:</span>
        <div className="flex min-w-[52px] flex-col items-center rounded-lg bg-white/10 px-2.5 py-1.5">
          <span className="text-lg font-bold leading-none sm:text-xl">
            {pad(seconds)}
          </span>
          <span className="mt-0.5 text-[10px] uppercase text-gray-300">
            Sec
          </span>
        </div>
      </div>
    </div>
  );
}
