"use client";

import { Suspense, useEffect, useState } from "react";
import { useUrlParam } from "@/hooks/useUrlParam";
import AllProductsClient from "@/components/category/AllProductsClient";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

function SpecialPageContent() {
  const slug = useUrlParam();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!slug || slug === "__placeholder__") return;
    let active = true;
    fetch(`${API}/api/special-pages/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then(async (r) => { const body = await r.json(); if (!r.ok) throw new Error(body.error || "Page not found"); return body; })
      .then((body) => { if (active) setData(body); })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [slug]);

  if (error) return <main className="mx-auto max-w-4xl px-4 py-20 text-center"><h1 className="text-2xl font-bold">Page unavailable</h1><p className="mt-2 text-gray-600">{error}</p></main>;
  if (!data) return <div className="mx-auto max-w-7xl animate-pulse px-4 py-16"><div className="h-56 rounded-2xl bg-gray-100" /><div className="mt-8 h-8 w-1/3 rounded bg-gray-100" /></div>;
  return <AllProductsClient fixedProductIds={data.productIds || []} specialCategoryIds={data.categoryIds || []} pageTitle={data.page.name} pageDescription={data.page.description || `Shop the ${data.page.name} collection.`} pageBanner={data.page.banner?.url || ""} />;
}

export default function SpecialPageClient() {
  return <Suspense><SpecialPageContent /></Suspense>;
}
