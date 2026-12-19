import { computeDiscountPercent, decodeHtmlEntities, fromMinorUnit, stripHtml } from "../utils/text.js";

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json",
  "Accept-Language": "en-US,en;q=0.9",
};

async function fetchJson(url, timeoutMs = 12_000, retries = 2) {
  let lastStatus = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { headers: HEADERS, signal: controller.signal, redirect: "follow" });
      lastStatus = resp.status;
      if ((resp.status === 429 || resp.status === 502 || resp.status === 503 || resp.status === 504) && attempt < retries) {
        const retryAfterSec = Number(resp.headers.get("retry-after"));
        const delayMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(4000, retryAfterSec * 1000)
            : 600 * (attempt + 1);
        await resp.body?.cancel?.();
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      if (!resp.ok) return { ok: false, status: resp.status, data: null, totalPages: 0 };
      const data = await resp.json();
      const totalPages = Number(resp.headers.get("x-wp-totalpages") || 0);
      return { ok: true, status: resp.status, data, totalPages };
    } catch (err) {
      if (attempt === retries) return { ok: false, status: lastStatus, data: null, totalPages: 0, error: err?.message };
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: lastStatus, data: null, totalPages: 0 };
}

export function normalizeWooProduct(p, storeHost) {
  const pricesObj = p.prices || {};
  const minor = pricesObj.currency_minor_unit ?? 2;
  const currency = pricesObj.currency_code || "USD";

  const price = fromMinorUnit(pricesObj.price, minor);
  const regularPrice = fromMinorUnit(pricesObj.regular_price, minor);
  const salePrice = fromMinorUnit(pricesObj.sale_price, minor);
  const rangeMin = fromMinorUnit(pricesObj.price_range?.min_amount, minor);
  const rangeMax = fromMinorUnit(pricesObj.price_range?.max_amount, minor);

  const effectivePrice = salePrice !== null && salePrice > 0 ? salePrice : price ?? rangeMin;
  const compareAtPrice = regularPrice !== null && effectivePrice !== null && regularPrice > effectivePrice ? regularPrice : null;
  const maxPrice = rangeMax ?? effectivePrice;

  const categories = Array.isArray(p.categories) ? p.categories.map((c) => decodeHtmlEntities(c.name || "")).filter(Boolean) : [];
  const tags = Array.isArray(p.tags) ? p.tags.map((t) => decodeHtmlEntities(t.name || "")).filter(Boolean) : [];
  const images = Array.isArray(p.images) ? p.images.map((i) => i.src).filter(Boolean) : [];
  const variants = Array.isArray(p.variations)
    ? p.variations.map((v) => ({
        variantId: String(v.id ?? ""),
        title: (v.attributes || []).map((a) => `${a.name}:${a.value}`).join(" / ") || "Variation",
        sku: null,
        price: effectivePrice,
        compareAtPrice,
        inStock: p.is_in_stock !== false,
      }))
    : [];

  const avgRating = p.average_rating ? Number(p.average_rating) : null;
  const revCount = Number.isFinite(Number(p.review_count)) ? Number(p.review_count) : null;

  return {
    productId: `woocommerce:${storeHost}:${p.id}`,
    platform: "woocommerce",
    storeDomain: storeHost,
    handle: p.slug || null,
    title: decodeHtmlEntities(p.name || ""),
    vendor: null,
    category: categories[0] || null,
    categories,
    tags,
    sku: p.sku || null,
    currency,
    price: effectivePrice,
    maxPrice,
    compareAtPrice,
    discountPercent: computeDiscountPercent(effectivePrice, compareAtPrice),
    onSale: Boolean(p.on_sale || (compareAtPrice && effectivePrice !== null && compareAtPrice > effectivePrice)),
    inStock: p.is_in_stock !== false,
    variantCount: variants.length,
    variants,
    imageUrl: images[0] || null,
    images: images.slice(0, 10),
    averageRating: avgRating && avgRating > 0 ? avgRating : null,
    reviewCount: revCount,
    productUrl: p.permalink || `https://${storeHost}/product/${p.slug || p.id}`,
    descriptionText: stripHtml(p.short_description || p.description || "", 2000) || null,
    publishedAt: null,
    updatedAt: null,
  };
}

export async function scrapeWooCommerceStore(target, { maxProductsPerStore = 100, timeoutMs = 12_000 } = {}) {
  const endpoints = [
    `${target.origin}/wp-json/wc/store/v1/products`,
    `${target.origin}/wp-json/wc/store/products`,
  ];

  const perPage = Math.min(100, Math.max(10, maxProductsPerStore));

  for (const baseEndpoint of endpoints) {
    const products = [];
    let matched = false;

    for (let page = 1; page <= 50 && products.length < maxProductsPerStore; page++) {
      const url = `${baseEndpoint}?per_page=${perPage}&page=${page}`;
      const res = await fetchJson(url, timeoutMs);
      if (!res.ok || !Array.isArray(res.data)) {
        break;
      }
      matched = true;
      if (res.data.length === 0) break;

      for (const item of res.data) {
        products.push(normalizeWooProduct(item, target.host));
        if (products.length >= maxProductsPerStore) break;
      }
      if (res.data.length < perPage || (res.totalPages > 0 && page >= res.totalPages)) break;
    }

    if (matched) {
      return { matched: true, source: "woocommerce_store_api", products };
    }
  }

  return { matched: false, products: [] };
}
