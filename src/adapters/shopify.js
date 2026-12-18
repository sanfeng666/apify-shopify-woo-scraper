import { computeDiscountPercent, decodeHtmlEntities, roundMoney, stripHtml } from "../utils/text.js";

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json, text/xml;q=0.9, */*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

async function fetchWithRetry(url, { timeoutMs = 12_000, retries = 2 } = {}) {
  let lastStatus = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { headers: HEADERS, signal: controller.signal, redirect: "follow" });
      lastStatus = resp.status;
      if (resp.status === 429 && attempt < retries) {
        const retryAfter = Math.min(4000, (Number(resp.headers.get("retry-after")) || 1.5 * (attempt + 1)) * 1000);
        await resp.body?.cancel?.();
        await new Promise((r) => setTimeout(r, retryAfter));
        continue;
      }
      const text = await resp.text();
      return { ok: resp.ok, status: resp.status, text, headers: resp.headers };
    } catch (err) {
      if (attempt === retries) return { ok: false, status: lastStatus, text: "", error: err?.message };
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: lastStatus, text: "" };
}

function normalizeShopifyProduct(p, storeOrigin, storeHost, currency) {
  const rawVariants = Array.isArray(p.variants) ? p.variants : [];
  const variants = rawVariants.map((v) => {
    const price = roundMoney(v.price);
    const compareAtPrice = roundMoney(v.compare_at_price);
    return {
      variantId: String(v.id ?? ""),
      title: v.title || "Default",
      sku: v.sku || null,
      price,
      compareAtPrice,
      inStock: v.available !== false,
      option1: v.option1 || null,
      option2: v.option2 || null,
      option3: v.option3 || null,
      grams: Number.isFinite(Number(v.grams)) ? Number(v.grams) : null,
    };
  });

  const prices = variants.map((v) => v.price).filter((x) => x !== null);
  const comparePrices = variants.map((v) => v.compareAtPrice).filter((x) => x !== null && x > 0);
  const price = prices.length ? Math.min(...prices) : null;
  const maxPrice = prices.length ? Math.max(...prices) : null;
  const compareAtPrice = comparePrices.length ? Math.max(...comparePrices) : null;
  const inStock = variants.length ? variants.some((v) => v.inStock) : true;
  const images = Array.isArray(p.images) ? p.images.map((i) => i.src || i).filter(Boolean) : [];
  const tags = Array.isArray(p.tags)
    ? p.tags
    : typeof p.tags === "string" && p.tags.trim()
      ? p.tags.split(",").map((t) => t.trim()).filter(Boolean)
      : [];

  return {
    productId: `shopify:${storeHost}:${p.id}`,
    platform: "shopify",
    storeDomain: storeHost,
    handle: p.handle || null,
    title: decodeHtmlEntities(p.title || ""),
    vendor: p.vendor || null,
    category: p.product_type || null,
    categories: p.product_type ? [p.product_type] : [],
    tags,
    sku: variants[0]?.sku || null,
    currency: currency || "USD",
    price,
    maxPrice,
    compareAtPrice,
    discountPercent: computeDiscountPercent(price, compareAtPrice),
    onSale: Boolean(compareAtPrice && price !== null && compareAtPrice > price),
    inStock,
    variantCount: variants.length,
    variants,
    imageUrl: images[0] || null,
    images: images.slice(0, 10),
    averageRating: null,
    reviewCount: null,
    productUrl: p.handle ? `${storeOrigin}/products/${p.handle}` : storeOrigin,
    descriptionText: stripHtml(p.body_html || "", 2000) || null,
    publishedAt: p.published_at || p.created_at || null,
    updatedAt: p.updated_at || null,
  };
}

export function parseShopifySitemapProducts(xml, storeOrigin, storeHost, currency, maxProducts) {
  const products = [];
  const urlBlocks = xml.matchAll(/<url>([\s\S]*?)<\/url>/gi);
  for (const m of urlBlocks) {
    if (products.length >= maxProducts) break;
    const block = m[1];
    const loc = block.match(/<loc>([^<]+)<\/loc>/i)?.[1]?.trim();
    if (!loc || !loc.includes("/products/")) continue;
    const handle = loc.split("/products/")[1]?.split(/[?#]/)[0] || null;
    const imgLoc = block.match(/<image:loc>([^<]+)<\/image:loc>/i)?.[1]?.trim() || null;
    const imgTitle = block.match(/<image:title>([^<]+)<\/image:title>/i)?.[1]?.trim() || "";
    const lastmod = block.match(/<lastmod>([^<]+)<\/lastmod>/i)?.[1]?.trim() || null;
    const title = decodeHtmlEntities(imgTitle) || (handle ? handle.replace(/-/g, " ") : "Product");

    products.push({
      productId: `shopify:${storeHost}:${handle || products.length}`,
      platform: "shopify",
      storeDomain: storeHost,
      handle,
      title,
      vendor: null,
      category: null,
      categories: [],
      tags: [],
      sku: null,
      currency: currency || "USD",
      price: null,
      maxPrice: null,
      compareAtPrice: null,
      discountPercent: 0,
      onSale: false,
      inStock: true,
      variantCount: 0,
      variants: [],
      imageUrl: imgLoc,
      images: imgLoc ? [imgLoc] : [],
      averageRating: null,
      reviewCount: null,
      productUrl: loc,
      descriptionText: null,
      publishedAt: null,
      updatedAt: lastmod,
    });
  }
  return products;
}

export async function scrapeShopifyStore(target, { maxProductsPerStore = 100, collectionHandle = null, timeoutMs = 12_000 } = {}) {
  // Detect currency from /meta.json (fast & rarely rate-limited)
  let currency = "USD";
  let isShopifyHint = false;
  const metaRes = await fetchWithRetry(`${target.origin}/meta.json`, { timeoutMs: Math.min(timeoutMs, 6000), retries: 0 });
  if (metaRes.ok && metaRes.text.trim().startsWith("{")) {
    try {
      const meta = JSON.parse(metaRes.text);
      if (meta.currency) currency = String(meta.currency).toUpperCase();
      if (meta.domain || meta.currency || meta.myshopify_domain) isShopifyHint = true;
    } catch {
      // Ignore invalid meta.json
    }
  }

  // Single product mode
  if (target.productHandle) {
    const singleRes = await fetchWithRetry(`${target.origin}/products/${encodeURIComponent(target.productHandle)}.json`, { timeoutMs });
    if (singleRes.ok) {
      try {
        const data = JSON.parse(singleRes.text);
        if (data?.product) {
          return {
            matched: true,
            source: "shopify_product_json",
            products: [normalizeShopifyProduct(data.product, target.origin, target.host, currency)],
          };
        }
      } catch {
        // Fallback below
      }
    }
  }

  // Catalog pagination via /products.json or /collections/{handle}/products.json
  const activeCollection = collectionHandle || target.collectionHandle;
  const basePath = activeCollection
    ? `${target.origin}/collections/${encodeURIComponent(activeCollection)}/products.json`
    : `${target.origin}/products.json`;

  const products = [];
  const perPage = Math.min(250, Math.max(20, maxProductsPerStore));
  let rateLimited = false;

  for (let page = 1; page <= 40 && products.length < maxProductsPerStore; page++) {
    const res = await fetchWithRetry(`${basePath}?limit=${perPage}&page=${page}`, { timeoutMs });
    if (res.status === 429) {
      rateLimited = true;
      break;
    }
    if (!res.ok) break;
    try {
      const data = JSON.parse(res.text);
      const batch = Array.isArray(data?.products) ? data.products : [];
      if (batch.length === 0) {
        if (page === 1 && !isShopifyHint) return { matched: false, products: [] };
        break;
      }
      isShopifyHint = true;
      for (const p of batch) {
        products.push(normalizeShopifyProduct(p, target.origin, target.host, currency));
        if (products.length >= maxProductsPerStore) break;
      }
      if (batch.length < perPage) break;
    } catch {
      break;
    }
  }

  if (products.length > 0) {
    return { matched: true, source: "shopify_products_json", products };
  }

  // Tier-2 fallback: Shopify product sitemap XML when /products.json is disabled or rate-limited
  if (isShopifyHint || rateLimited) {
    const smRes = await fetchWithRetry(`${target.origin}/sitemap_products_1.xml?from=1&to=999999999999`, { timeoutMs, retries: 1 });
    if (smRes.ok && smRes.text.includes("<urlset")) {
      const smProducts = parseShopifySitemapProducts(smRes.text, target.origin, target.host, currency, maxProductsPerStore);
      if (smProducts.length > 0) {
        return { matched: true, source: "shopify_sitemap_fallback", products: smProducts };
      }
    }
  }

  return { matched: false, rateLimited, products: [] };
}
