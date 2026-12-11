# NammaBhoomi — Structured Data Implementation Guide

**Date:** 11 December 2026  
**Domain:** `https://nammabhoomi.in`  
**Schema Version:** Schema.org (latest)  
**Format:** JSON-LD  

---

## 1. Overview

All public pages implement JSON-LD structured data via `lib/seo/structured-data.ts`. The implementation follows these principles:

- **No fabricated data** — Only real, verified information from the database
- **No fake ratings/reviews** — No `AggregateRating`, `Review`, or `Review` schemas
- **No invented availability/pricing** — Only actual property data
- **No unverified RERA claims** — `rera_verified` boolean only when confirmed
- **Privacy-first** — No owner contacts, exact coordinates, or private data in public schemas
- **Valid JSON-LD** — Escaped per Next.js security guidance (`<` → `\u003c`)

---

## 2. Schema Types by Page

### 2.1 Homepage (`/`)
**File:** `app/page.tsx`  
**Schemas:** `Organization`, `WebSite`, `WebPage` (wrapped in `@graph`)

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://nammabhoomi.in/#organization",
      "name": "NammaBhoomi",
      "alternateName": "ನಮ್ಮ ಭೂಮಿ",
      "url": "https://nammabhoomi.in",
      "logo": {
        "@type": "ImageObject",
        "url": "https://nammabhoomi.in/brand-logo.png"
      },
      "description": "Discover properties across Karnataka and explore agency catalogues. Manage real estate listings, customer enquiries and your agency workspace.",
      "email": "hello@nammabhoomi.in",
      "areaServed": [
        { "@type": "State", "name": "Karnataka" },
        { "@type": "Country", "name": "India" }
      ],
      "contactPoint": {
        "@type": "ContactPoint",
        "contactType": "customer support",
        "email": "hello@nammabhoomi.in",
        "areaServed": "IN",
        "availableLanguage": ["en", "kn"]
      },
      "sameAs": [] // Populated from env vars when real social profiles exist
    },
    {
      "@type": "WebSite",
      "@id": "https://nammabhoomi.in/#website",
      "url": "https://nammabhoomi.in",
      "name": "NammaBhoomi",
      "alternateName": "ನಮ್ಮ ಭೂಮಿ",
      "inLanguage": "en-IN",
      "publisher": { "@id": "https://nammabhoomi.in/#organization" },
      "potentialAction": {
        "@type": "SearchAction",
        "target": {
          "@type": "EntryPoint",
          "urlTemplate": "https://nammabhoomi.in/properties?q={search_term_string}"
        },
        "query-input": "required name=search_term_string"
      }
    },
    {
      "@type": "WebPage",
      "@id": "https://nammabhoomi.in/#webpage",
      "url": "https://nammabhoomi.in",
      "name": "NammaBhoomi | Real Estate Platform & Agency Software",
      "description": "Discover properties across Karnataka and explore agency catalogues. Manage real estate listings, customer enquiries and your agency workspace.",
      "inLanguage": "en-IN",
      "isPartOf": { "@id": "https://nammabhoomi.in/#website" }
    }
  ]
}
```

### 2.2 Agency Storefront (`/[slug]`)
**File:** `components/agency-catalog-page-view.tsx` (rendered in `AgencyCatalogView`)  
**Schemas:** `BreadcrumbList`, `RealEstateAgent`, `WebPage`

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://nammabhoomi.in/" },
        { "@type": "ListItem", "position": 2, "name": "[Agency Name]", "item": "https://nammabhoomi.in/[agency-slug]" }
      ]
    },
    {
      "@type": "RealEstateAgent",
      "@id": "https://nammabhoomi.in/[agency-slug]#agency",
      "name": "[Agency Name]",
      "url": "https://nammabhoomi.in/[agency-slug]",
      "description": "[Agency description if available]",
      "image": "https://nammabhoomi.in[logo_url]",
      "telephone": "[Agency phone]",
      "sameAs": ["[Agency website if valid HTTPS]"],
      "address": {
        "@type": "PostalAddress",
        "addressLocality": "[City]",
        "addressRegion": "[State]",
        "addressCountry": "IN"
      },
      "areaServed": ["[Service area 1]", "[Service area 2]"]
    },
    {
      "@type": "WebPage",
      "@id": "https://nammabhoomi.in/[agency-slug]#webpage",
      "url": "https://nammabhoomi.in/[agency-slug]",
      "name": "[Agency Name] | Properties in [City] | NammaBhoomi",
      "description": "[Agency description or fallback]",
      "inLanguage": "en-IN",
      "isPartOf": { "@id": "https://nammabhoomi.in/#website" }
    }
  ]
}
```

**Conditional fields:** Only included when data exists (description, logo, phone, website, city, state, service_areas).

**Thin agency protection:** If agency has 0 listings AND empty description → `noindex, follow` metadata; excluded from sitemap.

