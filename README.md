# Shopify & WooCommerce Products, Prices & Stock Scraper ($1.00 / 1k)

Fast, pure-HTTP product catalog, variant, pricing, discount, and stock monitor for **both Shopify and WooCommerce stores** in one unified Actor — zero headless browser overhead, 6x cheaper than generic e-commerce browser scrapers.

## Key Features

- **Unified Shopify + WooCommerce auto-detection**: Pass any store domain, Shopify collection URL (`/collections/...`), or single product URL. Automatically queries Shopify `/products.json` (+ `/meta.json` currency + `/sitemap_products_1.xml` fallback) and WooCommerce Store API (`/wp-json/wc/store/v1/products`).
- **Complete pricing & variant intelligence**: Normalized `price`, `maxPrice`, `compareAtPrice`, `discountPercent`, `onSale`, `inStock`, `currency`, `sku`, `variantCount`, `variants[]`, `categories[]`, `tags[]`, `images[]`, ratings (WooCommerce), and clean plain-text descriptions.
- **Built-in filters**: Filter directly by `keyword`, `inStockOnly`, `onSaleOnly`, `minPrice`, and `maxPrice` before billing.
- **Transparent Pay-Per-Event pricing**: **`$0.001` per returned product (`$1.00 / 1,000 products`)**, zero startup fee, and failed/non-store URLs cost `$0`.
- **Automation & AI Agent ready**: Works natively with Apify MCP (`https://mcp.apify.com`), n8n, Make, Zapier, and scheduled competitor price monitoring.

## Input Example

```json
{
  "stores": [
    "https://woocommerce.com",
    "https://www.nutribullet.com",
    "https://www.allbirds.com"
  ],
  "inStockOnly": true,
  "maxProductsPerStore": 50,
  "maxTotalProducts": 150
}
```

## Pricing (Pay Per Event)

- **`product-extracted`**: `$0.001` per matched product (`$1.00 / 1,000 products`).
- **No startup fee**. Empty or unreachable stores cost **$0**.
