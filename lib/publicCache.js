// Small in-memory cache + in-flight dedupe for public storefront JSON.
// Several widgets read the same endpoint (e.g. /api/admin/top-banner is hit by
// StoreSettingsProvider, TopBanner and WhyChooseUs on every page load); this
// makes them share a single request and lets repeat client navigations reuse
// the last response for a short window.

const TTL = 60 * 1000;
const memo = new Map();

export function fetchPublicJson(url, { ttl = TTL, force = false } = {}) {
  const now = Date.now();
  const hit = memo.get(url);

  if (!force && hit?.data !== undefined && now - hit.ts < ttl) {
    return Promise.resolve(hit.data);
  }
  if (!force && hit?.promise) {
    return hit.promise;
  }

  const promise = fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`Request failed: ${r.status}`);
      return r.json();
    })
    .then((data) => {
      memo.set(url, { data, ts: Date.now() });
      return data;
    })
    .catch((err) => {
      if (hit?.data !== undefined) return hit.data;
      memo.delete(url);
      throw err;
    });

  memo.set(url, { ...(hit || {}), promise });
  return promise;
}

export function invalidatePublicJson(url) {
  if (url) memo.delete(url);
  else memo.clear();
}
