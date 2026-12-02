"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

export default function SpecialPageSelector({ product, setProduct }) {
  const [pages, setPages] = useState([]);
  useEffect(() => {
    fetch(`${API}/api/admin/special-pages`, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data) => setPages(data.items || []))
      .catch(() => setPages([]));
  }, []);

  const selected = (product.specialPageIds || []).map((id) => String(id?._id || id));
  return (
    <div className="mt-5 border-t border-gray-200 pt-4">
      <label className="block text-sm font-medium text-gray-700 mb-1">Special Pages</label>
      <p className="text-xs text-gray-500 mb-2">Show this product on selected landing pages. Category assignment stays separate.</p>
      {pages.length ? (
        <div className="space-y-2">
          {pages.map((page) => (
            <label key={page._id} className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={selected.includes(String(page._id))}
                onChange={(event) => setProduct((current) => {
                  const ids = new Set((current.specialPageIds || []).map((id) => String(id?._id || id)));
                  if (event.target.checked) ids.add(String(page._id));
                  else ids.delete(String(page._id));
                  return { ...current, specialPageIds: [...ids] };
                })}
                className="h-4 w-4 rounded border-gray-300"
              />
              {page.name}
            </label>
          ))}
        </div>
      ) : (
        <p className="text-xs text-gray-500">No special pages yet. Create one in Dashboard → Special Pages.</p>
      )}
    </div>
  );
}
