# NammaBhoomi — SEO Performance Optimization Report

**Date:** 11 December 2026  
**Domain:** `https://nammabhoomi.in`  
**Stack:** Next.js 16.4.6 App Router, React 19.3, TypeScript, Tailwind CSS 4  

---

## 1. Core Web Vitals Targets

| Metric | Target | Current (Audit) | Status |
|---|---|---|---|
| **LCP** (Largest Contentful Paint) | ≤ 2.5 s | 3.04 s (reported) | 🔧 Optimizing |
| **FCP** (First Contentful Paint) | ≤ 1.8 s | 3.04 s (reported) | 🔧 Optimizing |
| **INP** (Interaction to Next Paint) | ≤ 200 ms | 621 ms (Semrush) | ✅ Fixed in code |
| **CLS** (Cumulative Layout Shift) | ≤ 0.1 | 0 | ✅ Good |
| **TBT** (Total Blocking Time) | ≤ 200 ms | 0.006 s (historical) | ✅ Good |

---

## 2. Homepage LCP Optimization

### 2.1 LCP Element Analysis
**Element:** Hero background image (`/images/architecture.jpg`)  
**Location:** `app/HomeClient.tsx` → `nb-hero-media` → `<Image fill priority>`

### 2.2 Issues Identified
| Issue | Impact | Fix Applied |
|---|---|---|
| 328 KB JPEG source | High LCP | Converted to AVIF (87 KB, 73% ↓) + WebP (147 KB, 55% ↓) |
| Generic `sizes="(max-width: 767px) 100vw, 1400px"` | Suboptimal srcset selection | Precise `sizes="(max-width: 767px) 100vw, (max-width: 1360px) 100vw, 1360px"` |
| No explicit width/height on `fill` image | CLS risk (mitigated by CSS) | CSS aspect-ratio maintained; `fill` + parent dimensions |
| Font loading blocking FCP | Delayed text rendering | `display: swap` on all fonts (Inter, Manrope, Playfair) |

### 2.3 Optimizations Applied

#### Image Format Conversion
```bash
# Original files
architecture.jpg: 328,745 bytes (1600×1088)
interior.jpg:   225,638 bytes (1200×900)

# Generated
architecture.avif:  87,624 bytes (73% reduction)
architecture.webp: 147,760 bytes (55% reduction)
interior.avif:      58,445 bytes (74% reduction)
interior.webp:      95,236 bytes (58% reduction)
```

#### Next.js Image Configuration
```typescript
// next.config.ts
images: {
  formats: ["image/avif", "image/webp"],  // Automatic format selection
  remotePatterns: [{ protocol: "https", hostname: "**" }]
}
```

#### Precise `sizes` Attributes
| Component | Before | After |
|---|---|---|
| Homepage Hero | `(max-width: 767px) 100vw, 1400px` | `(max-width: 767px) 100vw, (max-width: 1360px) 100vw, 1360px` |
| Homepage About | `(max-width: 1023px) 100vw, 50vw` | `(max-width: 767px) 100vw, (max-width: 1360px) 50vw, 680px` |
| Homepage Showcase | `(max-width: 1023px) 100vw, 60vw` | `(max-width: 767px) 100vw, (max-width: 1360px) 60vw, 816px` |
| Category Cards | `(max-width: 767px) 100vw, 240px` | `(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 227px` |
| Property Cards | `(max-width: 650px) 100vw, (max-width: 1100px) 50vw, 33vw` | `(max-width: 650px) 100vw, (max-width: 1023px) 50vw, (max-width: 1360px) 33vw, 453px` |
| Agency Hero | `(max-width: 767px) 100vw, 1400px` | `(max-width: 767px) 100vw, (max-width: 1360px) 100vw, 1360px` |

#### Caching Headers for Static Assets
```typescript
// next.config.ts - headers()
{
  source: "/images/:path*",
  headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }]
}
// Also: /brand-logo.png, /brand-mark.svg, /apple-icon.png, /favicon.ico
```

---

## 3. INP Optimization (Already Implemented)

