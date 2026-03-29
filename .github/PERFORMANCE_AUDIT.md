# 🚀 Performance Audit — Royal Aquatic E-Commerce Platform

> **Date:** March 4, 2026  
> **Scope:** Full-stack audit — storefront, admin-panel, backend, shared packages  
> **Methodology:** Based on Core Web Vitals (LCP, FID/INP, CLS), Lighthouse performance budgets, bundle analysis, and server response best practices.

---

## Summary

| Severity          | Count | Est. Combined Impact                |
| ----------------- | ----- | ----------------------------------- |
| **P0 — Critical** | 4     | LCP -40%, TTFB -30%, Bandwidth -60% |
| **P1 — High**     | 5     | TTI -25%, Bundle -500KB, CLS fix    |
| **P2 — Medium**   | 5     | API latency -20%, Memory -15%       |
| **P3 — Low**      | 3     | Long-session stability, minor UX    |

---

## P0 — Critical Issues

### 1. No Response Compression on Backend API

|                 |                                                                                                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | All API JSON responses are sent uncompressed over the wire. A typical product list response (~50KB JSON) is transferred at full size.                                                    |
| **Cause**       | `apps/backend/src/app.ts` has no `compression` middleware. Express does not compress responses by default. Only `helmet`, `cors`, and `cookie-parser` are in the middleware chain.       |
| **Files**       | `apps/backend/src/app.ts` (lines 1-154 — no compression import/usage)                                                                                                                    |
| **Solution**    | Install and add `compression` middleware early in the chain (after CORS, before routes). Prefer Brotli on Vercel (Vercel Edge auto-compresses, but standalone/Docker deploys need it).   |
| **Enhancement** | **60-70% reduction in response payload size.** JSON compresses extremely well — a 50KB response becomes ~8-12KB with gzip/brotli. Directly improves TTFB, FCP, and LCP on slow networks. |

```bash
npm install compression @types/compression --save
```

```typescript
// app.ts — add after CORS middleware
import compression from "compression";
app.use(compression());
```

> **Note:** If deployed exclusively on Vercel Edge, Vercel handles compression at the edge. But for Docker/standalone deployments, this is mandatory.

---

### 2. No Cache-Control Headers on Any API Endpoint

|                 |                                                                                                                                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | Zero `Cache-Control` headers on any API response. Every page navigation triggers a fresh server request, even for data that rarely changes (categories, site settings, homepage content, FAQ).                             |
| **Cause**       | No caching middleware or per-route cache headers configured anywhere in `apps/backend/src/`.                                                                                                                               |
| **Files**       | All controllers in `apps/backend/src/app/modules/*/`                                                                                                                                                                       |
| **Solution**    | Add `Cache-Control` headers to read-only public endpoints. Keep private/user-specific data uncached.                                                                                                                       |
| **Enhancement** | **Eliminates repeated requests for static-ish data.** Categories, site settings, homepage content can be cached for 5-60 minutes. Reduces server load by ~40% and improves navigation speed by serving from browser cache. |

**Recommended cache durations:**

| Endpoint                        | Cache-Control                        | Rationale                |
| ------------------------------- | ------------------------------------ | ------------------------ |
| `GET /categories`               | `public, max-age=300, s-maxage=600`  | Categories change ~daily |
| `GET /site-settings`            | `public, max-age=600, s-maxage=1800` | Changes very rarely      |
| `GET /homepage-content`         | `public, max-age=300, s-maxage=600`  | Updated occasionally     |
| `GET /faq`                      | `public, max-age=600, s-maxage=1800` | Rarely changes           |
| `GET /products` (listing)       | `public, max-age=60, s-maxage=300`   | Moderate change rate     |
| `GET /product/:slug`            | `public, max-age=120, s-maxage=600`  | Product detail           |
| `GET /users/me`, cart, wishlist | `private, no-cache`                  | User-specific            |

```typescript
// Example middleware for public cached endpoints
function cacheFor(seconds: number) {
  return (_req: Request, res: Response, next: NextFunction) => {
    res.set(
      "Cache-Control",
      `public, max-age=${seconds}, s-maxage=${seconds * 2}`,
    );
    next();
  };
}
```

