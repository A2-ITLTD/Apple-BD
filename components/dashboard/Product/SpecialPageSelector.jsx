"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

export default function SpecialPageSelector({ product, setProduct }) {
  const [pages, setPages] = useState([]);

  useEffect(() => {
    fetch(`${API}/api/admin/special-pages`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data) => setPages(data.items || []))
      .catch(() => setPages([]));
  }, []);

  // Pre-populate existing offer prices from loaded special pages when editing a product
  useEffect(() => {
    if (!product?._id || pages.length === 0) return;
    const pid = String(product._id);
    const existingPrices = {};
    for (const page of pages) {
      if (!page.hasTimer || !Array.isArray(page.offerItems)) continue;
      const match = page.offerItems.find((item) => {
        const itemPid =
          typeof item?.productId === "object"
            ? String(item.productId?._id || "")
            : String(item?.productId || "");
        return itemPid === pid;
      });
      if (match && match.offerPrice !== undefined && match.offerPrice !== null) {
        existingPrices[String(page._id)] = String(match.offerPrice);
      }
    }
    if (Object.keys(existingPrices).length > 0) {
      setProduct((current) => {
        const prev = current.specialPageOfferPrices || {};
        // Don't overwrite values the user has already started editing
        const merged = { ...existingPrices, ...prev };
        return { ...current, specialPageOfferPrices: merged };
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?._id, pages]);

  const selected = (product.specialPageIds || []).map((id) =>
    String(id?._id || id),
  );
  const offerPrices = product.specialPageOfferPrices || {};

  return (
    <div className="mt-5 border-t border-gray-200 pt-4">
      <label className="block text-sm font-medium text-gray-700 mb-1">
        Special Pages
      </label>
      <p className="text-xs text-gray-500 mb-2">
        Show this product on selected landing pages. Category assignment stays
        separate. For timed offer pages, set an optional limited-time offer
        price below — the real price is never overwritten.
      </p>
      {pages.length ? (
        <div className="space-y-2">
          {pages.map((page) => {
            const pageId = String(page._id);
            const isChecked = selected.includes(pageId);
            return (
              <div
                key={pageId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2"
              >
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={(event) =>
                      setProduct((current) => {
                        const ids = new Set(
                          (current.specialPageIds || []).map((id) =>
                            String(id?._id || id),
                          ),
                        );
                        const nextPrices = {
                          ...(current.specialPageOfferPrices || {}),
                        };
                        if (event.target.checked) {
                          ids.add(pageId);
                        } else {
                          ids.delete(pageId);
                          delete nextPrices[pageId];
                        }
                        return {
                          ...current,
                          specialPageIds: [...ids],
                          specialPageOfferPrices: nextPrices,
                        };
                      })
                    }
                    className="h-4 w-4 rounded border-gray-300"
                  />
                  <span>{page.name}</span>
                  {page.hasTimer && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                      Timed Offer
                    </span>
                  )}
                </label>

                {isChecked && page.hasTimer && (
                  <label className="flex items-center gap-1.5 text-xs font-medium text-gray-700">
                    <span>Offer ৳</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder={
                        product.price ? String(product.price) : "Optional"
                      }
                      value={offerPrices[pageId] ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProduct((current) => ({
                          ...current,
                          specialPageOfferPrices: {
                            ...(current.specialPageOfferPrices || {}),
                            [pageId]: val,
                          },
                        }));
                      }}
                      className="w-28 rounded border border-gray-300 bg-white px-2 py-1 text-sm"
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-gray-500">
          No special pages yet. Create one in Dashboard → Special Pages.
        </p>
      )}
    </div>
  );
}