### 2.3 Property Detail (`/[slug]/property/[propertyId]`)
**File:** `app/[slug]/property/[propertyId]/page.tsx`  
**Schemas:** `BreadcrumbList`, `RealEstateListing`

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://nammabhoomi.in/" },
        { "@type": "ListItem", "position": 2, "name": "[Agency Name]", "item": "https://nammabhoomi.in/[agency-slug]" },
        { "@type": "ListItem", "position": 3, "name": "[Property Title]", "item": "https://nammabhoomi.in/[agency-slug]/property/[propertyId]" }
      ]
    },
    {
      "@type": "RealEstateListing",
      "@id": "https://nammabhoomi.in/[agency-slug]/property/[propertyId]#listing",
      "url": "https://nammabhoomi.in/[agency-slug]/property/[propertyId]",
      "name": "[Property Title]",
      "description": "[Property description]",
      "image": ["https://nammabhoomi.in/media/[photo1]", "https://nammabhoomi.in/media/[photo2]"],
      "about": {
        "@type": "[AccommodationType]",
        "name": "[Property Title]",
        "address": {
          "@type": "PostalAddress",
          "addressLocality": "[Locality]",
          "addressRegion": "[City]",
          "postalCode": "[Postal Code]",
          "addressCountry": "IN"
        },
        "geo": {
          "@type": "GeoCoordinates",
          "latitude": [rounded_lat],
          "longitude": [rounded_lng]
        },
        "floorSize": {
          "@type": "QuantitativeValue",
          "value": [area_sqft],
          "unitCode": "FTK"
        },
        "numberOfRooms": [beds],
        "numberOfBathroomsTotal": [baths]
      },
      "offers": {
        "@type": "Offer",
        "price": [price],
        "priceCurrency": "INR",
        "availability": "https://schema.org/InStock",
        "url": "https://nammabhoomi.in/[agency-slug]/property/[propertyId]",
        "seller": {
          "@type": "RealEstateAgent",
          "name": "[Agency Name]",
          "url": "https://nammabhoomi.in/[agency-slug]"
        }
      }
    }
  ]
}
```

**Accommodation Type Mapping:**
| Property Type | Schema Type |
|---|---|
| Apartment, Penthouse, Studio, Builder floor | `Apartment` |
| House, Villa, Farm house, Duplex | `SingleFamilyResidence` |
| Plot, Land, Office, Shop, Showroom, Warehouse | `Place` |
| Other | `Residence` |

**Privacy protections:**
- Coordinates rounded to 2 decimal places (~1 km precision)
- No exact street address, owner name, phone, email
- Only `publicly_visible = true` + `status = published` properties included

### 2.4 Guide Index (`/guide`)
**File:** `app/guide/page.tsx`  
**Schemas:** `BreadcrumbList`, `WebPage`

### 2.5 Guide Article (`/guide/[slug]`)
**File:** `app/guide/[slug]/page.tsx`  
**Schemas:** `BreadcrumbList`, `Article`

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://nammabhoomi.in/" },
        { "@type": "ListItem", "position": 2, "name": "Karnataka Property Guide", "item": "https://nammabhoomi.in/guide" },
        { "@type": "ListItem", "position": 3, "name": "[Article Title]", "item": "https://nammabhoomi.in/guide/[slug]" }
      ]
    },
    {
      "@type": "Article",
      "@id": "https://nammabhoomi.in/guide/[slug]#article",
      "headline": "[Article Title]",
      "description": "[Article excerpt]",
      "url": "https://nammabhoomi.in/guide/[slug]",
      "mainEntityOfPage": "https://nammabhoomi.in/guide/[slug]",
      "inLanguage": "en-IN",
      "image": "https://nammabhoomi.in/opengraph-image",
      "dateModified": "2026-11-29",
      "publisher": {
        "@type": "Organization",
        "name": "NammaBhoomi",
        "url": "https://nammabhoomi.in",
        "logo": {
          "@type": "ImageObject",
          "url": "https://nammabhoomi.in/brand-logo.png"
        }
      }
    }
  ]
}
```

### 2.6 FAQ Page (`/faq`)
**File:** `app/faq/page.tsx` (if implemented)  
**Schema:** `FAQPage`

```json
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "[Question]",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "[Answer]"
      }
    }
  ]
}
```

### 2.7 Feature Pages (`/features/[slug]`)
**File:** `app/features/[slug]/page.tsx`  
**Schemas:** `BreadcrumbList`, `WebPage`, `FAQPage` (if FAQs exist)

---

## 3. Implementation Details

### 3.1 Core Functions (`lib/seo/structured-data.ts`)

| Function | Purpose | Used By |
|---|---|---|
| `serializeJsonLd(data)` | Escape `<` as `\u003c` for security | All pages |
| `wrapJsonLdGraph(nodes)` | Wrap multiple schemas in `@graph` | All pages |
| `buildOrganizationSchema()` | NammaBhoomi Organization schema | Homepage |
| `buildWebSiteSchema()` | WebSite with SearchAction | Homepage |
| `buildWebPageSchema(input)` | Generic WebPage schema | Homepage, guide, features, agency |
| `buildBreadcrumbSchema(items)` | BreadcrumbList from path array | All pages |
| `buildAgencySchema(agency)` | RealEstateAgent schema | Agency storefront |
| `buildPropertySchema(input)` | RealEstateListing + Place schema | Property detail |
| `buildArticleSchema(input)` | Article schema | Guide articles |
| `buildFaqSchema(items)` | FAQPage schema | FAQ page, feature pages |

