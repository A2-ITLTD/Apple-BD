"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ProductCard from "@/components/product/ProductCard";
import ProductFilters from "@/components/product/ProductFilters";
import SortDropdown from "@/components/product/SortDropdown";
import Link from "next/link";
import { useUser } from "@/components/context/UserContext";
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

export default function CategoryPageClient({ slug, parentSlug = null }) {
  const router = useRouter();
  const {
    getCategoryBySlug,
    getCategoryBySlugAndParentSlug,
    categoriesMap,
    getSubcategories,
  } = useCategories();
  const [category, setCategory] = useState(null);
  const [parentCategory, setParentCategory] = useState(null);
  const [subcategories, setSubcategories] = useState([]);
  const [descendantMap, setDescendantMap] = useState(new Map());
  const [isSubcategoryPage, setIsSubcategoryPage] = useState(false);
  const [products, setProducts] = useState([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [categoryIdsParam, setCategoryIdsParam] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState("");
  const [requestVersion, setRequestVersion] = useState(0);
  const [productsLoadedOnce, setProductsLoadedOnce] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  // Desktop filter sidebar — collapsed by default; grid gains an extra column
  const [showDesktopFilters, setShowDesktopFilters] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  // In-page subcategory chip filter — null means "All" (whole category scope)
  const [activeSubId, setActiveSubId] = useState(null);
  const [sortOption, setSortOption] = useState("position");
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

  // fetch products using category from context
  useEffect(() => {
    if (!slug) return;
    // when navigating to a new category reset sorting and filters/shows
    setSortOption("position");
    setCurrentPage(1);
    setTotalProducts(0);
    setProducts([]);
    setCategoryIdsParam("");
    setActiveSubId(null);
    setShowMobileFilters(false);
    setActiveFilters({
      priceRange: [0, 0],
      expandedSubIds: new Set(),
      brands: new Set(),
      minRating: null,
    });
    setLoadingProducts(true);
    setProductsLoadedOnce(false);
    (async () => {
      let shouldLoadProducts = false;
      try {
        // Get category from context instead of fetching
        let match = parentSlug
          ? getCategoryBySlugAndParentSlug(slug, parentSlug)
          : getCategoryBySlug(slug);

        if (!match) {
          setCategory({ name: slug, description: "" });
          setSubcategories([]);
          setDescendantMap(new Map());
          setProducts([]);
          setCategoryIdsParam("");
          setIsSubcategoryPage(false);
          setLoadingProducts(false);
          return;
        }

        setCategory(match);

        // Root all chip/filter logic at the top-level category so the
        // subcategory chips (and the filter sidebar) work identically whether
        // the user is on the main category page or landed directly on a
        // subcategory URL. On a subcategory URL we preselect that chip.
        const filterRootId = match.parent || match._id;

        // Build flat descendant list with depth for filter sidebar
        const collectAllDescendants = (catId, depth = 0) => {
          const results = [];
          const children = getSubcategories(catId);
          children.forEach((child) => {
            results.push({ _id: child._id, name: child.name, depth });
            results.push(...collectAllDescendants(child._id, depth + 1));
          });
          return results;
        };
        setSubcategories(collectAllDescendants(filterRootId));

        // Build descendant map: id → Set<all descendant ids + self>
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
        setDescendantMap(buildDescendantMap(filterRootId));

        // determine if this category has a parent
        setIsSubcategoryPage(Boolean(match.parent));
        if (match.parent && categoriesMap[match.parent]) {
          setParentCategory(categoriesMap[match.parent]);
        } else {
          setParentCategory(null);
        }

        // Preselect the current subcategory chip when landing on a sub URL
        setActiveSubId(match.parent ? String(match._id) : null);

        // gather all descendant category ids (include self) for the full scope
        const collectIds = (catId) => {
          let ids = [String(catId)];
          const children = getSubcategories(catId);
          children.forEach((c) => (ids = ids.concat(collectIds(c._id))));
          return ids;
        };
        const ids = collectIds(filterRootId);
        const param = ids.join(",");
        setCategoryIdsParam(param);
        shouldLoadProducts = true;
      } catch (err) {
        console.error(err);
        setProducts([]);
        setLoadingProducts(false);
      } finally {
        if (!shouldLoadProducts) {
          setLoadingProducts(false);
        }
      }
    })();
  }, [
    slug,
    parentSlug,
    getCategoryBySlug,
    getCategoryBySlugAndParentSlug,
    categoriesMap,
    getSubcategories,
  ]);

  // Update document title, meta description, canonical link, and inject
  // BreadcrumbList JSON-LD client-side — the static export ships a generic
  // placeholder shell, so we patch in the real category values once loaded.
  useEffect(() => {
    if (!category?.name) return;
    const prevTitle = document.title;
    document.title = `${category.name} | AppleBD`;

    const descContent =
      category.description ||
      `Browse ${category.name} at AppleBD — gadgets and electronics with best prices and fast delivery across Bangladesh.`;
    let metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute("content");
    if (!metaDesc) {
      metaDesc = document.createElement("meta");
      metaDesc.setAttribute("name", "description");
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute("content", descContent);

    const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://applebd.com";
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    const categoryPath = parentSlug ? `${parentSlug}/${slug}` : slug;
    canonical.setAttribute("href", `${SITE_URL}/category/${categoryPath}`);

    const breadcrumbSchema = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        ...(parentCategory
          ? [
              {
                "@type": "ListItem",
                position: 2,
                name: parentCategory.name,
                item: `${SITE_URL}/category/${parentCategory.slug || (parentCategory.name || "").toLowerCase().replace(/\s+/g, "-")}`,
              },
            ]
          : []),
        {
          "@type": "ListItem",
          position: parentCategory ? 3 : 2,
          name: category.name,
          item: `${SITE_URL}/category/${parentSlug ? `${parentSlug}/${slug}` : slug}`,
        },
      ],
    };
    const existing = document.getElementById("category-jsonld");
    if (existing) existing.remove();
    const script = document.createElement("script");
    script.id = "category-jsonld";
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(breadcrumbSchema);
    document.head.appendChild(script);

    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc !== undefined)
        metaDesc.setAttribute("content", prevDesc || "");
      script.remove();
    };
  }, [category, parentCategory, slug]);

  useEffect(() => {
    if (!categoryIdsParam) return;
    const controller = new AbortController();
    let current = true;

    const loadProducts = async () => {
      setLoadingProducts(true);
      setProductsError("");
      try {
        const params = new URLSearchParams();
        params.set("page", String(currentPage));
        params.set("limit", String(PRODUCTS_PER_PAGE));
        params.set("sort", sortOption);

        let selectedCategoryIds;
        if (
          activeFilters.expandedSubIds &&
          activeFilters.expandedSubIds.size > 0
        ) {
          // Filter sidebar selection takes precedence
          selectedCategoryIds = Array.from(activeFilters.expandedSubIds).join(
            ",",
          );
        } else if (activeSubId) {
          // Subcategory chip selection (self + all descendants)
          const subIds = descendantMap.get(String(activeSubId));
          selectedCategoryIds = subIds
            ? Array.from(subIds).join(",")
            : String(activeSubId);
        } else {
          // "All" — whole category scope
          selectedCategoryIds = categoryIdsParam;
        }
        params.set("categoryId", selectedCategoryIds);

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

    loadProducts();
    return () => {
      current = false;
      controller.abort();
    };
  }, [
    categoryIdsParam,
    currentPage,
    sortOption,
    activeFilters,
    activeSubId,
    descendantMap,
    requestVersion,
  ]);

  const { user } = useUser();
  const totalPages = Math.max(1, Math.ceil(totalProducts / PRODUCTS_PER_PAGE));

  // Subcategory chips filter the listing in-page (like the All Products page):
  // the row stays visible with the active chip highlighted and clicking never
  // navigates. Chips are the children of the top-level category, so sibling
  // chips are shown even when the user landed directly on a subcategory URL.
  const filterRootId = category?.parent || category?._id;
  const chipCategories = filterRootId ? getSubcategories(filterRootId) : [];

  // Rendered below the grid
  const paginationControls =
    !loadingProducts && totalPages > 1 ? (
      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          disabled={currentPage === 1}
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          className="h-9 px-3 bg-white border border-gray-200 rounded-full text-sm text-[#1F2937] hover:border-[#1D1D1F] hover:text-[#1D1D1F] transition-colors disabled:opacity-40 disabled:hover:border-gray-200 disabled:hover:text-[#1F2937]"
          aria-label="Previous page"
        >
          ‹
        </button>

        {Array.from({ length: totalPages }, (_, index) => index + 1)
          .filter(
            (page) =>
              page === 1 ||
              page === totalPages ||
              Math.abs(page - currentPage) <= 1,
          )
          .map((page, index, arr) => (
            <React.Fragment key={page}>
              {index > 0 && arr[index - 1] !== page - 1 ? (
                <span className="px-1 text-gray-400">…</span>
              ) : null}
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
      {/* ── Hero header ── */}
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
            {category && category.name ? (
              <>
                <span className="text-gray-300">/</span>
                {parentCategory ? (
                  <>
                    <Link
                      href={`/category/${parentCategory.slug || (parentCategory.name || "").toLowerCase().replace(/\s+/g, "-")}/`}
                      className="hover:text-[#1D1D1F] transition-colors"
                    >
                      {parentCategory.name}
                    </Link>
                    <span className="text-gray-300">/</span>
                    <span className="text-[#1D1D1F] font-medium">
                      {category.name}
                    </span>
                  </>
                ) : (
                  <span className="text-[#1D1D1F] font-medium">
                    {category.name}
                  </span>
                )}
              </>
            ) : null}
          </nav>

          <PageBanner placement="all-products" />

          {/* Title */}
          <div className="relative mx-auto mt-4 max-w-3xl text-center">
            <h1 className="text-3xl md:text-5xl text-[#1F2937] tracking-tight work-sans">
              {category?.name ? (
                category.name
              ) : (
                <span className="inline-block h-8 md:h-11 w-56 md:w-72 rounded-xl bg-gray-200 animate-pulse align-middle" />
              )}
            </h1>
            <p className="text-[#6B7280] mt-3 text-sm md:text-base leading-relaxed">
              {category?.description ||
                category?.name ? (
                  `Products for ${category.name}.`
                ) : (
                  <span className="inline-block h-4 w-44 md:w-64 rounded-lg bg-gray-100 animate-pulse align-middle" />
                )}
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-3 py-2">
        <AdSlot page="categoryPage" className="w-full" />
      </div>

      {/* ── Listing area ── */}
      <div className="bg-[#F0F9FF] w-full">
        <div className="max-w-7xl mx-auto px-1.5 sm:px-4 lg:px-8 py-3 sm:py-8 mb-3">
          {/* Subcategories row — in-page filter chips; the row stays visible
              with the active chip highlighted (clicking never navigates). */}
          {chipCategories.length > 0 && (
            <div className="glass-chip-bar mb-3 sm:mb-6 flex gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none">
              <button
                type="button"
                onClick={() => {
                  setActiveSubId(null);
                  setActiveFilters(emptyFilters());
                  setProducts([]);
                  setTotalProducts(0);
                  setLoadingProducts(true);
                  setShowMobileFilters(false);
                  setCurrentPage(1);
                }}
                className={`shrink-0 h-9 px-4 inline-flex items-center rounded-full text-sm font-medium ${
                  !activeSubId ? "glass-chip-active" : "glass-chip"
                }`}
              >
                All
              </button>
              {chipCategories.map((sub) => {
                const isActive = String(sub._id) === String(activeSubId);
                return (
                  <button
                    key={sub._id}
                    type="button"
                    onClick={() => {
                      setActiveSubId(sub._id);
                      setActiveFilters(emptyFilters());
                      setProducts([]);
                      setTotalProducts(0);
                      setLoadingProducts(true);
                      setShowMobileFilters(false);
                      setCurrentPage(1);
                    }}
                    className={`shrink-0 h-7 sm:h-9 px-2.5 sm:px-4 inline-flex items-center rounded-full text-xs sm:text-sm font-medium ${
                      isActive ? "glass-chip-active" : "glass-chip"
                    }`}
                  >
                    {sub.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Mobile sticky filter/sort bar */}
          <div className="lg:hidden relative z-10 -mx-1.5 px-1.5 py-1.5 mb-2 sm:mb-4 bg-[#EDF2F7] border-b border-gray-100">
            <div className="grid grid-cols-[auto_1fr] gap-2 items-center">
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
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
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
            </div>
          </div>

          {/* Mobile filter drawer */}
          {showMobileFilters && (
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
                    key={`mobile-${parentSlug || ""}/${slug}/${activeSubId || "all"}`}
                    products={products}
                    subcategories={subcategories}
                    descendantMap={descendantMap}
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
                key={`desktop-${parentSlug || ""}/${slug}/${activeSubId || "all"}`}
                products={products}
                subcategories={subcategories}
                descendantMap={descendantMap}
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
              <div className="hidden lg:flex items-center justify-between gap-4 bg-white border border-gray-100 rounded-2xl shadow-sm px-5 py-3 mb-5">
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
              </div>

              {!productsLoadedOnce && loadingProducts ? (
                <div
                  className={`grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 ${showDesktopFilters ? "lg:grid-cols-4" : "lg:grid-cols-5"} gap-2 md:gap-4`}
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
                    className={`grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 ${showDesktopFilters ? "lg:grid-cols-4" : "lg:grid-cols-5"} gap-2 md:gap-4`}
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
