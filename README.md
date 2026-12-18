# Shopify & WooCommerce Products, Prices & Stock Scraper ($1.00 / 1k)

Fast, pure-HTTP product catalog, variant, pricing, discount, and stock monitor for **both Shopify and WooCommerce stores** in one unified Actor — zero headless browser overhead, 6x cheaper than generic e-commerce browser scrapers.

## Key Features

- **Unified Shopify + WooCommerce auto-detection**: Pass any store domain, Shopify collection URL (`/collections/...`), or single product URL. Automatically queries Shopify `/products.json` (+ `/meta.json` currency + `/sitemap_products_1.xml` fallback) and WooCommerce Store API (`/wp-json/wc/store/v1/products`).
- **Complete pricing & variant intelligence**: Normalized `price`, `maxPrice`, `compareAtPrice`, `discountPercent`, `onSale`, `inStock`, `currency`, `sku`, `variantCount`, `variants[]`, `categories[]`, `tags[]`, `images[]`, ratings (WooCommerce), and clean plain-text descriptions.
- **Built-in filters**: Filter directly by `keyword`, `inStockOnly`, `onSaleOnly`, `minPrice`, and `maxPrice` before billing.
- **Transparent Pay-Per-Event pricing**: **`$0.001` per returned product (`$1.00 / 1,000 products`)**, zero startup fee, and failed/non-store URLs cost `$0`.
- **Automation & AI Agent ready**: Works natively with Apify MCP (`https://mcp.apify.com`), n8n, Make, Zapier, and scheduled competitor price monitoring.

## What Data Is Extracted Per Product?

| Category | Fields |
| :--- | :--- |
| **Core Catalog** | `productId`, `platform` (`shopify` / `woocommerce`), `storeDomain`, `handle`, `title`, `vendor`, `category`, `categories[]`, `tags[]`, `sku`, `productUrl` |
| **Pricing & Discounts** | `currency`, `price`, `maxPrice`, `compareAtPrice`, `discountPercent`, `onSale` |
| **Inventory & Variants** | `inStock`, `variantCount`, `variants[]` (`variantId`, `title`, `sku`, `price`, `compareAtPrice`, `inStock`, `option1`, `option2`, `option3`, `grams`) |
| **Media & Reviews** | `imageUrl`, `images[]`, `averageRating`, `reviewCount`, `descriptionText`, `publishedAt`, `updatedAt` |

## Input Example

```json
{
  "stores": [
    "https://woocommerce.com",
    "https://www.nutribullet.com",
    "https://www.allbirds.com"
  ],
  "inStockOnly": true,
  "onSaleOnly": false,
  "maxProductsPerStore": 50,
  "maxTotalProducts": 150
}
```

You can also pass standard Apify `startUrls`, a specific Shopify collection URL (`https://store.com/collections/sale`), or set `minPrice`, `maxPrice`, and `keyword` to filter before billing.

## Output Sample

```json
{
  "productId": "shopify:www.nutribullet.com:7890123456",
  "platform": "shopify",
  "storeDomain": "www.nutribullet.com",
  "handle": "nutribullet-pro-900",
  "title": "nutribullet Pro 900",
  "vendor": "nutribullet",
  "category": "Personal Blenders",
  "categories": ["Personal Blenders"],
  "tags": ["blender", "bestseller"],
  "sku": "NB9-0901W",
  "currency": "USD",
  "price": 109.99,
  "maxPrice": 119.99,
  "compareAtPrice": 129.99,
  "discountPercent": 15.4,
  "onSale": true,
  "inStock": true,
  "variantCount": 4,
  "imageUrl": "https://cdn.shopify.com/...",
  "productUrl": "https://www.nutribullet.com/products/nutribullet-pro-900",
  "descriptionText": "900 watts of power turns ordinary foods into superfoods..."
}
```

## Pricing (Pay Per Event)

- **`product-extracted`**: `$0.001` per matched product (`$1.00 / 1,000 products`).
- **No startup fee**. Empty or unreachable stores cost **$0**.
- **Automatic budget protection**: Respects `maxTotalProducts` and Apify `maxTotalChargeUsd` (`eventChargeLimitReached`).

## Popular Use Cases & Integrations (MCP, n8n, REST API)

- **Competitor Price & Promo Tracking**: Schedule daily runs with `onSaleOnly: true` to catch competitor markdowns, compare-at-price changes, and restocks.
- **Dropshipping & Brand Catalog Sync**: Normalize Shopify and WooCommerce catalogs into one identical JSON schema for Google Sheets, Airtable, Postgres, or BigQuery.
- **AI Shopping & Research Agents (Apify MCP)**: Connect `https://mcp.apify.com/?actors=dreamy_dobsonfly/apify-shopify-woo-scraper` to query live store pricing and availability directly from Claude Desktop or Cursor.

```bash
curl -X POST "https://api.apify.com/v2/acts/dreamy_dobsonfly~apify-shopify-woo-scraper/run-sync-get-dataset-items?token=YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "stores": ["https://woocommerce.com", "https://www.nutribullet.com"],
    "inStockOnly": true,
    "maxProductsPerStore": 25
  }'
```

## FAQ

**Do I need to specify whether a store is Shopify or WooCommerce?**
No. With `platform: "auto"` (default), the Actor automatically detects Shopify (`/products.json` + `/meta.json` + sitemap fallback) and WooCommerce Store API v1 (`/wp-json/wc/store/v1/products`).

**Are filtered-out products billed?**
No. Filters (`keyword`, `inStockOnly`, `onSaleOnly`, `minPrice`, `maxPrice`) run before dataset push and billing, so you only pay for products returned in your dataset.

**Why is this 6x cheaper than generic e-commerce scrapers?**
It calls official public storefront JSON/Store APIs over pure Node.js HTTP without headless Chrome or residential proxies, cutting compute and latency to a few seconds per store.
