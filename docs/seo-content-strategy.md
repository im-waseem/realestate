# NammaBhoomi — Content & AI/GEO Strategy (`docs/seo-content-strategy.md`)

## 1. Content Pillars

### A. Buying Property (Karnataka & India)
- First-time homebuyer guide in Karnataka (`/guide`)
- Documents to check before buying property (Sale Deed, Mother Deeds, EC, Tax Receipts, Khata)
- Understanding property area measurements (Carpet area, Built-up, Super built-up, Gunta, Cent, Acre)
- Questions to ask before purchasing a flat or plot

### B. Renting Property
- Rental agreement basics and duration considerations
- Things to inspect before renting a house or flat
- Security deposit, maintenance fees, and handover checklists

### C. Property Investment Basics
- Understanding rental yield and holding costs
- Residential versus commercial property considerations
- Understanding property valuation and guidance value vs market price

### D. Real Estate Agency Operations (Agency OS)
- How to manage property enquiries without lead leakage (`/features/real-estate-crm`)
- How to organize agency inventory cleanly (`/features/property-management`)
- How QR property catalogues replace stale brochures (`/features/qr-property-sharing`)
- Benefits of a branded real estate agency website (`/features/agency-website`)
- Tracking deals, commissions, and loan workflows (`/features/commission-management`)

### E. Karnataka-Specific Regulatory & Portal Guides
- Property buying process in Karnataka
- K-RERA awareness (when RERA applies and how to verify registration officially)
- Property registration overview (Kaveri Online) & Bhoomi RTC/Pahani / e-Swathu / e-Aasthi
- Stamp duty & registration fee estimation (clearly marked as estimates; confirm on official Kaveri calculator)
- Locality guides for Bengaluru, Mysuru, Kolar, Bangarapet, Tumakuru, Mandya, Hubballi-Dharwad, Mangaluru, Belagavi

---

## 2. Editorial & Compliance Rules

1. **No definitive legal or tax advice:** Every guide and calculator must carry a clear notice stating it is general information, not legal advice, and direct users to official government portals and a qualified property advocate.
2. **No unverified statutory figures:** Do not publish unverified fee schedules as binding; reference official portals (Kaveri Online, K-RERA, Bhoomi, BBMP/municipal e-Aasthi).
3. **No mass-generated thin AI articles:** Every published page must answer real user/agency intent with clear structure (`H1`, logical `H2`/`H3`, concise definitions, internal links, and next-step CTAs).
4. **Honest dates:** Display `Updated` dates only when content is actually reviewed or modified.

---

## 3. AI Search & GEO (Generative Engine Optimization) Clarity

To maximize clarity for both search engines and AI answer engines:
- Use consistent entity naming (`NammaBhoomi`, Kannada `ನಮ್ಮ ಭೂಮಿ`).
- Maintain explicit Q&A pairs on `/faq` and `/features/[slug]` answering core entity questions (*What is NammaBhoomi?*, *How does NammaBhoomi help real estate agencies?*, *How can an agency create its own property catalogue?*, *How can customers enquire about a property?*, *How does QR property sharing work?*).
- Pair visible answers with valid `Organization`, `WebSite`, `FAQPage`, `Article`, `RealEstateAgent`, and `RealEstateListing` JSON-LD without fabricating claims or relying on hidden metadata.

---

## 4. Karnataka Social & Local Content Templates

### Template 1: Property Highlight Post (Only Verified Public Listings)
- **Hook:** `[Configuration / Type] in [Locality, City]`
- **Facts (only real public fields):** Price/Rent, Area (`sq ft`), Key Specs (`Beds/Baths/Facing`), Approx. Neighbourhood
- **CTA:** `View full specifications & photos at https://nammabhoomi.in/<agency-slug>/property/<id>`

### Template 2: Locality Guide Carousel
- **Slide 1:** Buying or Renting in `[City]` — What to Check First
- **Slide 2:** Key Residential & Commercial Corridors (`[Nearby Areas]`)
- **Slide 3:** Document Checklist (EC, Khata/e-Swathu, K-RERA where applicable)
- **Slide 4:** Explore live agency listings at `https://nammabhoomi.in/properties/<city-slug>`

### Template 3: Agency Introduction Post
- **Headline:** `Meet [Agency Name] — Serving [City / Service Areas]`
- **Proof:** Genuine RERA number (mark "Verified" ONLY when `rera_verified === true`) + live QR storefront link `https://nammabhoomi.in/<agency-slug>`

### Template 4: Educational Video / Short Script
- **0–5s:** Common buyer/agent question (e.g., *Why carpet area differs from super built-up area*)
- **5–35s:** Plain-language breakdown using verified Karnataka guide points
- **35–45s:** Point viewers to `/guide` and `/features/real-estate-tools`
