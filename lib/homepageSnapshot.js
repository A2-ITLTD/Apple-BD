// Build-time snapshot of the homepage data so the exported HTML already
// contains the hero, categories, showcase and featured rows. This removes the
// client-side waterfall on first paint (LCP/Speed Index) and eliminates the
// layout shift caused by empty sections popping in. Each component still
// refreshes its own slice client-side, so live dashboard changes keep applying
// without a rebuild.

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

async function getJson(path) {
  try {
    const r = await fetch(`${API}${path}`, { next: { revalidate: 60 } });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

export async function getCategoryTree() {
  const data = await getJson("/api/products/categories");
  return data?.categories ?? undefined;
}

export async function getHomepageSnapshot() {
  const [layout, banners, promo, showcase, featured] = await Promise.all([
    getJson("/api/homepage-layout"),
    getJson("/api/banners"),
    getJson("/api/promo-banner"),
    getJson("/api/featured-showcase"),
    getJson("/api/featured"),
  ]);

  return {
    layout: layout?.items ?? undefined,
    banners: banners?.items ?? undefined,
    promoBanner: promo ? (promo.banner ?? null) : undefined,
    showcase: showcase ? (showcase.showcase ?? null) : undefined,
    featured: featured?.items ?? undefined,
  };
}
