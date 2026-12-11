# NammaBhoomi — Structured Data (JSON-LD) Reference (`docs/seo-schema-reference.md`)

All JSON-LD is generated via `lib/seo/structured-data.ts` and serialized with `serializeJsonLd()` (escaping `<` as `\u003c`).

## 1. Schemas by Route

| Route | JSON-LD `@type`s | Notes & Truthfulness Guardrails |
| :--- | :--- | :--- |
| `/` (Homepage) | `Organization`, `WebSite`, `WebPage` | Includes `alternateName: "ನಮ್ಮ ಭೂಮಿ"`, `SearchAction` -> `/properties?q={search_term_string}`, `sameAs` emitted **only** when verified `https://` social env vars are configured. |
| `/[slug]` (Agency Storefront) | `BreadcrumbList`, `RealEstateAgent`, `WebPage` | Emits only published agency fields (`name`, `url`, `description`, `image`, `telephone`, `address`, `areaServed`). No fake ratings or reviews. |
| `/[slug]/property/[propertyId]` | `BreadcrumbList`, `RealEstateListing` (with `Offer` & `Apartment` / `SingleFamilyResidence` / `Place`) | Emits only actual non-empty `price`, `floorSize` (`FTK`), `numberOfRooms`, `numberOfBathroomsTotal`, rounded `GeoCoordinates`, `PostalAddress`, and `seller: RealEstateAgent`. Zero fabricated `AggregateRating` or reviews. |
| `/properties`, `/properties/buy`, `/properties/rent`, `/properties/lease`, `/properties/[city]` | `BreadcrumbList`, `WebPage` | Clean navigation hierarchy (`Home -> Properties -> Category/City`). |
| `/features`, `/features/[slug]` | `BreadcrumbList`, `WebPage`, `FAQPage` (when FAQs exist) | Mirrors visible on-page FAQ questions and answers verbatim. |
| `/faq` | `BreadcrumbList`, `WebPage`, `FAQPage` | Covers property discovery, agency OS, QR catalogues, safety, and DPDP privacy questions shown on the page. |
| `/guide` | `BreadcrumbList`, `WebPage` | Guide index schema. |
| `/guide/[slug]` | `BreadcrumbList`, `Article` | Uses `Organization` publisher (`NammaBhoomi`)—no fabricated human author names. |
| `/about`, `/contact` | `Organization`, `BreadcrumbList`, `WebPage` | Consistent entity identity and contact point. |

---

## 2. Validation Procedure
Before and after deployment, validate live rendered HTML using:
1. **Google Rich Results Test:** `https://search.google.com/test/rich-results`
2. **Schema Markup Validator:** `https://validator.schema.org/`
3. **Automated local validation:** `tests/lib/seo.test.ts` parses and verifies JSON-LD schema invariants on every test run.
