# Shopify & WooCommerce Products, Prices & Stock Scraper ($1.00 / 1k)

Fast, pure-HTTP product catalog, variant, pricing, discount, and stock monitor for **both Shopify and WooCommerce stores** in one unified Actor — zero headless browser overhead, 6x cheaper than generic e-commerce browser scrapers.

## Key Features

- **Unified Shopify + WooCommerce auto-detection**: Pass any store domain, Shopify collection URL (`/collections/...`), or single product URL. Automatically queries Shopify `/products.json` (+ `/meta.json` currency + `/sitemap_products_1.xml` fallback) and WooCommerce Store API (`/wp-json/wc/store/v1/products`).
- **Complete pricing & variant intelligence**: Normalized `price`, `maxPrice`, `compareAtPrice`, `discountPercent`, `onSale`, `inStock`, `currency`, `sku`, `variantCount`, `variants[]`, `categories[]`, `tags[]`, `images[]`, ratings (WooCommerce), and clean plain-text descriptions.
- **Built-in filters**: Filter directly by `keyword`, `inStockOnly`, `onSaleOnly`, `minPrice`, and `maxPrice` before billing.
- **Transparent Pay-Per-Event pricing**: **`$0.001` per returned product (`$1.00 / 1,000 products`)**, zero startup fee, and failed/non-store URLs cost `$0`.
- **Automation & AI Agent ready**: Works natively with Apify MCP (`https://mcp.apify.com`), n8n, Make, Zapier, and scheduled competitor price monitoring.

## Quick Start (Zero Configuration)

Click **Start** with the prefilled sample stores (`https://woocommerce.com` and `https://www.nutribullet.com`) to inspect normalized Shopify and WooCommerce products, variants, SKUs, prices, discounts, and stock status in ~4 seconds.

### Live Public Example Tasks (Run in 1 Click)

- [Shopify & WooCommerce In-Stock Price Monitor](https://apify.com/dreamy_dobsonfly/apify-shopify-woo-scraper/examples/shopify-woocommerce-in-stock-price-monitor)
- [Shopify Sale & Discounted Products Price Tracker](https://apify.com/dreamy_dobsonfly/apify-shopify-woo-scraper/examples/shopify-sale-discounted-products-price-tracker)
- [WooCommerce Store Products, Prices & Stock API](https://apify.com/dreamy_dobsonfly/apify-shopify-woo-scraper/examples/woocommerce-store-products-prices-stock-api)
- [Shopify DTC Brand Catalog, SKUs & Variants Extractor](https://apify.com/dreamy_dobsonfly/apify-shopify-woo-scraper/examples/shopify-dtc-brand-catalog-sku-variants-extractor)
- [Shopify Collection URL Products & Price Scraper](https://apify.com/dreamy_dobsonfly/apify-shopify-woo-scraper/examples/shopify-collection-url-products-price-scraper)
- [Shopify & WooCommerce Under-$50 Product Finder](https://apify.com/dreamy_dobsonfly/apify-shopify-woo-scraper/examples/shopify-woocommerce-under-50-product-finder)

## Supported Store & URL Formats

| Input Format | Example | Behavior |
| :--- | :--- | :--- |
| Bare domain | `allbirds.com` | Auto-detects Shopify vs WooCommerce and fetches full catalog |
| Storefront URL | `https://woocommerce.com` | Auto-detects WooCommerce Store API v1 (`/wp-json/wc/store/v1/products`) |
| Shopify collection URL | `https://store.com/collections/best-sellers` | Scopes extraction strictly to that collection handle |
| Single product URL | `https://store.com/products/wool-runners` | Fetches that single product and all variants |
| Apify `startUrls` | `[{ "url": "https://www.nutribullet.com" }]` | Directly chains with Google Maps or domain finder Actors |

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

## Integrations (Apify MCP, n8n, Make, REST API)

### Apify MCP Server (Claude Desktop / Cursor / AI Shopping Agents)

```json
{
  "mcpServers": {
    "apify-shopify-woo-scraper": {
      "url": "https://mcp.apify.com/?actors=dreamy_dobsonfly/apify-shopify-woo-scraper",
      "headers": {
        "Authorization": "Bearer YOUR_APIFY_TOKEN"
      }
    }
  }
}
```

### REST API Quickstart (cURL)

```bash
curl -X POST "https://api.apify.com/v2/acts/dreamy_dobsonfly~apify-shopify-woo-scraper/run-sync-get-dataset-items?token=YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "stores": ["https://woocommerce.com", "https://www.nutribullet.com"],
    "inStockOnly": true,
    "maxProductsPerStore": 25
  }'
```

### Popular Use Cases

- **Competitor Price & Promo Tracking**: Schedule daily runs in n8n or Make with `onSaleOnly: true` to catch competitor markdowns, compare-at-price changes, and restocks.
- **Dropshipping & Brand Catalog Sync**: Normalize Shopify and WooCommerce catalogs into one identical JSON schema for Google Sheets, Airtable, Postgres, or BigQuery.
- **E-commerce Research & AI Agents**: Feed structured variant pricing, SKUs, images, and stock availability straight into LLMs via Apify MCP.

## Limitations & Edge Cases

- Stores behind password walls, custom headless storefronts that disable both `/products.json` and `/sitemap_products_1.xml`, or WooCommerce installs with `/wp-json/wc/store/` blocked return `0` products and cost **$0**.
- Variant-level SKU and stock flags depend on what the storefront's public API exposes; when Shopify falls back to `sitemap_products_1.xml`, only URL/title/image metadata is returned.

## FAQ

**Do I need to specify whether a store is Shopify or WooCommerce?**
No. With `platform: "auto"` (default), the Actor automatically detects Shopify (`/products.json` + `/meta.json` + sitemap fallback) and WooCommerce Store API v1 (`/wp-json/wc/store/v1/products`).

**Are filtered-out products billed?**
No. Filters (`keyword`, `inStockOnly`, `onSaleOnly`, `minPrice`, `maxPrice`) run before dataset push and billing, so you only pay for products returned in your dataset.

**Why is this 6x cheaper than generic e-commerce scrapers?**
It calls official public storefront JSON/Store APIs over pure Node.js HTTP without headless Chrome or residential proxies, cutting compute and latency to a few seconds per store.