---

### 3. Hero Image Missing LCP Optimization Attributes

|                 |                                                                                                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | The hero banner image (usually the largest above-the-fold element = LCP element) has no `loading`, `fetchpriority`, `width`, or `height` attributes. The browser treats it as a regular lazy-discoverable image.                |
| **Cause**       | `apps/storefront/src/features/home/components/HeroBanner.tsx` line 26-29 renders a bare `<img src={hero.image} alt={hero.title}>` with only CSS classes.                                                                        |
| **Files**       | `apps/storefront/src/features/home/components/HeroBanner.tsx:26`                                                                                                                                                                |
| **Solution**    | Add `loading="eager"`, `fetchpriority="high"`, `decoding="async"`, and explicit `width`/`height` (or CSS `aspect-ratio`).                                                                                                       |
| **Enhancement** | **LCP improvement of 300-800ms** (depending on network). `fetchpriority="high"` tells the browser to prioritize this image over other resources. Without it, the browser may delay the hero image behind lower-priority assets. |

```tsx
<img
  src={hero.image}
  alt={hero.title}
  className="h-full w-full object-cover"
  loading="eager"
  fetchpriority="high"
  decoding="async"
  width={1200}
  height={450}
/>
```

---

### 4. No Preconnect to Cloudinary CDN

|                 |                                                                                                                                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | Every product image loads from `res.cloudinary.com`, but neither `index.html` file has a `<link rel="preconnect">` to that origin. The browser must perform DNS lookup + TCP + TLS handshake before the first image byte arrives. |
| **Cause**       | Both `apps/storefront/index.html` and `apps/admin-panel/index.html` have minimal `<head>` sections with no resource hints.                                                                                                        |
| **Files**       | `apps/storefront/index.html`, `apps/admin-panel/index.html`                                                                                                                                                                       |
| **Solution**    | Add preconnect links for Cloudinary and the API server.                                                                                                                                                                           |
| **Enhancement** | **Saves 100-300ms on first image/API request** by establishing connections early, in parallel with HTML parsing. This directly benefits LCP since hero + product images come from Cloudinary.                                     |

```html
<head>
  <!-- Existing meta tags... -->
  <link rel="preconnect" href="https://res.cloudinary.com" crossorigin />
  <link rel="dns-prefetch" href="https://res.cloudinary.com" />
  <!-- Add API server preconnect if known -->
  <!-- <link rel="preconnect" href="https://your-api-domain.com" crossorigin /> -->
</head>
```

---

## P1 — High Impact Issues

### 5. `ProductCard` Not Wrapped in `React.memo`

|                 |                                                                                                                                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | `ProductCard` is the single most-rendered component in the app (product grids of 12-20+ items, infinite scroll feeds). It is NOT wrapped in `React.memo()`. Any parent state change (infinite scroll page load, filter change, wishlist toggle) re-renders EVERY card. |
| **Cause**       | `packages/ui/src/components/ProductCard.tsx` exports a plain function component. Zero `React.memo()` usage found across the entire storefront app (confirmed via grep).                                                                                                |
| **Files**       | `packages/ui/src/components/ProductCard.tsx:18`, `apps/storefront/src/features/home/components/DiscoveryFeed.tsx`                                                                                                                                                      |
| **Solution**    | Wrap `ProductCard` in `React.memo()`. Also memoize callback props passed to it (`onWishlistToggle`, `onMouseEnter`) with `useCallback` in parent components.                                                                                                           |
| **Enhancement** | **Reduces re-renders by 80-90% in product grids.** On a page with 20 cards and infinite scroll, fetching page 2 currently re-renders all 20 existing cards. With `React.memo`, only the 12 new cards render. Improves INP (Interaction to Next Paint) by ~50-100ms.    |

```tsx
// ProductCard.tsx
export const ProductCard = memo(function ProductCard({ ... }: ProductCardProps) {
  // existing code
});
```