### 3.1 Issues Fixed (from Semrush 621 ms)
| Issue | Root Cause | Fix |
|---|---|---|
| Synchronous `getBoundingClientRect()` | `MotionReveal`/`MotionStagger` on mount | Async `IntersectionObserver` |
| Heavy `backdrop-filter: blur(28px)` | Mobile drawer/header blur | Reduced to `blur(10px)` on mobile |
| Eager modal hydration | `PropertyDetailsDialog` bundled in main chunk | `next/dynamic({ ssr: false })` lazy load |
| Small tap targets | `< 44px` buttons/links on mobile | `≥ 44px` touch targets, `touch-action: manipulation` |
| iOS zoom on focus | `< 16px` input font sizes | `16px` minimum on mobile |

### 3.2 Current Implementation
```typescript
// components/motion/motion-presets.ts - IntersectionObserver based
// app/globals.css - Mobile optimizations
@media (max-width: 767px) {
  input, select, textarea { font-size: 16px !important; }
  button, a, [role="button"] { min-height: 44px; min-width: 44px; touch-action: manipulation; }
  .nb-mobile-drawer, .nb-header { backdrop-filter: blur(10px); }
}

// app/HomeClient.tsx - Lazy modal
const PropertyDetailsDialog = dynamic(
  () => import("@/components/property-details-dialog").then((mod) => mod.PropertyDetailsDialog),
  { ssr: false }
);
```

---

## 4. Font Loading Optimization

### 4.1 Current Font Stack
| Font | Source | Weight/Style | Display | Variable |
|---|---|---|---|---|
| Inter | Local (`@fontsource-variable`) | 100-900 | `swap` | `--font-body` |
| Manrope | Local (`/public/fonts/manrope-latin.woff2`) | 400, 700 | `swap` | `--font-manrope` |
| Playfair Display | Google Fonts | 400-700, normal/italic | `swap` | `--font-display` |

### 4.2 Optimizations
- `display: swap` on all fonts → text visible immediately
- Local hosting for Inter and Manrope → no third-party requests
- Playfair Display subset to `latin` only
- Variable font for Inter (single file, all weights)

### 4.3 Preload Strategy
```tsx
// app/layout.tsx - Fonts loaded via next/font (automatic preload)
// No additional preload tags needed
```

---

## 5. JavaScript Bundle Optimization

### 5.1 Homepage Client Bundle
**File:** `app/HomeClient.tsx` (1,071 lines)

**Optimizations:**
- `PropertyDetailsDialog` lazy-loaded via `next/dynamic({ ssr: false })`
- `MotionReveal`/`MotionStagger` use async IntersectionObserver (no sync layout)
- Icons as inline SVG components (no icon font)
- No heavy third-party libraries on homepage

### 5.2 Code Splitting
- Dashboard routes: Separate chunks via App Router layout segmentation
- Feature pages: Static params → pre-rendered
- Property detail: Dynamic route → server-rendered on demand

---

## 6. Image Delivery Optimization

### 6.1 Static Marketing Images (`/images/*`)
| Image | Original | AVIF | WebP | Caching |
|---|---|---|---|---|
| architecture.jpg | 328 KB | 87 KB | 147 KB | `max-age=31536000, immutable` |
| interior.jpg | 225 KB | 58 KB | 95 KB | `max-age=31536000, immutable` |

### 6.2 Dynamic Property Images (`/media/[name]`)
**Route:** `app/media/[name]/route.ts`

```typescript
// Public photos
Cache-Control: public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800

// Private photos
Cache-Control: private, no-store
```

**Format:** Served as-is (JPEG/PNG/WebP) — Next.js Image optimization not applied to proxied images.

### 6.3 Next.js Image Optimization
- Enabled for local images in `public/` (automatic AVIF/WebP)
- Enabled for remote images via `remotePatterns: ["https://**"]`
- `unoptimized={src.startsWith("https://")}` for external images not matching patterns

---

## 7. Rendering Strategy

