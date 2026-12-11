# NammaBhoomi — SEO Launch, Analytics & Backlink Checklist (`docs/seo-launch-checklist.md`)

## 1. Search Console & Webmaster Setup (Manual Operational Steps)

1. **Google Search Console (GSC):**
   - Add a **Domain property** for `nammabhoomi.in` and verify via DNS TXT record at your domain registrar.
   - Submit `https://nammabhoomi.in/sitemap.xml` under *Indexing -> Sitemaps*.
   - Run *URL Inspection* on:
     - `https://nammabhoomi.in/`
     - `https://nammabhoomi.in/properties`
     - `https://nammabhoomi.in/properties/buy`
     - `https://nammabhoomi.in/properties/bengaluru`
     - `https://nammabhoomi.in/features/real-estate-crm`
     - `https://nammabhoomi.in/guide`
     - Representative `/<agency-slug>` and `/<agency-slug>/property/<id>` URLs.
   - Monitor *Coverage / Pages* for any unexpected `noindex` or `404` spikes and review *Core Web Vitals* (Mobile & Desktop) + *Mobile Usability* reports after deployment.
2. **Bing Webmaster Tools:**
   - Import verified site from GSC or verify DNS, and submit `https://nammabhoomi.in/sitemap.xml`.
3. **Analytics & Conversion Tracking:**
   - Consent-aware Vercel Analytics is wired via `components/analytics-gate.tsx` (loads only when the visitor selects `Allow analytics`).
   - Do **not** claim Google Analytics 4 (GA4) tracking is live until a `G-XXXXXXXXXX` Measurement ID is configured, consent-gated, and verified in GA4 DebugView.
   - Recommended key conversion events to track once GA4 / event tracking is configured:
     - `agency_registration_submitted` (`/register`)
     - `public_property_enquiry_submitted` (`/<slug>/property/<id>`)
     - `agency_catalog_enquiry_submitted` (`/<slug>`)
     - `agency_catalog_visited` (`/<slug>`)
     - `qr_catalog_visited` (UTM / QR query parameter when present)
4. **Social Profile Configuration:**
   - Once official accounts exist, set real `https://` URLs in environment variables:
     - `NEXT_PUBLIC_INSTAGRAM_URL`
     - `NEXT_PUBLIC_FACEBOOK_URL`
     - `NEXT_PUBLIC_LINKEDIN_URL`
     - `NEXT_PUBLIC_YOUTUBE_URL`
     - `NEXT_PUBLIC_X_URL`
   - Never add placeholder URLs.

---

## 2. Backlink Audit & Off-Page Strategy

### Investigating Reported Suspicious Backlinks
Semrush flagged suspicious-looking referring domains / unrelated promotional anchors. Follow this verification workflow before taking action:
1. Open **Google Search Console -> Links -> Top linking sites / Top linking text** and cross-check with a trusted backlink index (e.g., Ahrefs / Semrush export).
2. Check **GSC -> Security & Manual Actions -> Manual actions** to confirm whether Google has issued any unnatural-links manual action.
3. Categorize referring domains:
   - Automated scraper / aggregator mirrors (common for new `.in` domains)
   - Irrelevant spam domains with unrelated commercial anchor text
   - Any paid or manipulative link placements (if any existed previously)
4. **Disavow Policy:** Do **not** upload a disavow file merely because an automated tool marks a domain "toxic". Google ignores most low-quality scraper links automatically. Use Google's Disavow Links tool **only** if there is a manual action or clear evidence of manipulative link building that cannot be removed by contacting site owners.

### Legitimate Karnataka & India Backlink Strategy
- Publish helpful, link-worthy Karnataka property guides (`/guide`) and calculators (`/features/real-estate-tools`).
- Partner with approved Karnataka real estate agencies who link to their live `https://nammabhoomi.in/<slug>` catalogue from their Google Business Profiles, WhatsApp Business bios, and visiting cards.
- Submit accurate listings to reputable Indian startup/SaaS and Karnataka business directories (never bulk-buy links, never use PBNs, never spam blog comments).
- Share genuine agency workflow case studies and local market insights with regional property/tech publications once real agency outcomes are documented.

---

## 3. PageSpeed Insights & Lighthouse Verification
After deploying to production (`https://nammabhoomi.in`):
- Run PageSpeed Insights (`https://pagespeed.web.dev/`) on Mobile and Desktop for `/`, `/properties`, `/<slug>`, `/<slug>/property/<id>`, and `/guide`.
- Confirm field/lab metrics meet targets:
  - **LCP** <= 2.5s
  - **INP** <= 200ms
  - **CLS** <= 0.1
- Verify mobile tap targets, font legibility, and zero horizontal overflow on real Android devices / Chrome DevTools Mobile throttling.
