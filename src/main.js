/**
 * Apify Pay-Per-Event + MCP Actor entrypoint:
 * Shopify & WooCommerce Products, Prices & Stock Scraper ($1.00 / 1k products).
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { Actor, log } from "apify";
import { scrapeShopifyStore } from "./adapters/shopify.js";
import { scrapeWooCommerceStore } from "./adapters/woocommerce.js";
import { parseStoreTarget } from "./utils/url.js";

const DEFAULT_SAMPLE_STORES = ["https://woocommerce.com", "https://www.nutribullet.com"];

async function safeCharge(eventName, count = 1) {
  if (!count || count <= 0) return { eventChargeLimitReached: false };
  try {
    if (typeof Actor.charge === "function") {
      return (await Actor.charge({ eventName, count })) || { eventChargeLimitReached: false };
    }
  } catch (err) {
    log.debug(`PPE charge skipped locally (${eventName} x${count}): ${err.message}`);
  }
  return { eventChargeLimitReached: false };
}

export function matchesProductFilters(product, filters = {}) {
  if (filters.inStockOnly && !product.inStock) return false;
  if (filters.onSaleOnly && !product.onSale) return false;

  if (filters.minPrice !== null && filters.minPrice !== undefined && Number(filters.minPrice) > 0) {
    if (product.price === null || product.price < Number(filters.minPrice)) return false;
  }
  if (filters.maxPrice !== null && filters.maxPrice !== undefined && Number(filters.maxPrice) > 0) {
    if (product.price === null || product.price > Number(filters.maxPrice)) return false;
  }

  if (filters.keyword && String(filters.keyword).trim()) {
    const needle = String(filters.keyword).trim().toLowerCase();
    const hay = [
      product.title,
      product.vendor,
      product.category,
      ...(product.categories || []),
      ...(product.tags || []),
      product.sku,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (!hay.includes(needle)) return false;
  }

  return true;
}

export async function scrapeStore(rawStore, opts = {}) {
  const { platform = "auto", maxProductsPerStore = 100, collectionHandle = null, timeoutMs = 12_000 } = opts;
  const target = parseStoreTarget(rawStore);

  if (platform === "shopify") {
    return scrapeShopifyStore(target, { maxProductsPerStore, collectionHandle, timeoutMs });
  }
  if (platform === "woocommerce") {
    return scrapeWooCommerceStore(target, { maxProductsPerStore, timeoutMs });
  }

  // Auto-detect: try WooCommerce Store API & Shopify in parallel if no Shopify-only path hint
  if (target.collectionHandle || target.productHandle) {
    const sh = await scrapeShopifyStore(target, { maxProductsPerStore, collectionHandle, timeoutMs });
    if (sh.matched) return sh;
    return scrapeWooCommerceStore(target, { maxProductsPerStore, timeoutMs });
  }

  const [woo, shopify] = await Promise.all([
    scrapeWooCommerceStore(target, { maxProductsPerStore, timeoutMs }),
    scrapeShopifyStore(target, { maxProductsPerStore, collectionHandle, timeoutMs }),
  ]);

  if (shopify.matched && shopify.products.length >= woo.products.length) return shopify;
  if (woo.matched) return woo;
  if (shopify.matched) return shopify;
  return { matched: false, products: [] };
}

export function coerceStoreList(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === "string" && val.trim()) {
    return val
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export async function runActor() {
  await Actor.init();
  try {
    let input = {};
    try {
      input = (await Actor.getInput()) || {};
    } catch (err) {
      log.info("No INPUT record found; running default sample stores.", { reason: err?.message });
    }

    const rawStores = [
      ...coerceStoreList(input.stores),
      ...coerceStoreList(input.startUrls),
      ...coerceStoreList(input.store),
      ...coerceStoreList(input.url),
    ];
    const stores = rawStores.length > 0 ? rawStores : DEFAULT_SAMPLE_STORES;
    const platform = ["auto", "shopify", "woocommerce"].includes(input.platform) ? input.platform : "auto";
    const maxProductsPerStore = Math.max(1, Math.min(5000, Number(input.maxProductsPerStore) || 50));
    const maxTotalProducts = Math.max(1, Math.min(20000, Number(input.maxTotalProducts) || 500));
    const concurrency = Math.max(1, Math.min(10, Number(input.concurrency) || 4));
    const timeoutMs = Math.max(5000, Math.min(25000, Number(input.timeoutMs) || 12000));

    const filters = {
      keyword: input.keyword || "",
      inStockOnly: Boolean(input.inStockOnly),
      onSaleOnly: Boolean(input.onSaleOnly),
      minPrice: input.minPrice !== undefined ? Number(input.minPrice) : null,
      maxPrice: input.maxPrice !== undefined ? Number(input.maxPrice) : null,
    };

    log.info(`Starting pure-HTTP catalog scrape for ${stores.length} store(s)`, {
      platform,
      maxProductsPerStore,
      maxTotalProducts,
      concurrency,
    });

    const summary = {
      storesRequested: stores.length,
      storesMatched: 0,
      storesFailed: 0,
      productsReturned: 0,
      byPlatform: {},
      billableEventsCharged: 0,
      startedAt: new Date().toISOString(),
    };

    let cursor = 0;
    let budgetExhausted = false;
    const workers = Array.from({ length: Math.min(concurrency, stores.length) }, async () => {
      while (cursor < stores.length && summary.productsReturned < maxTotalProducts && !budgetExhausted) {
        const rawStore = stores[cursor++];
        try {
          const res = await scrapeStore(rawStore, {
            platform,
            maxProductsPerStore,
            collectionHandle: input.collectionHandle || null,
            timeoutMs,
          });
          if (!res.matched || res.products.length === 0) {
            summary.storesFailed++;
            continue;
          }
          summary.storesMatched++;
          const filtered = res.products.filter((p) => matchesProductFilters(p, filters));
          const remaining = maxTotalProducts - summary.productsReturned;
          const batch = filtered.slice(0, Math.max(0, remaining));
          if (batch.length > 0 && !budgetExhausted) {
            summary.productsReturned += batch.length;
            for (const p of batch) {
              summary.byPlatform[p.platform] = (summary.byPlatform[p.platform] || 0) + 1;
            }
            await Actor.pushData(batch);
            const chargeRes = await safeCharge("product-extracted", batch.length);
            summary.billableEventsCharged += batch.length;
            if (chargeRes?.eventChargeLimitReached) {
              budgetExhausted = true;
              log.info("Max total charge budget reached; stopping store scrape cleanly.");
            }
          }
        } catch (err) {
          summary.storesFailed++;
          log.warning(`Store scrape failed for ${JSON.stringify(rawStore)}: ${err.message}`);
        }
      }
    });

    await Promise.all(workers);

    summary.finishedAt = new Date().toISOString();
    await Actor.setValue("SUMMARY", summary);
    log.info("Shopify & WooCommerce catalog scrape complete", summary);
    const statusText = `Extracted ${summary.productsReturned} products from ${summary.storesMatched}/${summary.storesRequested} store(s)`;
    if (typeof Actor.setStatusMessage === "function") {
      await Actor.setStatusMessage(statusText);
    }
    await Actor.exit();
  } catch (err) {
    log.exception(err, "Shopify & WooCommerce Scraper failed");
    await Actor.fail(err?.message || "Actor failed");
  }
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();
if (isDirectRun) {
  runActor();
}