### 7.1 Page Rendering Types
| Route | Rendering | Rationale |
|---|---|---|
| `/` | Dynamic (`force-dynamic`) | Personalized for logged-in agency |
| `/properties` | Dynamic (`force-dynamic`) | Filtered listings, real-time data |
| `/properties/[city]` | Dynamic | Filtered by city, real-time |
| `/features` | Static | Curated content, rarely changes |
| `/features/[slug]` | Static (`generateStaticParams`) | Curated content |
| `/guide` | Static | Curated content |
| `/guide/[slug]` | Static (`generateStaticParams`) | 21 articles |
| `/[agency-slug]` | Dynamic (`force-dynamic`) | Real-time catalog, personalized theme |
| `/[agency-slug]/property/[id]` | Dynamic (`force-dynamic`) | Real-time property data |
| Trust pages (`/about`, `/contact`, etc.) | Static | Rarely change |

### 7.2 Streaming & Suspense
- Heavy components wrapped in `Suspense` boundaries where applicable
- `loading.tsx` files for dashboard routes
- No blocking SSR on public discovery pages (parallel data fetching)

---

## 8. Third-Party Scripts

### 8.1 Current Third-Party Requests
| Script | Purpose | Loading Strategy |
|---|---|---|
| Vercel Web Analytics | Traffic measurement | Consent-gated (`AnalyticsGate`), lazy |
| Google Fonts (Playfair Display) | Display font | Preconnect + `display: swap` |

### 8.2 Blocked/Deferred
- No Google Analytics (GA4 pending)
- No Facebook Pixel
- No Hotjar/FullStory
- No chat widgets on public pages

---

## 9. Performance Testing Protocol

### 9.1 Lighthouse CI (Recommended)
```yaml
# .github/workflows/lighthouse.yml
ci:
  collect:
    numberOfRuns: 3
    settings:
      preset: "desktop"
      staticDistDir: "./.next/server"
  assert:
    assertions:
      categories:performance: ["error", {minScore: 0.9}]
      categories:accessibility: ["error", {minScore: 0.9}]
      categories:best-practices: ["error", {minScore: 0.9}]
      categories:seo: ["error", {minScore: 0.9}]
```

### 9.2 Manual Testing Checklist
- [ ] **Mobile Lighthouse** (Chrome DevTools → Lighthouse → Mobile)
- [ ] **Desktop Lighthouse** (Chrome DevTools → Lighthouse → Desktop)
- [ ] **WebPageTest** (3G/4G throttling, multiple locations)
- [ ] **Real User Monitoring** (Vercel Analytics / GA4 when live)
- [ ] **Core Web Vitals** in Search Console (28-day field data)

### 9.3 Key Metrics to Capture
| Metric | Tool | Target |
|---|---|---|
| LCP | Lighthouse, WebPageTest, CrUX | ≤ 2.5s |
| FCP | Lighthouse, WebPageTest | ≤ 1.8s |
| INP | Lighthouse (lab), CrUX (field) | ≤ 200ms |
| CLS | Lighthouse, WebPageTest | ≤ 0.1 |
| TBT | Lighthouse | ≤ 200ms |
| TTI | Lighthouse | ≤ 3.5s |

---

## 10. Ongoing Optimization Opportunities

### 10.1 Short-term
- [ ] Measure actual LCP/FCP after image optimization (Lighthouse + field data)
- [ ] Implement `fetchPriority="high"` for hero image (already `priority` on Next.js Image)
- [ ] Review font subset for Playfair Display (remove unused glyphs)
- [ ] Enable `experimental.optimizePackageImports` for heavy dependencies

### 10.2 Medium-term
- [ ] Implement service worker for offline caching (Workbox)
- [ ] Add `Preload` for critical CSS (hero section styles)
- [ ] Implement image CDN (Cloudinary, imgix) for dynamic property photos
- [ ] Brotli compression (Vercel enables by default)

### 10.3 Long-term
- [ ] Edge rendering for public pages (Vercel Edge Functions)
- [ ] Predictive prefetching for likely next pages
- [ ] Progressive hydration for interactive components
- [ ] WASM-based image optimization for dynamic uploads