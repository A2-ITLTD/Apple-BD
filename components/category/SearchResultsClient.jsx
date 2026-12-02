"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import ProductCard from "@/components/product/ProductCard";
import ProductFilters from "@/components/product/ProductFilters";
import NoProductsFound from "@/components/ui/NoProductsFound";
import SortDropdown from "@/components/product/SortDropdown";
import Link from "next/link";
import { getDisplayPrice } from "@/lib/pricing";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

export default function SearchResultsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams.get("q") || "";

  const [allProducts, setAllProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [sortOption, setSortOption] = useState("position");
  const [activeFilters, setActiveFilters] = useState({
    priceRange: [0, 0],
    expandedSubIds: new Set(),
    brands: new Set(),
    minRating: null,
  });

  // fetch whenever query changes
  useEffect(() => {
    if (!query.trim()) {
      setAllProducts([]);
      setTotal(0);
      return;
    }
    // reset the sorting & filters when user submits a new query
    setSortOption("position");
    setActiveFilters({
      priceRange: [0, 0],
      expandedSubIds: new Set(),
      brands: new Set(),
      minRating: null,
    });
    const controller = new AbortController();
    setLoading(true);
    (async () => {
      try {
        const res = await fetch(
          `${API}/api/products?q=${encodeURIComponent(query.trim())}&limit=100`,
          { signal: controller.signal },
        );
        const json = await res.json();
        if (controller.signal.aborted) return;
        const items = json.items || [];
        setAllProducts(items);
        setTotal(json.total || items.length);
      } catch (err) {
        if (err.name === "AbortError") return;
        console.error("search results error", err);
        setAllProducts([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [query]);

  // live filtered list — reacts instantly to any filter change
  const filtered = useMemo(() => {
    const { priceRange, expandedSubIds, brands, minRating } = activeFilters;
    // priceRange defaults to [0, 0] until the filter sidebar initializes its
    // bounds from the products. Treat a zero max as "no price filter set" so we
    // don't filter every product out before the sidebar reports real bounds.
    const hasPriceFilter = priceRange[1] > 0;
    return allProducts.filter((p) => {
      const price = getDisplayPrice(p).price;
      if (hasPriceFilter && (price < priceRange[0] || price > priceRange[1]))
        return false;
      if (expandedSubIds.size > 0 && !expandedSubIds.has(String(p.categoryId)))
        return false;
      if (brands.size > 0 && (!p.department || !brands.has(p.department)))
        return false;
      if (minRating !== null && (p.averageRating || 0) < minRating)
        return false;
      return true;
    });
  }, [allProducts, activeFilters]);

  const hasExpress = (p) => {
    return p.express || p.expressDelivery;
  };

  const sorted = useMemo(() => {
    let list = [...filtered];
    switch (sortOption) {
      case "newest":
        list.sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
        );
        break;
      case "oldest":
        list.sort(
          (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0),
        );
        break;
      case "nameAsc":
        list.sort((a, b) =>
          (a.title || a.name || "").localeCompare(b.title || b.name || ""),
        );
        break;
      case "nameDesc":
        list.sort((a, b) =>
          (b.title || b.name || "").localeCompare(a.title || a.name || ""),
        );
        break;
      case "priceHigh":
        list.sort(
          (a, b) => getDisplayPrice(b).price - getDisplayPrice(a).price,
        );
        break;
      case "priceLow":
        list.sort(
          (a, b) => getDisplayPrice(a).price - getDisplayPrice(b).price,
        );
        break;
      case "expressDelivery":
        list.sort(
          (a, b) => (hasExpress(b) ? -1 : 1) - (hasExpress(a) ? -1 : 1),
        );
        break;
      default:
        break;
    }
    return list;
  }, [filtered, sortOption]);

  return (
    <div className="max-w-7xl mx-auto px-2 md:px-4 lg:px-6 py-8">
      {/* Back button */}
      <button
        onClick={() => router.back()}
        className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 mb-2 transition"
      >
        <span className="text-xs">‹</span> Back
      </button>
      {/* Breadcrumb */}
      <div className="text-sm text-gray-500 mb-4">
        <Link href="/" className="hover:underline">
          Home
        </Link>{" "}
        &gt; <span className="text-gray-900">Search: &quot;{query}&quot;</span>
      </div>

      {/* Heading */}
      <h1 className="text-2xl font-semibold text-center mb-8 text-gray-800">
        Search result for &ldquo;<span className="font-bold"> {query} </span>
        &rdquo;
      </h1>

      {loading ? (
        <div className="flex justify-center items-center py-32">
          <svg
            className="animate-spin w-8 h-8 text-red-500"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v8z"
            />
          </svg>
        </div>
      ) : !query.trim() ? (
        <p className="text-center text-gray-500 py-24">
          Enter a search term to find products.
        </p>
      ) : allProducts.length === 0 ? (
        <NoProductsFound message={`We couldn't find anything for "${query}".`} />
      ) : (
        <div className="flex gap-6">
          {/* Filters sidebar */}
          <div className="hidden lg:block w-72 shrink-0">
            <ProductFilters
              products={allProducts}
              subcategories={[]}
              onChange={setActiveFilters}
            />
          </div>

          {/* Products */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-gray-500">
                Showing{" "}
                <span className="font-semibold text-gray-800">
                  {filtered.length}
                </span>{" "}
                of <span className="font-semibold text-gray-800">{total}</span>{" "}
                products
              </p>
              <SortDropdown value={sortOption} onChange={setSortOption} />
            </div>

            {filtered.length === 0 ? (
              <p className="text-center text-gray-500 py-24">
                No products match the current filters.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                {sorted.map((p) => (
                  <ProductCard
                    key={p._id}
                    product={p}
                    showDiscount={true}
                    maxTags={2}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
