// Custom next/image loader for the statically-exported storefront.
//
// Local uploads (served by the backend at /uploads/*) get a `?w=` width so the
// backend can produce a cached resized webp variant (lib/imageVariant.js) —
// giving proper responsive srcset sizes without a Next.js image server.
// Legacy Cloudinary assets use Cloudinary's own transformation params, and
// already-optimized third-party hosts / local public files pass through as-is.

const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

function apiHost() {
  try {
    return new URL(API_URL).hostname;
  } catch {
    return "api.applebd.com";
  }
}

export default function imageLoader({ src, width, quality }) {
  if (!src || src.startsWith("data:") || src.startsWith("blob:")) return src;
  if (src.startsWith("/")) return src;

  let url;
  try {
    url = new URL(src);
  } catch {
    return src;
  }

  const host = apiHost();
  const isApiHost =
    url.hostname === host ||
    url.hostname === "api.applebd.com" ||
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1";

  if (isApiHost && url.pathname.startsWith("/uploads/")) {
    url.searchParams.set("w", String(width));
    if (quality) url.searchParams.set("q", String(Math.round(quality)));
    return url.toString();
  }

  if (
    url.hostname === "res.cloudinary.com" &&
    url.pathname.includes("/upload/")
  ) {
    const q = quality || 75;
    url.pathname = url.pathname.replace(
      "/upload/",
      `/upload/f_auto,q_${q},w_${width},c_limit/`,
    );
    return url.toString();
  }

  return src;
}
