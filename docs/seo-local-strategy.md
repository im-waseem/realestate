# NammaBhoomi — Local Karnataka SEO Strategy (`docs/seo-local-strategy.md`)

## 1. Regional Rollout Strategy (Karnataka First -> All India)

Initial dedicated locality pages cover 9 priority Karnataka markets under `/properties/<city>`:
1. `/properties/bengaluru` — Bengaluru (Whitefield, Indiranagar, Yelahanka, Electronic City, Sarjapur Road, Hebbal)
2. `/properties/mysuru` — Mysuru (Vijayanagar, Gokulam, Saraswathipuram, Hebbal, Bogadi, Hunsur Road)
3. `/properties/kolar` — Kolar (Kolar Town, Narasapura, Vemagal, Malur, Mulbagal)
4. `/properties/bangarapet` — Bangarapet (Bangarapet Town, KGF, Robertsonpet, Kolar)
5. `/properties/tumakuru` — Tumakuru (Kyathsandra, Batawadi, Sira Road, Gubbi, Kunigal)
6. `/properties/mandya` — Mandya (Mandya City, Maddur, Srirangapatna, Pandavapura)
7. `/properties/hubballi-dharwad` — Hubballi-Dharwad (Vidyanagar, Keshwapur, Gokul Road, Sattur, Dharwad)
8. `/properties/mangaluru` — Mangaluru (Kadri, Bejai, Kankanady, Surathkal, Derebail)
9. `/properties/belagavi` — Belagavi (Tilakwadi, Hindwadi, Shahapur, Sadashiva Nagar, Udyambag)

### Anti-Thin-Page Policy
- Do **not** auto-generate hundreds of empty city/pin-code pages.
- Add new locality pages only when genuine inventory or substantive original locality guidance exists.
- Each locality page combines:
  - Unique market introduction & local highlights
  - Real customer-visible property listings filtered to that city
  - Interactive search & filter controls
  - Approved agency catalogues active in that city
  - Links to nearby Karnataka markets and `/guide`

---

## 2. Agency-Controlled Local Pages
- Public agency storefronts (`/<slug>`) display only agency-supplied city, service areas, office hours, approximate office map pin, and RERA number.
- `RERA Verified` badges are rendered **only** when `agency.rera_verified === true` (verified by platform admin), never solely because an agency typed a RERA number.

---

## 3. Google Business Profile (GBP) Guidance (Honest Eligibility Rules)
- **Never** create fake Google Business Profiles for cities where NammaBhoomi has no physical staffed office.
- **If NammaBhoomi has a real staffed office or eligible service-area business registration:**
  1. Verify exact legal business name (`NammaBhoomi`), primary category (`Software company` or `Real estate service` matching actual operations), official website (`https://nammabhoomi.in`), and genuine contact email/phone.
  2. Complete Google's official video/postcard/domain verification for that single genuine location.
  3. Do not stuff city names or keywords into the GBP business title.
- **For partner real estate agencies:** Each approved agency manages its own GBP independently and can link its GBP "Website" or "Catalogue" URL to `https://nammabhoomi.in/<agency-slug>`.
