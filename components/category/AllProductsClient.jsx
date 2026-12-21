"use client";

import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useRouter, usePathname } from "next/navigation";
import ProductCard from "@/components/product/ProductCard";
import ProductFilters from "@/components/product/ProductFilters";
import SortDropdown from "@/components/product/SortDropdown";
import Link from "next/link";
import { useCategories } from "@/components/context/CategoryContext";
import { getDisplayPrice } from "@/lib/pricing";
import AdSlot from "@/components/ui/AdSlot";
import NoProductsFound from "@/components/ui/NoProductsFound";
import PageBanner from "@/components/ui/PageBanner";
import { fetchJsonWithRetry } from "@/lib/fetchJsonWithRetry";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";
const PRODUCTS_PER_PAGE = 20;
const emptyFilters = () => ({
  priceRange: [0, 0], expandedSubIds: new Set(), brands: new Set(), minRating: null,
});

export default function AllProductsClient({ fixedProductIds, specialCategoryIds, pageTitle = "All Products", pageDescription = "Browse our complete variety of collections", pageBanner = "", afterBanner = null }) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const {
    getMainCategories,
    getSubcategories,
    getCategoryBySlug,
    categoriesMap,
  } = useCategories();
  const [categoryTree, setCategoryTree] = useState([]);
  const [descendantMap, setDescendantMap] = useState(new Map());
  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);
  const [productsLoadedOnce, setProductsLoadedOnce] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  // Desktop filter sidebar — collapsed by default; grid gains an extra column
  const [showDesktopFilters, setShowDesktopFilters] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  // In-page category chip filter — null means "All"
  const [activeCategoryId, setActiveCategoryId] = useState(null);
  const [activeCategoryIds, setActiveCategoryIds] = useState(null);
  // Horizontal category-chip scroller — track whether more chips are hidden on
  // either side so we can show/hide the scroll arrows accordingly.
  const chipBarRef = useRef(null);
  const [chipScroll, setChipScroll] = useState({ left: false, right: false });
  const [sortOption, setSortOption] = useState("position");
  const [searchText, setSearchText] = useState("");
  const hasFixedProductIds = Array.isArray(fixedProductIds);
  const fixedProductCount = hasFixedProductIds ? fixedProductIds.length : -1;
  const fixedIdsKey = hasFixedProductIds ? fixedProductIds.join(",") : "";
  const [activeFilters, setActiveFilters] = useState({
    priceRange: [0, 0],
    expandedSubIds: new Set(),
    brands: new Set(),
    minRating: null,
  });

  useEffect(() => {
    const updateResponsiveState = () => {
      const width = window.innerWidth;
      setIsMobileView(width < 640);
    };

    updateResponsiveState();
    window.addEventListener("resize", updateResponsiveState);
    return () => window.removeEventListener("resize", updateResponsiveState);
  }, []);

  // Recompute whether the category-chip row can scroll further left/right so the
  // arrows only appear when there are hidden chips in that direction.
  const updateChipScroll = useCallback(() => {
    const el = chipBarRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setChipScroll({
      left: scrollLeft > 1,
      right: scrollLeft + clientWidth < scrollWidth - 1,
    });
  }, []);

  const scrollChips = (dir) => {
    const el = chipBarRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: "smooth" });
  };

  // Build a flat top-level-category list (with depth) and an id -> descendant-ids
  // map for the filter sidebar, mirroring CategoryPageClient's logic but rooted
  // at every main category instead of a single one.
  useEffect(() => {
    const mainCats = getMainCategories();
    if (!mainCats.length) return;

    const collectDescendants = (catId, depth) => {
      const results = [];
      const children = getSubcategories(catId);
      children.forEach((child) => {
        results.push({ _id: child._id, name: child.name, depth });
        results.push(...collectDescendants(child._id, depth + 1));
      });
      return results;
    };

    const flat = [];
    mainCats.forEach((cat) => {
      flat.push({ _id: cat._id, name: cat.name, depth: 0 });
      flat.push(...collectDescendants(cat._id, 1));
    });
    setCategoryTree(flat);

    const buildDescendantMap = (rootId) => {
      const map = new Map();
      const processNode = (nodeId) => {
        const children = getSubcategories(nodeId);
        const nodeSet = new Set([String(nodeId)]);
        children.forEach((child) => {
          processNode(child._id);
          (
            map.get(String(child._id)) || new Set([String(child._id)])
          ).forEach((id) => nodeSet.add(id));
        });
        map.set(String(nodeId), nodeSet);
      };
      processNode(rootId);
      return map;
    };

    const fullMap = new Map();
    mainCats.forEach((cat) => {
      buildDescendantMap(cat._id).forEach((set, id) => fullMap.set(id, set));
    });
    setDescendantMap(fullMap);
  }, [getMainCategories, getSubcategories, categoriesMap]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    const load = async () => {
      setLoadingProducts(true);
      setProductsError("");
      try {
        const params = new URLSearchParams();
        params.set("page", String(currentPage));
        params.set("limit", String(PRODUCTS_PER_PAGE));
        params.set("sort", sortOption);
        if (hasFixedProductIds) {
          if (fixedProductCount === 0) {
            if (current) { setProducts([]); setTotalProducts(0); setProductsLoadedOnce(true); }
            return;
          }
          params.set("ids", fixedIdsKey);
        }
        if (searchText.trim()) params.set("q", searchText.trim());

        if (
          activeFilters.expandedSubIds &&
          activeFilters.expandedSubIds.size > 0
        ) {
          params.set(
            "categoryId",
            Array.from(activeFilters.expandedSubIds).join(","),
          );
        } else if (activeCategoryId) {
          // Filter by the chip-selected main category (self + all descendants)
          params.set(
            "categoryId",
            activeCategoryIds?.join(",") || String(activeCategoryId),
          );
        }

        if (Array.isArray(activeFilters.priceRange)) {
          const [minPrice, maxPrice] = activeFilters.priceRange;
          if (minPrice || maxPrice) {
            params.set("minPrice", String(minPrice));
            params.set("maxPrice", String(maxPrice));
          }
        }

        if (activeFilters.brands && activeFilters.brands.size > 0) {
          params.set("brand", Array.from(activeFilters.brands).join(","));
        }

        if (
          activeFilters.minRating !== null &&
          activeFilters.minRating !== undefined
        ) {
          params.set("minRating", String(activeFilters.minRating));
        }

        const json = await fetchJsonWithRetry(
          `${API}/api/products?${params.toString()}`,
          { signal: controller.signal },
        );

        const items = (json.items || []).map((p) => ({
          ...p,
          price: getDisplayPrice(p).price,
        }));

        if (current) {
          setProducts(items);
          setTotalProducts(Number(json.total || 0));
          setProductsLoadedOnce(true);
        }
      } catch (err) {
        if (err.name === "AbortError" || !current) return;
        console.error(err);
        setProducts([]);
        setTotalProducts(0);
        setProductsLoadedOnce(true);
        setProductsError(err.message || "Could not load products. Please try again.");
      } finally {
        if (current) setLoadingProducts(false);
      }
    };

    load();
    return () => {
      current = false;
      controller.abort();
    };
  }, [currentPage, sortOption, activeFilters, activeCategoryId, activeCategoryIds, descendantMap, requestVersion, fixedIdsKey, hasFixedProductIds, fixedProductCount, searchText]);

  const collectCategoryIds = (id) => {
    const ids = [String(id)];
    const walk = (nodeId) => {
      (getSubcategories(nodeId) || []).forEach((child) => {
        ids.push(String(child._id));
        walk(child._id);
      });
    };
    walk(id);
    return ids;
  };

  // Category chips navigate to /products/<category-slug>/ so every filtered
  // view has its own shareable URL. The URL stays the source of truth, which
  // also makes browser Back/Forward work. Static exports serve new categories
  // through the __placeholder__ shell — usePathname still reports the real slug.
  const urlSlug = pathname.startsWith("/products/")
    ? pathname.slice("/products/".length).split("/")[0]
    : "";

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (Object.keys(categoriesMap).length === 0) return;
    const category = urlSlug ? getCategoryBySlug(urlSlug) : null;
    if (urlSlug && !category) {
      router.replace("/products/");
      return;
    }
    setActiveCategoryId(category?._id || null);
    setActiveCategoryIds(category ? collectCategoryIds(category._id) : null);
    setActiveFilters(emptyFilters());
    setShowMobileFilters(false);
    setCurrentPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSlug, categoriesMap]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const selectCategory = (category) => {
    router.push(category?.slug ? `/products/${category.slug}/` : "/products/");
    setShowMobileFilters(false);
  };

  const totalPages = Math.max(1, Math.ceil(totalProducts / PRODUCTS_PER_PAGE));

  const mainCategories = getMainCategories();
  const scopedCategoryIds = useMemo(() => {
    if (!hasFixedProductIds || !Array.isArray(specialCategoryIds)) return null;
    const ids = new Set(specialCategoryIds.map((id) => String(id?._id || id)));
    for (const categoryId of [...ids]) {
      let category = categoriesMap[categoryId];
      while (category) {
        const parent = category.parent;
        const parentId = parent && typeof parent === "object" ? parent._id : parent;
        if (!parentId) break;
        ids.add(String(parentId));
        category = categoriesMap[String(parentId)];
      }
    }
    return ids;
  }, [hasFixedProductIds, specialCategoryIds, categoriesMap]);
  const visibleMainCategories = scopedCategoryIds
    ? mainCategories.filter((category) => scopedCategoryIds.has(String(category._id)))
    : mainCategories;
  const visibleCategoryTree = scopedCategoryIds
    ? categoryTree.filter((category) => scopedCategoryIds.has(String(category._id)))
    : categoryTree;
  const hasPageProducts = !hasFixedProductIds || fixedProductCount > 0;

  // Re-evaluate the chip-scroll arrows whenever the category list changes or the
  // window resizes (chip row width shifts between breakpoints).
  useEffect(() => {
    updateChipScroll();
    window.addEventListener("resize", updateChipScroll);
    return () => window.removeEventListener("resize", updateChipScroll);
  }, [mainCategories.length, updateChipScroll]);

  const paginationControls =
    !loadingProducts && totalPages > 1 ? (
      <div className="flex items-center gap-1.5 flex-wrap justify-center">
        <button
          type="button"
          disabled={currentPage === 1}
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          className="h-9 px-3 bg-white border border-gray-200 rounded-full text-sm text-[#1F2937] hover:border-[#1D1D1F] hover:text-[#1D1D1F] transition-colors disabled:opacity-40 disabled:hover:border-gray-200 disabled:hover:text-[#1F2937]"
          aria-label="Previous page"
        >
          ‹
        </button>

        {Array.from({ length: totalPages }, (_, i) => i + 1)
          .filter(
            (page) =>
              page === 1 ||
              page === totalPages ||
              Math.abs(page - currentPage) <= 1,
          )
          .map((page, index, arr) => (
            <React.Fragment key={page}>
              {index > 0 && arr[index - 1] !== page - 1 && (
                <span className="px-1 text-gray-400">…</span>
              )}
              <button
                type="button"
                onClick={() => setCurrentPage(page)}
                className={`h-9 min-w-9 px-3 rounded-full text-sm font-medium transition-colors ${
                  page === currentPage
                    ? "bg-[#1D1D1F] text-white shadow-sm"
                    : "bg-white border border-gray-200 text-[#1F2937] hover:border-[#1D1D1F] hover:text-[#1D1D1F]"
                }`}
              >
                {page}
              </button>
            </React.Fragment>
          ))}

        <button
          type="button"
          disabled={currentPage === totalPages}
          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          className="h-9 px-3 bg-white border border-gray-200 rounded-full text-sm text-[#1F2937] hover:border-[#1D1D1F] hover:text-[#1D1D1F] transition-colors disabled:opacity-40 disabled:hover:border-gray-200 disabled:hover:text-[#1F2937]"
          aria-label="Next page"
        >
          ›
        </button>
      </div>
    ) : null;

  return (
    <>
      <div className="bg-gradient-to-b from-gray-50 to-white border-b border-gray-200/60">
      

        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-8 pt-6 pb-8 relative overflow-hidden">
          {/* decorative blobs */}
          <div className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-gray-200/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-1/4 w-64 h-64 rounded-full bg-gray-100/40 blur-3xl" />

          {/* Breadcrumb row */}
          <nav className="relative flex items-center flex-wrap gap-1.5 text-sm text-[#6B7280] mb-6">
            <button
              onClick={() => router.back()}
              className="inline-flex items-center gap-1 bg-white border border-gray-200 rounded-full px-3 py-1 text-xs font-medium text-[#6B7280] hover:text-[#1D1D1F] hover:border-[#1D1D1F] shadow-sm transition-colors mr-2"
            >
              <span className="text-[10px]">‹</span> Back
            </button>
            <Link href="/" className="hover:text-[#1D1D1F] transition-colors">
              Home
            </Link>
            <span className="text-gray-300">/</span>
            <span className="text-[#1D1D1F] font-medium">{hasFixedProductIds ? pageTitle : "All Products"}</span>
          </nav>


          {pageBanner ? <img src={pageBanner} alt={pageTitle} className="relative mx-auto mb-5 max-h-80 w-full rounded-2xl object-cover" /> : <PageBanner placement="all-products" />}
          {afterBanner && (
            <div className="relative z-10 mx-auto -mt-12 mb-6 flex justify-center px-3">
              {afterBanner}
            </div>
          )}
          <div className="relative mx-auto mt-4 max-w-7xl text-center sm:mt-5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1F2937] sm:text-3xl md:text-4xl">
              {pageTitle}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#6B7280] sm:text-base">
              {pageDescription}
            </p>
            <input type="search" value={searchText} onChange={(e) => { setSearchText(e.target.value); setCurrentPage(1); }} placeholder={`Search ${hasFixedProductIds ? pageTitle.toLowerCase() : "all"} products...`} aria-label="Search products" className="mx-auto mt-4 w-full max-w-xl rounded-full border border-gray-300 bg-white px-5 py-3 text-sm shadow-sm outline-none focus:border-gray-600" />
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-3 py-2">
        {!hasFixedProductIds && <AdSlot page="allProductsPage" className="w-full" />}
      </div>

      {/* ── Listing area ── */}
      <div className="bg-[#F0F9FF] w-full">
        <div className="max-w-7xl mx-auto px-1.5 sm:px-4 lg:px-8 py-3 sm:py-8 mb-3">
          {/* Main categories row — chips filter the listing in-place so the
              full row stays visible with the selected category highlighted. */}
          {visibleMainCategories.length > 0 && (
            <div className="relative mb-3 sm:mb-6">
              {/* Left arrow — only when there are chips hidden to the left */}
              {chipScroll.left && (
                <button
                  type="button"
                  onClick={() => scrollChips(-1)}
                  aria-label="Scroll categories left"
                  className="absolute left-0 top-1/2 -translate-y-1/2 z-10 h-7 w-7 sm:h-9 sm:w-9 flex items-center justify-center rounded-full bg-white shadow-md border border-gray-200 text-[#1D1D1F] hover:bg-gray-50"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                </button>
              )}
              <div
                ref={chipBarRef}
                onScroll={updateChipScroll}
                className="glass-chip-bar flex gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (hasFixedProductIds) {
                      setActiveCategoryId(null);
                      setActiveCategoryIds(null);
                      setCurrentPage(1);
                    } else {
                      selectCategory(null);
                    }
                  }}
                  className={`shrink-0 h-7 sm:h-9 px-2.5 sm:px-4 inline-flex items-center rounded-full text-xs sm:text-sm font-medium ${
                    !activeCategoryId ? "glass-chip-active" : "glass-chip"
                  }`}
                >
                  All
                </button>
                {visibleMainCategories.map((cat) => {
                  const isActive =
                    String(cat._id) === String(activeCategoryId);
                  return (
                    <button
                      key={cat._id}
                      type="button"
                      onClick={() => {
                        if (hasFixedProductIds) {
                          setActiveCategoryId(cat._id);
                          setActiveCategoryIds(collectCategoryIds(cat._id));
                          setCurrentPage(1);
                        } else {
                          selectCategory(cat);
                        }
                      }}
                      className={`shrink-0 h-7 sm:h-9 px-2.5 sm:px-4 inline-flex items-center rounded-full text-xs sm:text-sm font-medium ${
                        isActive ? "glass-chip-active" : "glass-chip"
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
              {/* Right arrow — only when there are chips hidden to the right */}
              {chipScroll.right && (
                <button
                  type="button"
                  onClick={() => scrollChips(1)}
                  aria-label="Scroll categories right"
                  className="absolute right-0 top-1/2 -translate-y-1/2 z-10 h-7 w-7 sm:h-9 sm:w-9 flex items-center justify-center rounded-full bg-white shadow-md border border-gray-200 text-[#1D1D1F] hover:bg-gray-50"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              )}
            </div>
          )}

          {/* Mobile sticky filter/sort bar */}
          {hasPageProducts && <div className="lg:hidden sticky top-16 z-30 -mx-1.5 px-1.5 py-1.5 mb-2 sm:mb-4 bg-[#EDF2F7]/95 backdrop-blur border-b border-gray-100">
            <div className="grid grid-cols-[auto_1fr_auto] gap-2 items-center">
              <button
                type="button"
                onClick={() => setShowMobileFilters(true)}
                className="h-9 px-3 rounded-full border border-gray-200 bg-white shadow-sm flex items-center justify-center gap-1.5 text-xs font-medium text-[#1F2937]"
                aria-label="Open filters"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#1D1D1F"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
                Filter
              </button>
              <SortDropdown
                value={sortOption}
                onChange={(value) => {
                  setSortOption(value);
                  setCurrentPage(1);
                }}
                className="w-full"
              />
              <div className="h-9 px-3 rounded-full border border-gray-200 bg-white shadow-sm flex items-center justify-center text-xs font-semibold text-[#1D1D1F]">
                {totalProducts > 0 ? totalProducts : "—"}
              </div>
            </div>
          </div>}

          {/* Mobile filter drawer */}
          {showMobileFilters && hasPageProducts && (
            <div className="fixed inset-0 z-50 lg:hidden">
              <button
                type="button"
                className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
                onClick={() => setShowMobileFilters(false)}
                aria-label="Close filters"
              />
              <div className="absolute left-0 top-0 h-full w-[85%] max-w-[340px] bg-white shadow-2xl overflow-y-auto p-4 rounded-r-2xl">
                <button
                  type="button"
                  onClick={() => setShowMobileFilters(false)}
                  className="absolute top-3 right-3 h-8 w-8 bg-[#1D1D1F] text-white rounded-full flex items-center justify-center shadow-sm hover:bg-black transition-colors"
                  aria-label="Close filters panel"
                >
                  ✕
                </button>
                <div className="pt-2">
                  <ProductFilters
                    key={`mobile-${activeCategoryId || "all"}`}
                    products={products}
                    subcategories={visibleCategoryTree}
                    descendantMap={descendantMap}
                    categoryLabel="Categories"
                    onChange={(f) => {
                      setActiveFilters(f);
                      setCurrentPage(1);
                    }}
                    sticky={false}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Filters + products grid */}
          <div className="grid grid-cols-12 gap-5">
            {/* Filter sidebar — kept mounted (CSS-hidden) so filter state survives collapse */}
            <div
              className={`hidden ${showDesktopFilters ? "lg:block" : ""} col-span-12 lg:col-span-3`}
            >
              <ProductFilters
                key={`desktop-${activeCategoryId || "all"}`}
                products={products}
                subcategories={visibleCategoryTree}
                descendantMap={descendantMap}
                categoryLabel="Categories"
                onChange={(f) => {
                  setActiveFilters(f);
                  setCurrentPage(1);
                }}
              />
            </div>

            {/* Products */}
            <div
              className={`col-span-12 ${showDesktopFilters ? "lg:col-span-9" : "lg:col-span-12"}`}
            >
              {/* Desktop toolbar */}
              {hasPageProducts && <div className="hidden lg:flex items-center justify-between gap-4 bg-white border border-gray-100 rounded-2xl shadow-sm px-5 py-3 mb-5">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setShowDesktopFilters((v) => !v)}
                    aria-expanded={showDesktopFilters}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium border shadow-sm transition-colors ${
                      showDesktopFilters
                        ? "bg-[#1D1D1F] text-white border-[#1D1D1F]"
                        : "bg-white text-[#1F2937] border-gray-200 hover:border-[#1D1D1F] hover:text-[#1D1D1F]"
                    }`}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                    </svg>
                    Filters
                    <span className="text-[10px]">
                      {showDesktopFilters ? "▲" : "▼"}
                    </span>
                  </button>
                </div>
                <SortDropdown
                  value={sortOption}
                  onChange={(value) => {
                    setSortOption(value);
                    setCurrentPage(1);
                  }}
                />
              </div>}

              {loadingProducts && products.length === 0 ? (
                <div
                  className={`grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 ${showDesktopFilters ? "" : "xl:grid-cols-5"} gap-2 md:gap-4`}
                >
                  {Array(10)
                    .fill(0)
                    .map((_, i) => (
                      <ProductCard key={i} loading={true} />
                    ))}
                </div>
              ) : products.length > 0 ? (
                <>
                  <div
                    className={`grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 ${showDesktopFilters ? "" : "xl:grid-cols-5"} gap-2 md:gap-4`}
                  >
                    {products.map((p) => (
                      <ProductCard
                        key={p._id}
                        product={p}
                        showDiscount={true}
                        maxTags={2}
                        imageWidth={400}
                        imageHeight={isMobileView ? 150 : 220}
                        imageFit="cover-mobile-tablet"
                      />
                    ))}
                  </div>

                  {loadingProducts && (
                    <div className="mt-4 text-center text-sm text-[#6B7280]">
                      Updating products...
                    </div>
                  )}
                </>
              ) : productsError ? (
                <div className="rounded-xl bg-white p-8 text-center text-sm text-red-700">
                  <p>{productsError}</p>
                  <button type="button" onClick={() => setRequestVersion((v) => v + 1)} className="mt-3 rounded-full bg-[#1D1D1F] px-4 py-2 text-white">Retry</button>
                </div>
              ) : (
                <NoProductsFound />
              )}

              {!loadingProducts && !productsError && products.length > 0 && (
                <p className="mt-5 text-center text-sm text-[#6B7280]">
                  Showing {(currentPage - 1) * PRODUCTS_PER_PAGE + 1}–{Math.min(currentPage * PRODUCTS_PER_PAGE, totalProducts)} of {totalProducts} products
                </p>
              )}

              {paginationControls && (
                <div className="mt-10 flex justify-center">
                  {paginationControls}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

    
    </>
  );
}
