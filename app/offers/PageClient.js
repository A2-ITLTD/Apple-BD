"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import CountdownTimer from "@/components/ui/CountdownTimer";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

export default function OffersPageClient() {
  const [items, setItems] = useState([]);
  const [serverTime, setServerTime] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOffers = async () => {
    try {
      const res = await fetch(`${API}/api/special-pages?offers=true`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load offers");
      setItems(data.items || []);
      setServerTime(data.serverTime || null);
      setError("");
    } catch (e) {
      setError(e.message || "Could not load offers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOffers();
  }, []);

  // Show live & upcoming timed offers and non-timed special pages; hide ended timed offers
  const visibleItems = items.filter((p) => p.offerStatus !== "ended");

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:py-14">
      <header className="mb-8 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
          Offers &amp; Special Pages
        </h1>
        <p className="mt-2 text-sm text-gray-600 sm:text-base">
          Grab limited-time deals before the countdown runs out.
        </p>
      </header>

      {loading && (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-96 animate-pulse rounded-2xl bg-gray-100"
            />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && visibleItems.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center">
          <h2 className="text-lg font-semibold text-gray-900">
            No active offers right now
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Check back soon for new flash sales and special deals.
          </p>
          <Link
            href="/products"
            className="mt-5 inline-flex items-center rounded-full bg-gray-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800"
          >
            Browse All Products
          </Link>
        </div>
      )}

      {!loading && !error && visibleItems.length > 0 && (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((page) => {
            const isLive = page.offerStatus === "live";
            const isUpcoming = page.offerStatus === "upcoming";
            const timerTarget = isUpcoming
              ? page.offerStartAt
              : isLive
                ? page.offerEndAt
                : null;

            return (
              <Link
                key={page._id}
                href={`/special/${page.slug}/`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-lg"
              >
                {/* 16:9 Banner — prevents text cropping */}
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-gray-100">
                  {page.cardImage?.url || page.banner?.url ? (
                    <img
                      src={page.cardImage?.url || page.banner?.url}
                      alt={page.cardImage?.alt || page.banner?.alt || page.name}
                      className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-gray-900 to-gray-700 px-4 text-center text-lg font-bold text-white">
                      {page.name}
                    </div>
                  )}
                  {(isLive || isUpcoming) && (
                    <span
                      className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide shadow-sm ${
                        isLive
                          ? "bg-emerald-600 text-white"
                          : "bg-amber-500 text-white"
                      }`}
                    >
                      {isLive && (
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                      )}
                      {isLive ? "Live Offer" : "Upcoming"}
                    </span>
                  )}
                </div>

                {/* Centered title + white divided countdown box + View Details button */}
                <div className="flex flex-1 flex-col items-center px-5 pb-5 pt-4 text-center">
                  <h2 className="text-lg font-semibold leading-snug text-gray-900 sm:text-xl">
                    {page.name}
                  </h2>

                  {timerTarget && (
                    <div className="mt-4 w-full">
                      <CountdownTimer
                        targetDate={timerTarget}
                        serverTime={serverTime}
                        variant="card"
                        onExpire={loadOffers}
                      />
                    </div>
                  )}

                  <div className="mt-auto w-full pt-4">
                    <span className="inline-flex w-full items-center justify-center rounded-xl bg-[#1D1D1F] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition group-hover:bg-black">
                      View Details
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
