"use client";

import React, { createContext, useContext, useState, useEffect } from "react";

const CategoryContext = createContext();

// Turn the API tree into the flattened structures the context exposes:
// level-0 categories, an id map and subcategories grouped by parent id.
function processCategoryTree(tree) {
  const flatten = (cats, result = []) => {
    (cats || []).forEach((cat) => {
      result.push({ ...cat, parent: cat.parent || null });
      if (cat.children && cat.children.length > 0) {
        flatten(cat.children, result);
      }
    });
    return result;
  };

  const all = flatten(tree || []);
  const main = all.filter((cat) => cat.level === 0);
  const map = {};
  const sub = {};
  all.forEach((cat) => {
    map[cat._id] = cat;
    if (cat.parent) {
      if (!sub[cat.parent]) sub[cat.parent] = [];
      sub[cat.parent].push(cat);
    }
  });
  return { main, map, sub };
}

export function CategoryProvider({ children, initialTree }) {
  // Build-time snapshot (passed from the root layout) so the category grid is
  // present in the exported HTML instead of appearing after a client fetch.
  const initialProcessed = initialTree ? processCategoryTree(initialTree) : null;
  const [categories, setCategories] = useState(initialProcessed?.main || []);
  const [categoriesMap, setCategoriesMap] = useState(initialProcessed?.map || {});
  const [subcategories, setSubcategories] = useState(initialProcessed?.sub || {});
  const [loading, setLoading] = useState(!initialProcessed);
  const [error, setError] = useState(null);
  const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

  const fetchCategories = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await fetch(`${API}/api/products/categories`);
      if (res.ok) {
        const data = await res.json();
        const { main, map, sub } = processCategoryTree(data.categories);
        setCategories(main);
        setCategoriesMap(map);
        setSubcategories(sub);
      } else {
        throw new Error("Failed to fetch categories");
      }
    } catch (err) {
      if (silent) {
        console.warn("Background category refresh failed:", err.message);
      } else {
        console.warn("Failed to fetch categories:", err.message);
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
    fetchCategories(!!initialProcessed);
  }, []);

  // Helper functions
  const getCategoryById = (id) => {
    return categoriesMap[id] || null;
  };

  const getCategoryBySlug = (slug, parentId = null) => {
    const all = Object.values(categoriesMap);
    if (parentId) {
      const withParent = all.find(
        (cat) => cat.slug === slug && String(cat.parent) === String(parentId),
      );
      if (withParent) return withParent;
    }
    return all.find((cat) => cat.slug === slug) || null;
  };

  const getCategoryBySlugAndParentSlug = (slug, parentSlug) => {
    const all = Object.values(categoriesMap);
    return (
      all.find((cat) => {
        if (cat.slug !== slug) return false;
        if (!cat.parent) return false;
        const parentCat = categoriesMap[cat.parent];
        return parentCat && parentCat.slug === parentSlug;
      }) || null
    );
  };

  const getSubcategories = (parentId) => {
    return subcategories[parentId] || [];
  };

  const getMainCategories = () => {
    return categories;
  };

  const getAllCategories = () => {
    return Object.values(categoriesMap);
  };

  // Refresh categories (can be called manually if needed)
  const refresh = () => {
    fetchCategories();
  };

  const value = {
    categories,
    categoriesMap,
    subcategories,
    loading,
    error,
    getCategoryById,
    getCategoryBySlug,
    getCategoryBySlugAndParentSlug,
    getSubcategories,
    getMainCategories,
    getAllCategories,
    refresh,
  };

  return (
    <CategoryContext.Provider value={value}>
      {children}
    </CategoryContext.Provider>
  );
}

export function useCategories() {
  const context = useContext(CategoryContext);
  if (context === undefined) {
    throw new Error("useCategories must be used within a CategoryProvider");
  }
  return context;
}
