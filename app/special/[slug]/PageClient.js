"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useUrlParam } from "@/hooks/useUrlParam";
import AllProductsClient from "@/components/category/AllProductsClient";
import CountdownTimer from "@/components/ui/CountdownTimer";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

function SpecialPageContent() {
  const slug = useUrlParam();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const loadPage = useCallback(async () => {
    if (!slug || slug === "__placeholder__") return;
    try {
      const r = await fetch(`${API}/api/special-pages/${encodeURIComponent(slug)}`, {
        cache: "no-store",
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "Page not found");
      setData(body);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [slug]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const handleTimerExpire = useCallback(() => {
    loadPage();
    setRefreshKey((k) => k + 1);
  }, [loadPage]);

  if (error) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Page unavailable</h1>
        <p className="mt-2 text-gray-600">{error}</p>
      </main>
    );
  }
  if (!data) {
    return (
      <div className="mx-auto max-w-7xl animate-pulse px-4 py-16">
        <div className="h-56 rounded-2xl bg-gray-100" />
        <div className="mt-8 h-8 w-1/3 rounded bg-gray-100" />
      </div>
    );
  }

  const { page, serverTime } = data;
  let afterBanner = null;
  if (page.hasTimer) {
    if (page.offerStatus === "live" && page.offerEndAt) {
      afterBanner = (
        <CountdownTimer
          targetDate={page.offerEndAt}
          serverTime={serverTime}
          label="Offer ends in"
          variant="card"
          onExpire={handleTimerExpire}
          className="w-full max-w-md px-6 py-4 shadow-xl"
        />
      );
    } else if (page.offerStatus === "upcoming" && page.offerStartAt) {
      afterBanner = (
        <CountdownTimer
          targetDate={page.offerStartAt}
          serverTime={serverTime}
          label="Offer starts in"
          variant="card"
          onExpire={handleTimerExpire}
          className="w-full max-w-md px-6 py-4 shadow-xl"
        />
      );
    } else if (page.offerStatus === "ended") {
      afterBanner = (
        <div className="mx-auto w-full max-w-xl rounded-2xl border border-gray-200 bg-white px-8 py-5 text-center shadow-xl">
          <p className="text-base font-bold uppercase tracking-wider text-gray-900 sm:text-lg">
            Offer Ended
          </p>
          <p className="mt-1 text-sm text-gray-600">
            This offer has ended. Products are now showing their regular prices.
          </p>
        </div>
      );
    }
  }

  return (
    <AllProductsClient
      key={refreshKey}
      fixedProductIds={data.productIds || []}
      specialCategoryIds={data.categoryIds || []}
      pageTitle={page.name}
      pageDescription={page.description || `Shop the ${page.name} collection.`}
      pageBanner={page.banner?.url || ""}
      afterBanner={afterBanner}
    />
  );
}

export default function SpecialPageClient() {
  return (
    <Suspense>
      <SpecialPageContent />
    </Suspense>
  );
}