---

### 6. `moment-timezone` (~500KB) in Admin Panel

|                 |                                                                                                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | `moment-timezone` is a 500KB+ dependency (moment ~300KB + timezone data ~200KB). It's imported in `admin-panel/src/lib/timestamp.ts` and only uses `.tz()`, `.utc()`, `.format()`, and `.tz.guess()`. |
| **Cause**       | `apps/admin-panel/package.json` includes `"moment-timezone": "^0.6.0"`. The entire library bundles into the admin panel.                                                                              |
| **Files**       | `apps/admin-panel/src/lib/timestamp.ts:18`, `apps/admin-panel/package.json:42`                                                                                                                        |
| **Solution**    | Replace with `date-fns` + `date-fns-tz` (~12KB together) or `dayjs` + timezone plugin (~7KB). All 4 functions used are trivially replaceable.                                                         |
| **Enhancement** | **~490KB reduction in admin panel bundle size.** This is roughly 35-40% of a typical SPA bundle. Directly reduces TTI and FCP for admin users.                                                        |

```bash
npm uninstall moment-timezone @types/moment-timezone
npm install date-fns date-fns-tz
```

---

### 7. ProductCard Image Missing `decoding="async"` and Dimensions

|                 |                                                                                                                                                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | The `ProductCard` `<img>` tag (most-rendered image in the app) has `loading="lazy"` (good) but is missing `decoding="async"`, `width`, and `height`. Without dimensions, the browser can't reserve space → CLS. Without `decoding="async"`, image decoding may block the main thread. |
| **Cause**       | `packages/ui/src/components/ProductCard.tsx:48-52` — bare `<img>` with only `loading="lazy"` and CSS classes.                                                                                                                                                                         |
| **Files**       | `packages/ui/src/components/ProductCard.tsx:48-52`                                                                                                                                                                                                                                    |
| **Solution**    | Add `decoding="async"`, `width`, and `height` attributes to match the card's aspect ratio.                                                                                                                                                                                            |
| **Enhancement** | **CLS reduction by 0.05-0.15 points** (from images popping in). **INP improvement of ~10-20ms** per image decode from async decoding. Combined across 20+ product cards per page, this is significant.                                                                                |

```tsx
<img
  src={product.primaryImage.url}
  alt={product.primaryImage.alt || product.name}
  className="h-full w-full object-contain p-2 md:p-4 transition-transform duration-500 group-hover:scale-110"
  loading="lazy"
  decoding="async"
  width={400}
  height={400}
/>
```

---

### 8. 20+ Admin Panel Images Missing `loading="lazy"`

|                 |                                                                                                                                                                                                                                                |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | All `<img>` tags in the admin panel load eagerly by default. Pages like `OrderDetailPage`, `ProductDetailPage`, `CategoriesPage`, and `UsersPage` have multiple images that load immediately even when off-screen.                             |
| **Cause**       | No `loading="lazy"` attribute on any admin `<img>` tag — found across 18+ components.                                                                                                                                                          |
| **Files**       | `MediaUploaderField.tsx`, `SingleImageUploader.tsx`, `OrderDetailPage.tsx`, `ProductDetailPage.tsx`, `CategoriesPage.tsx`, `UsersPage.tsx`, `PaymentMethodsPage.tsx`, `SiteSettingsPage.tsx`, `AdminProfilePage.tsx`, `Sidebar.tsx`, and more. |
| **Solution**    | Add `loading="lazy"` and `decoding="async"` to all admin `<img>` tags that are below the fold.                                                                                                                                                 |
| **Enhancement** | **Reduces initial page load bandwidth by 30-50%** on image-heavy admin pages. An order detail page with 5 product thumbnails currently downloads all 5 immediately — with lazy loading, only visible ones load.                                |

---

### 9. Storefront Logo & Footer Images Missing Dimensions