### 3.2 Accommodation Type Logic
```typescript
function accommodationSchemaType(propertyType: string): string {
  const lower = propertyType.toLowerCase();
  if (lower.includes("apartment") || lower.includes("penthouse") || lower.includes("studio") || lower.includes("builder floor")) {
    return "Apartment";
  }
  if (lower.includes("house") || lower.includes("villa") || lower.includes("farm") || lower.includes("duplex")) {
    return "SingleFamilyResidence";
  }
  if (lower.includes("plot") || lower.includes("land") || lower.includes("office") || lower.includes("shop") || lower.includes("showroom") || lower.includes("warehouse")) {
    return "Place";
  }
  return "Residence";
}
```

### 3.3 Coordinate Rounding
```typescript
function roundCoord(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100; // 2 decimal places ≈ 1 km
}
```

---

## 4. Validation Checklist

### Pre-Deployment Validation
- [ ] Run Google Rich Results Test on all page types
- [ ] Run Schema.org Validator on all page types
- [ ] Verify no `AggregateRating` or `Review` schemas present
- [ ] Verify no fabricated prices, availability, ratings
- [ ] Verify no private data (owner contacts, exact coordinates) in public schemas
- [ ] Verify all `@id` values are absolute URLs on canonical domain
- [ ] Verify `@graph` arrays have no duplicate `@type`+`@id` combinations
- [ ] Verify `sameAs` arrays only contain real, verified social profiles

### Test URLs for Validation
| Page Type | Example URL |
|---|---|
| Homepage | `https://nammabhoomi.in/` |
| Agency Storefront | `https://nammabhoomi.in/kaveri-homes` |
| Property Detail | `https://nammabhoomi.in/kaveri-homes/property/prop-123` |
| Guide Index | `https://nammabhoomi.in/guide` |
| Guide Article | `https://nammabhoomi.in/guide/khata-explained` |
| Feature Page | `https://nammabhoomi.in/features/property-management` |
| Properties Listing | `https://nammabhoomi.in/properties` |
| Locality Page | `https://nammabhoomi.in/properties/bengaluru` |

### Common Validation Errors to Avoid
| Error | Cause | Fix |
|---|---|---|
| "Missing required field `description`" | Agency/property description empty | Make description optional in schema; only include when present |
| "Invalid value for `geo.latitude`" | Coordinates not rounded or null | Use `roundCoord()` function; skip geo if null |
| "Duplicate `@id` in `@graph`" | Multiple schemas with same `@id` | Ensure unique `@id` per schema (append `#agency`, `#listing`, `#webpage`) |
| "Unescaped `<` in JSON-LD" | Raw HTML in schema values | Use `serializeJsonLd()` which escapes `<` → `\u003c` |
| "Invalid `sameAs` URL" | Non-HTTPS or malformed URL | Validate with `/^https?:\/\//i` before including |

---

## 5. Schema.org Version Compliance

| Schema Type | Schema.org Version | Notes |
|---|---|---|
| Organization | Latest | Standard |
| WebSite | Latest | Includes SearchAction |
| WebPage | Latest | Standard |
| RealEstateAgent | Latest | Extends LocalBusiness |
| RealEstateListing | Latest | Extends Listing |
| Article | Latest | Includes publisher |
| BreadcrumbList | Latest | Standard |
| FAQPage | Latest | Standard |
| Place / Residence / Apartment / SingleFamilyResidence | Latest | Hierarchy per schema.org |

---

## 6. Future Enhancements

### Planned Schema Additions
| Schema | Target Page | Purpose |
|---|---|---|
| `LocalBusiness` with `RealEstateAgent` subtype | Agency storefront | Enhanced local SEO |
| `Product` for property (alternative to `RealEstateListing`) | Property detail | Rich results for product-like listings |
| `HowTo` for guide articles | `/guide/[slug]` | Step-by-step rich results |
| `VideoObject` | Property detail (if video tours added) | Video rich results |
| `Event` | Property open houses | Event rich results |

### Conditional Schemas (when data available)
- `OpeningHoursSpecification` — When agency `working_hours` parsed
- `PriceSpecification` with `unitCode` — For rental properties (per month)
- `WarrantyPromise` — Not applicable (no warranties offered)

---

## 7. Testing Commands

```bash
# Run SEO unit tests (includes structured data validation)
npm test -- tests/lib/seo.test.ts

# Build and check for JSON-LD serialization errors
npm run build

# Manual validation: copy page source JSON-LD scripts into:
# - https://search.google.com/test/rich-results
# - https://validator.schema.org/
```