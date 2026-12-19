import assert from "node:assert/strict";
import { parseShopifySitemapProducts } from "../src/adapters/shopify.js";
import { normalizeWooProduct } from "../src/adapters/woocommerce.js";
import { coerceStoreList, matchesProductFilters } from "../src/main.js";
import { computeDiscountPercent, fromMinorUnit, stripHtml } from "../src/utils/text.js";
import { assertSafeHttpUrl, parseStoreTarget } from "../src/utils/url.js";

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log("Running Shopify & WooCommerce Products Scraper test suite...\n");

await test("Store URL parser extracts origin, collection & product handles + SSRF blocks private IPs", () => {
  const t1 = parseStoreTarget("allbirds.com/collections/mens-runners");
  assert.equal(t1.origin, "https://allbirds.com");
  assert.equal(t1.collectionHandle, "mens-runners");
  const t2 = parseStoreTarget("https://store.example.com/products/widget-pro.json");
  assert.equal(t2.productHandle, "widget-pro");
  assert.throws(() => assertSafeHttpUrl("http://127.0.0.1/products.json"));
  assert.throws(() => assertSafeHttpUrl("http://169.254.169.254/latest"));
});

await test("Money minor-unit conversion, discounts & HTML stripping", () => {
  assert.equal(fromMinorUnit("9900", 2), 99);
  assert.equal(fromMinorUnit("1500", 0), 1500);
  assert.equal(computeDiscountPercent(75, 100), 25);
  assert.equal(computeDiscountPercent(100, 100), 0);
  assert.equal(stripHtml("<p>Hello &amp; <b>world</b></p>"), "Hello & world");
});

await test("WooCommerce product normalizer computes sale price, discount & categories", () => {
  const rec = normalizeWooProduct(
    {
      id: 42,
      name: "Pro Blender &amp; Cup",
      slug: "pro-blender",
      sku: "BLD-42",
      permalink: "https://shop.example.com/product/pro-blender/",
      on_sale: true,
      is_in_stock: true,
      average_rating: "4.85",
      review_count: 120,
      prices: {
        price: "7999",
        regular_price: "9999",
        sale_price: "7999",
        currency_code: "USD",
        currency_minor_unit: 2,
      },
      categories: [{ name: "Kitchen" }],
      tags: [{ name: "Bestseller" }],
      images: [{ src: "https://shop.example.com/img.jpg" }],
      short_description: "<p>Fast 1200W motor.</p>",
    },
    "shop.example.com"
  );
  assert.equal(rec.title, "Pro Blender & Cup");
  assert.equal(rec.price, 79.99);
  assert.equal(rec.compareAtPrice, 99.99);
  assert.equal(rec.discountPercent, 20);
  assert.equal(rec.onSale, true);
  assert.equal(rec.averageRating, 4.85);
});

await test("Shopify sitemap XML fallback parser extracts products cleanly", () => {
  const xml = `<?xml version="1.0"?><urlset>
    <url><loc>https://shop.example.com/</loc></url>
    <url><loc>https://shop.example.com/products/wool-runner</loc><lastmod>2026-12-10</lastmod><image:image><image:loc>https://cdn.example.com/a.jpg</image:loc><image:title>Wool Runner &amp; Co</image:title></image:image></url>
  </urlset>`;
  const items = parseShopifySitemapProducts(xml, "https://shop.example.com", "shop.example.com", "USD", 10);
  assert.equal(items.length, 1);
  assert.equal(items[0].handle, "wool-runner");
  assert.equal(items[0].title, "Wool Runner & Co");
  assert.equal(items[0].imageUrl, "https://cdn.example.com/a.jpg");
});

await test("Product filters enforce keyword, stock, sale & price range", () => {
  const p = {
    title: "Wool Runner",
    vendor: "Allbirds",
    category: "Shoes",
    categories: ["Shoes"],
    tags: ["sustainable"],
    sku: "WR-01",
    price: 89,
    onSale: true,
    inStock: true,
  };
  assert.equal(matchesProductFilters(p, { keyword: "runner", inStockOnly: true, onSaleOnly: true, minPrice: 50, maxPrice: 100 }), true);
  assert.equal(matchesProductFilters(p, { minPrice: 120 }), false);
  assert.equal(matchesProductFilters({ ...p, inStock: false }, { inStockOnly: true }), false);
  assert.deepEqual(coerceStoreList("allbirds.com, woocommerce.com"), ["allbirds.com", "woocommerce.com"]);
});

console.log(`\nAll ${passed} tests passed!`);