|                 |                                                                                                                                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | Logo in `TopBar.tsx` (line 43) and footer logo in `Footer.tsx` (line 37) have no `width`/`height` attributes. These are above-the-fold (logo) or persistent (footer) elements. Missing dimensions cause CLS when images load. |
| **Cause**       | `<img src={logo} alt="..." className="h-12 w-auto ...">` — CSS sizes the image, but the browser doesn't know the aspect ratio until download completes.                                                                       |
| **Files**       | `apps/storefront/src/layouts/TopBar.tsx:43`, `apps/storefront/src/layouts/Footer.tsx:37`                                                                                                                                      |
| **Solution**    | Add explicit `width` and `height` matching the known logo dimensions. Add `fetchpriority="high"` to the logo (it's above the fold on every page).                                                                             |
| **Enhancement** | **CLS improvement of 0.02-0.05.** Small individually, but the logo is on EVERY page, so it compounds. Google rates CLS across all page loads.                                                                                 |

---

## P2 — Medium Impact Issues

### 10. Many Mongoose Queries Missing `.lean()`

|                 |                                                                                                                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | Only 16 queries use `.lean()` across the entire backend, while 50+ read queries return full Mongoose documents with hydrated methods, change tracking, and prototype chains. Read-only API responses don't need any of this overhead.                         |
| **Cause**       | Mongoose documents include getters, setters, `save()`, `validate()`, and internal state tracking. `.lean()` returns plain JavaScript objects — 2-5x faster for read operations.                                                                               |
| **Files**       | Key missing locations: `product.service.ts:88` (storefront listing), `product.repository.ts:15` (PDP by slug), `wishlist.repository.ts:16`, `cart.repository.ts:16`, `homepageContent.service.ts:42`, `review.service.ts:86`, `productQuestion.service.ts:60` |
| **Solution**    | Add `.lean()` to all read-only queries (GET endpoints). Keep non-lean for queries where you subsequently call `.save()` or Mongoose methods.                                                                                                                  |
| **Enhancement** | **20-40% faster query execution** for read endpoints. JSON serialization of lean objects is also faster since there are no Mongoose document methods to skip. On a product listing with 20 items, this saves ~5-15ms per request.                             |

```typescript
// Before
const products = await Product.find(filter).populate("category").exec();

// After
const products = await Product.find(filter).populate("category").lean().exec();
```

---

### 11. Full `.populate("category")` Without Select on Admin Endpoints

|                 |                                                                                                                                                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | Several admin endpoints use `.populate("category")` without a `select` projection, fetching the FULL category document. If categories have descriptions, metadata fields, or hero images, this over-fetches data for endpoints that only need `name` and `slug`. |
| **Cause**       | `ADMIN_CATEGORY_POPULATE` in `product.constant.ts:71` is defined as `[{ path: "category" }]` (no select). Also, 5 admin endpoints in `product.service.ts` use raw `.populate("category")` bypassing constants entirely.                                          |
| **Files**       | `apps/backend/src/app/modules/product/product.constant.ts:70-72`, `product.service.ts:395,437,475,522,585`, `product.repository.ts:15,55`                                                                                                                        |
| **Solution**    | Add `select: "name slug image"` to admin category populate. The storefront already does this correctly with `STOREFRONT_CATEGORY_POPULATE`.                                                                                                                      |
| **Enhancement** | **10-20% response size reduction** per product detail/update API call. Reduces MongoDB network transfer and JSON serialization time.                                                                                                                             |

---

### 12. No Cloudinary `f_auto` / `q_auto` in Frontend Image URLs

|                 |                                                                                                                                                                                                                                                                                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | All images are stored as WebP on Cloudinary (good — the backend converts to WebP via Sharp before upload). However, the stored URLs are static Cloudinary URLs without transformation parameters. Cloudinary supports `f_auto` (automatic format negotiation — serves AVIF to supported browsers) and `q_auto` (automatic quality) via URL transformation. |
| **Cause**       | `cloudinary.helper.ts` uploads images as `format: "webp"` and stores the resulting `secure_url` directly. No URL transformation layer in the frontend.                                                                                                                                                                                                     |
| **Files**       | `apps/backend/src/app/utils/cloudinary.helper.ts:137-142`, all frontend `<img src={url}>`                                                                                                                                                                                                                                                                  |
| **Solution**    | Create a utility that transforms Cloudinary URLs to include `f_auto,q_auto` transformations. This enables Cloudinary to serve AVIF (20-30% smaller than WebP) to supported browsers automatically.                                                                                                                                                         |
| **Enhancement** | **15-25% additional image size reduction** from AVIF for ~92% of browsers. A 100KB WebP product image becomes ~75KB AVIF. Across a page with 20 product cards, this saves ~500KB.                                                                                                                                                                          |

```typescript
// packages/utils/src/cloudinary-url.ts
export function optimizedImageUrl(url: string, width?: number): string {
  if (!url.includes("cloudinary.com")) return url;
  // Insert f_auto,q_auto transformations
  return url.replace(
    "/upload/",
    `/upload/f_auto,q_auto${width ? `,w_${width}` : ""}/`,
  );
}
```

---

### 13. DiscoveryFeed Creates New Array Every Render

|                 |                                                                                                                                                                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | `DiscoveryFeed` computes `allProducts = data?.pages.flatMap((page) => page.data) ?? []` on every render without memoization. This creates a new array reference each time, which forces React to diff all children even if data hasn't changed. |
| **Cause**       | `apps/storefront/src/features/home/components/DiscoveryFeed.tsx:50` — inline `.flatMap()` without `useMemo`.                                                                                                                                    |
| **Files**       | `apps/storefront/src/features/home/components/DiscoveryFeed.tsx:50`                                                                                                                                                                             |
| **Solution**    | Wrap in `useMemo` keyed on `data`.                                                                                                                                                                                                              |
| **Enhancement** | **Prevents unnecessary diffing of 50-200+ product cards** during infinite scroll. Saves ~5-20ms per render cycle on mid-range mobile devices.                                                                                                   |

```tsx
const allProducts = useMemo(
  () => data?.pages.flatMap((page) => page.data) ?? [],
  [data],
);
```

---

### 14. No Font-Display Strategy

|                 |                                                                                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Problem**     | Neither `index.html` file nor any CSS file defines `@font-face` with `font-display: swap`. If the app loads custom fonts (via Tailwind config or external CDN), users may see FOIT (Flash of Invisible Text) while fonts download.         |
| **Cause**       | Both `index.html` files have empty `<head>` with no font links. No `@font-face` declarations found in `index.css`. If Tailwind v4's default font stack is used (system fonts), this is acceptable. But this should be explicitly verified. |
| **Files**       | `apps/storefront/index.html`, `apps/admin-panel/index.html`, `apps/storefront/src/index.css`                                                                                                                                               |
| **Solution**    | If custom fonts are used: add `font-display: swap` to `@font-face` declarations and preload critical fonts. If system fonts only: document this as an intentional choice.                                                                  |
| **Enhancement** | **Eliminates FOIT if custom fonts are in use** — text is visible immediately with system font fallback, then swaps when custom font loads. Improves FCP by 100-300ms on slow connections.                                                  |

---

## P3 — Low Priority Issues

### 15. Infinite Scroll Builds Unbounded DOM

|                 |                                                                                                                                                                                                                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | `DiscoveryFeed` uses infinite scroll that appends all fetched pages into the DOM. After scrolling through 10+ pages, 120+ `ProductCard` components exist simultaneously in the React tree and DOM.                                                                                                       |
| **Cause**       | Standard infinite scroll pattern in `DiscoveryFeed.tsx` — `data.pages.flatMap(...)` renders everything. No windowing/virtualization library is used.                                                                                                                                                     |
| **Files**       | `apps/storefront/src/features/home/components/DiscoveryFeed.tsx`                                                                                                                                                                                                                                         |
| **Solution**    | The existing `content-visibility: auto` CSS (`.cv-auto-card`) is a good lightweight mitigation that already skips layout/paint for off-screen cards. For heavy scroll sessions, consider `@tanstack/react-virtual` to also eliminate React reconciliation overhead.                                      |
| **Enhancement** | **Memory reduction for long scroll sessions** — prevents DOM from growing past ~2000 nodes. The CSS `content-visibility` already handles 80% of the rendering cost; virtualization would address the remaining React tree overhead. Impact: **5-15% memory reduction** for users who scroll extensively. |

---

### 16. Storefront `index.html` Missing SEO Meta Tags

|                 |                                                                                                                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Problem**     | `apps/storefront/index.html` has `<title>frontend</title>` — a placeholder title. No meta description, no Open Graph tags, no canonical URL. This won't directly slow the site but impacts SEO and social sharing (which drives traffic → indirect performance concern). |
| **Cause**       | Placeholder HTML from Vite scaffolding was never updated for production.                                                                                                                                                                                                 |
| **Files**       | `apps/storefront/index.html:6`                                                                                                                                                                                                                                           |
| **Solution**    | Update to proper brand title, add meta description, and consider adding a simple meta tag management solution for dynamic pages.                                                                                                                                         |
| **Enhancement** | **No direct performance impact**, but critical for SEO. Google uses title and meta description in search results. Missing OG tags mean no rich previews on social shares.                                                                                                |

---

### 17. Vite Build Missing Manual Chunk Splitting

|                 |                                                                                                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Problem**     | Both Vite configs have no `build.rollupOptions.output.manualChunks` configuration. Vite's default splitting may create suboptimal chunk boundaries — large vendor chunks that include rarely-used libraries alongside common ones.                |
| **Cause**       | `apps/storefront/vite.config.ts` and `apps/admin-panel/vite.config.ts` only configure `optimizeDeps` (dev prebundling) but not production build splitting.                                                                                        |
| **Files**       | `apps/storefront/vite.config.ts`, `apps/admin-panel/vite.config.ts`                                                                                                                                                                               |
| **Solution**    | Add manual chunk splitting to separate: (1) React core, (2) UI library (radix/shadcn), (3) form libraries, (4) TanStack Query, (5) vendor utilities. This enables granular caching — updating app code doesn't invalidate the React vendor chunk. |
| **Enhancement** | **Improved cache hit rates on repeat visits.** When you deploy a code change, users only re-download the changed chunk (~50KB) instead of a monolithic vendor bundle (~200KB+). Saves ~150KB on returning visitor loads.                          |

```typescript
// vite.config.ts — build section
build: {
  rollupOptions: {
    output: {
      manualChunks: {
        'react-vendor': ['react', 'react-dom', 'react-router'],
        'ui-vendor': ['@radix-ui/react-dialog', '@radix-ui/react-dropdown-menu', /* ... */],
        'query-vendor': ['@tanstack/react-query'],
        'form-vendor': ['react-hook-form', '@hookform/resolvers', 'zod'],
      },
    },
  },
},
```

---

## Positive Findings (Already Well-Optimized)

These patterns are already excellent and should be maintained:

| Pattern                                                         | Location                                                                    | Impact                                          |
| --------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------- |
| ✅ Route-level code splitting with `React.lazy`                 | `storefront/Route/lazy-pages.ts`, `admin-panel/App.tsx`                     | All pages lazy-loaded — minimal initial bundle  |
| ✅ React Router loaders for prefetching                         | `ProductPage.loader.ts`, `ProductBrowsePage.loader.ts`, `FaqPage.loader.ts` | Data prefetches start before component loads    |
| ✅ TanStack Query with sensible `staleTime` / `gcTime`          | `storefront/lib/query-client.ts`                                            | 5min stale, 15min cache — avoids refetch storms |
| ✅ `content-visibility: auto` CSS                               | `storefront/index.css` (`.cv-auto-card`, `.cv-auto-row`)                    | Skips layout/paint for off-screen cards         |
| ✅ Minimal product card projections in MongoDB                  | `PRODUCT_CARD_SELECT` constant                                              | Only fetches listing-required fields            |
| ✅ Lean category populate on storefront                         | `STOREFRONT_CATEGORY_POPULATE` selects `name slug` only                     | Minimal data transfer for listing pages         |
| ✅ Images compressed to WebP via Sharp before Cloudinary upload | `cloudinary.helper.ts`                                                      | Images are already optimized server-side        |
| ✅ Tree-shakeable lucide-react imports                          | All files use `import { Icon } from "lucide-react"`                         | No barrel import bloat                          |
| ✅ Admin panel memo usage on frequent components                | `DashboardPage.tsx` stat cards, `OrderDetailPage.tsx` copyable fields       | Prevents unnecessary re-renders                 |
| ✅ `refetchOnWindowFocus: false` in Query Client                | `query-client.ts`                                                           | Prevents unwanted background refetches          |
| ✅ Error boundaries on all routes                               | Both apps                                                                   | Prevents full-page crashes                      |

---

## Implementation Priority Order

| Order | Issue #                              | Effort | Impact               | ROI   |
| ----- | ------------------------------------ | ------ | -------------------- | ----- |
| 1st   | #4 — Preconnect to Cloudinary        | 5 min  | High (LCP)           | ★★★★★ |
| 2nd   | #3 — Hero image LCP attributes       | 5 min  | High (LCP)           | ★★★★★ |
| 3rd   | #9 — Logo/footer dimensions          | 10 min | Medium (CLS)         | ★★★★☆ |
| 4th   | #7 — ProductCard image attributes    | 10 min | Medium (CLS + INP)   | ★★★★☆ |
| 5th   | #5 — ProductCard `React.memo`        | 15 min | High (INP)           | ★★★★☆ |
| 6th   | #1 — Backend compression             | 15 min | Critical (bandwidth) | ★★★★☆ |
| 7th   | #2 — Cache-Control headers           | 1-2 hr | Critical (TTFB)      | ★★★★☆ |
| 8th   | #13 — DiscoveryFeed useMemo          | 5 min  | Medium (INP)         | ★★★☆☆ |
| 9th   | #12 — Cloudinary f_auto utility      | 30 min | Medium (bandwidth)   | ★★★☆☆ |
| 10th  | #10 — Add .lean() to queries         | 1 hr   | Medium (API speed)   | ★★★☆☆ |
| 11th  | #8 — Admin images lazy loading       | 30 min | Medium (admin perf)  | ★★★☆☆ |
| 12th  | #6 — Replace moment-timezone         | 1 hr   | High (admin bundle)  | ★★★☆☆ |
| 13th  | #11 — Admin category populate select | 30 min | Low (admin API)      | ★★☆☆☆ |
| 14th  | #17 — Vite manual chunks             | 30 min | Medium (cache)       | ★★☆☆☆ |
| 15th  | #14 — Font-display strategy          | 15 min | Low-Med (FCP)        | ★★☆☆☆ |
| 16th  | #15 — Virtualize infinite scroll     | 2-3 hr | Low (long sessions)  | ★★☆☆☆ |
| 17th  | #16 — SEO meta tags                  | 30 min | None (SEO)           | ★☆☆☆☆ |

---

## Expected Results After Full Implementation

| Metric                | Before (Estimated) | After (Estimated) | Improvement   |
| --------------------- | ------------------ | ----------------- | ------------- |
| **LCP**               | ~3.5-4.5s          | ~1.8-2.5s         | 40-50% faster |
| **CLS**               | ~0.15-0.25         | ~0.02-0.05        | 80% reduction |
| **INP**               | ~150-250ms         | ~50-100ms         | 50-60% faster |
| **TTFB**              | ~400-800ms         | ~200-400ms        | 40-50% faster |
| **Admin Bundle**      | ~800KB+            | ~350KB            | 55% smaller   |
| **API Bandwidth**     | ~100%              | ~35-40%           | 60% reduction |
| **Server Query Time** | ~100%              | ~70-80%           | 20-30% faster |

---

> **Next Step:** Start with items 1-5 (all under 15 minutes each, combined ~45 min of work) for the highest ROI. These five changes alone should push Lighthouse performance score from ~65-75 to ~85-90.
