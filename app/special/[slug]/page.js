import SpecialPageClient from "./PageClient";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

export async function generateStaticParams() {
  const params = [{ slug: "__placeholder__" }];
  try {
    const response = await fetch(`${API}/api/special-pages`, { next: { revalidate: 60 } });
    if (!response.ok) return params;
    const { items = [] } = await response.json();
    for (const item of items) if (item.slug) params.push({ slug: item.slug });
  } catch {}
  return params;
}

export default function SpecialPageRoute() {
  return <SpecialPageClient />;
}
