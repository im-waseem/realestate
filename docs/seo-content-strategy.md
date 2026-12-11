# NammaBhoomi — Content Strategy for SEO & AI Visibility

**Date:** 11 December 2026  
**Domain:** `https://nammabhoomi.in`  
**Primary Market:** Karnataka, India (Expanding to All India)  
**Language:** English (en-IN), Kannada (kn-IN)  

---

## 1. Content Pillars

### Pillar 1: Real Estate Platform & Agency OS
**Target Audience:** Real estate agents, agency owners, brokers  
**Keywords:** real estate agency software, property management software, real estate CRM, agency operating system, brokerage software India  
**Pages:** `/features`, `/features/*`, `/register`

### Pillar 2: Public Property Discovery
**Target Audience:** Homebuyers, tenants, investors, NRIs  
**Keywords:** properties for sale Karnataka, properties for rent Bengaluru, buy flat Bangalore, rent house Mysuru, plots for sale Kolar  
**Pages:** `/properties`, `/properties/buy|rent|lease`, `/properties/[city]`, `/[agency-slug]`, `/[agency-slug]/property/[id]`

### Pillar 3: Karnataka Real Estate Education
**Target Audience:** First-time buyers, sellers, agents, legal professionals  
**Keywords:** Khata certificate Karnataka, encumbrance certificate online, RERA Karnataka, stamp duty calculator Bangalore, property registration process Karnataka, DC conversion land  
**Pages:** `/guide`, `/guide/[slug]` (21 articles)

### Pillar 4: Trust & Transparency
**Target Audience:** All visitors (buyers, tenants, agents, regulators)  
**Keywords:** NammaBhoomi verified agencies, property listing safety, real estate fraud prevention, direct agency contact  
**Pages:** `/about`, `/contact`, `/faq`, `/safety`, `/listing-policy`, `/privacy-policy`, `/terms-and-conditions`

---

## 2. Existing Content Inventory

### 2.1 Core Pages
| Page | Word Count | Last Updated | Content Quality |
|---|---|---|---|
| `/` (Homepage) | ~800 | 2026-12-11 | High — dual value prop, trust signals |
| `/properties` | ~500 | 2026-12-11 | Medium — functional, filter-focused |
| `/properties/buy` | ~300 | 2026-12-11 | Thin — relies on dynamic listings |
| `/properties/rent` | ~300 | 2026-12-11 | Thin — relies on dynamic listings |
| `/properties/lease` | ~300 | 2026-12-11 | Thin — relies on dynamic listings |
| `/properties/[city]` (×9) | ~400 each | 2026-11-29 | High — unique intros, local context |
| `/features` | ~400 | 2026-12-11 | High — clear feature overview |
| `/features/*` (×5) | ~800 each | 2026-12-11 | High — detailed, FAQs, workflows |
| `/register` | ~600 | 2026-12-11 | High — conversion-focused |
| `/guide` | ~500 | 2026-11-29 | High — curated index |
| `/guide/[slug]` (×21) | 1,500-3,000 | 2026-11-29 | High — authoritative, cited sources |
| Trust pages (×9) | 500-2,000 | 2026-12-08 | High — legal review note included |

### 2.2 Dynamic Content
| Type | Source | Indexable? |
|---|---|---|
| Agency storefronts | DB → approved, active agencies with content | Conditional |
| Property listings | DB → published, publicly_visible | Conditional |
| Property details | DB → public RPCs (no private data) | Conditional |
| Guide articles | `COMPONENT_REQUIREMENTS.md` (static) | Yes |

---

## 3. Content Gaps & Opportunities

### 3.1 High-Priority New Content (Q1 2027)

| Topic | Target Keywords | Format | Target Page |
|---|---|---|---|
| **What is NammaBhoomi?** | NammaBhoomi platform, NammaBhoomi real estate | Explainer (1,500 words) | `/what-is-nammabhoomi` or enhance `/about` |
| **How NammaBhoomi Helps Agencies** | agency software benefits, real estate CRM ROI | Use case guide (2,000 words) | `/features/agency-benefits` |
| **QR Property Sharing Guide** | QR code property marketing, digital property catalogue | Step-by-step (1,500 words) | Enhance `/features/qr-property-sharing` |
| **Property Buying Guide Karnataka** | how to buy property Karnataka, home buying process Bangalore | Comprehensive (3,000 words) | Enhance `/guide/how-to-buy` |
| **Property Renting Guide Karnataka** | how to rent property Bangalore, tenant rights Karnataka | Comprehensive (2,500 words) | New `/guide/renting-guide` |
| **RERA Awareness for Buyers** | RERA Karnataka buyer protection, RERA registered projects | Explainer (2,000 words) | Enhance `/guide/rera-karnataka` |
| **Home Loan & EMI Education** | home loan eligibility, EMI calculator guide, affordability | Educational (2,000 words) | Enhance `/features/real-estate-tools` |
| **Agency CRM Best Practices** | real estate lead management, CRM workflow for agents | Practical guide (2,000 words) | Enhance `/features/real-estate-crm` |

### 3.2 Medium-Priority Content (Q2 2027)

| Topic | Target Keywords | Format |
|---|---|---|
| **Stamp Duty & Registration Calculator Guide** | stamp duty calculator Karnataka, property registration charges Bangalore | Tool walkthrough |
| **Property Verification Checklist** | property document verification Bangalore, title check Karnataka | Downloadable checklist |
| **NRI Property Investment Guide** | NRI property purchase India, NRI home loan, FEMA regulations | Specialized guide |
| **Commercial Property Investment Karnataka** | commercial property Bangalore, office space rent, warehouse lease | Market guide |
| **Property Tax & Khata Transfer** | property tax Bangalore, khata transfer process, e-Khata mutation | Procedural guide |

### 3.3 Localization Content (Q3 2027+)
| Language | Priority Pages | Approach |
|---|---|---|
| **Kannada (kn-IN)** | Homepage, Guide articles, Trust pages, Property cards | Professional translation + cultural adaptation |
| **Hindi (hi-IN)** | Homepage, Guide articles, Trust pages | Professional translation |
| **Tamil (ta-IN)** | Guide articles (for Chennai expansion) | When expanding to Tamil Nadu |

---

## 4. Content Production Standards

### 4.1 Quality Checklist (Every Article)
- [ ] **Original research** — No copied content; cite primary sources (government portals, acts, notifications)
- [ ] **Author attribution** — Real name + credentials (or "NammaBhoomi Research Team" with review date)
- [ ] **Last updated date** — Only when content actually reviewed/updated
- [ ] **Primary keyword in title** — Front-loaded, natural
- [ ] **Primary keyword in H1** — Exact or close variant
- [ ] **Secondary keywords in H2/H3** — Natural distribution
- [ ] **Internal links** — 3-5 relevant internal links (guide ↔ properties ↔ features)
- [ ] **External citations** — Government portals, acts, official notifications
- [ ] **Schema markup** — Article schema with `dateModified`, publisher, author
- [ ] **Images** — Descriptive alt text, optimized sizes, relevant to content
- [ ] **Readability** — Short paragraphs, bullet points, tables for complex data
- [ ] **Disclaimer** — "Not legal advice; consult advocate" on legal/financial content

### 4.2 Content Types & Templates

#### Guide Article Template
```markdown
## [Number]. [Title]
<!-- slug: [slug] -->

**Quick Summary:** [2-3 sentence summary for featured snippets]

### What You Need to Know
- [Key point 1]
- [Key point 2]
- [Key point 3]

### [H2: Main Section]
[Content with bullet points, tables, examples]

#### [H3: Sub-section]
[Details]

### Practical Steps / Checklist
1. [Step 1]
2. [Step 2]

### Official Sources & References
- [Portal name](URL) — [What to find]
- [Act/Notification](URL) — [Relevant section]

### FAQ
**Q:** [Common question]  
**A:** [Concise answer]

---
*Last reviewed: [Date] by [Author/Team]*  
*Disclaimer: This is general information, not legal advice. Verify on official portals and consult a qualified property advocate before making decisions.*
```

#### Feature Page Template
- Hero: Problem → Solution → Benefit
- 3 Highlights (title + body)
- Workflow steps (numbered)
- FAQs (3-5)
- Related links (3-4)

#### Locality Page Template
- Unique intro (150-200 words, local knowledge)
- 3 Highlights with local context
- 6 Nearby areas (hyperlocal)
- 3 Nearby locality page links
- Real property count (dynamic)
- Agency links (dynamic)

---

## 5. AI Search Visibility Strategy

### 5.1 Current AI Visibility Score: 71/100 (Third-party estimate)

### 5.2 Optimization Tactics

| Tactic | Implementation | Pages |
|---|---|---|
| **Factual consistency** | Single source of truth for brand facts (name, tagline, mission) across all pages | All |
| **Structured data** | Complete JSON-LD for Organization, WebSite, Article, Product/Listing | All |
| **Entity clarity** | Explicit `alternateName` in Kannada, `areaServed`, `contactPoint` | Homepage, Agency |
| **Citation-worthy content** | Original guides with official source citations, unique data | `/guide/*` |
| **FAQ schema** | Real questions from users (support tickets, search queries) | `/faq`, `/features/*`, `/guide/*` |
| **Authoritative tone** | Expert-level depth, citations, disclaimers | `/guide/*` |
| **Freshness signals** | `dateModified` on guides when actually updated; `lastModified` in sitemap | `/guide/*`, sitemap |

### 5.3 What NOT to Do
- ❌ Mass-produce thin AI-generated content
- ❌ Fake "expert author" personas
- ❌ Keyword-stuffed "AI optimization" pages
- ❌ Claim special metadata guarantees inclusion in ChatGPT/Gemini/Perplexity
- ❌ Duplicate content across language versions without proper hreflang

### 5.4 Monitoring AI Visibility
- Track brand mentions in AI responses (manual spot-checks)
- Monitor Search Console for "AI Overview" impressions (when available)
- Track referral traffic from AI platforms (if detectable)
- Monitor branded search volume trends

---

## 6. Content Distribution & Promotion

### 6.1 Internal Linking Strategy
| From | To | Anchor Text Pattern |
|---|---|---|
| Homepage | `/properties` | "Explore Properties", "Browse Properties" |
| Homepage | `/features` | "Agency Software", "Agency Operating System" |
| Homepage | `/guide` | "Karnataka Property Guide" |
| Property detail | `/guide/[relevant]` | "Verify Khata", "Check RERA", "Stamp Duty" |
| Agency storefront | `/guide/[city]` | "Buying in [City]", "[City] Property Guide" |
| Feature pages | `/register` | "Register Your Agency", "Request Workspace" |
| Guide articles | `/properties/[city]` | "Properties in [City]" |
| Guide articles | `/features/real-estate-tools` | "EMI Calculator", "Stamp Duty Calculator" |

### 6.2 External Link Building (Legitimate)
| Channel | Target | Content Asset |
|---|---|---|
| Karnataka real estate associations | Industry bodies, RERA | Guide articles, market reports |
| Local business directories | Justdial, Sulekha, IndiaMART | Agency registration page |
| Educational institutions | Real estate courses, law colleges | Guide articles (Khata, RERA, registration) |
| Government portals | Kaveri, Bhoomi, e-Aasthi, RERA | "How to use" guides |
| Industry publications | MagicBricks, 99acres, Housing.com blogs | Expert commentary, data |
| Agent communities | WhatsApp groups, Facebook groups, forums | QR sharing, CRM workflow guides |

### 6.3 Social & Community
- **LinkedIn:** Agency success stories, feature launches, guide publications
- **Twitter/X:** Quick tips (Khata, RERA, stamp duty), market updates
- **YouTube:** Walkthrough videos for guide articles, feature demos
- **WhatsApp Business:** QR catalogue sharing, enquiry notifications

---

## 7. Content Maintenance Schedule

### 7.1 Weekly
- [ ] Review new property enquiries for content gap ideas
- [ ] Monitor Search Console for new query opportunities
- [ ] Check competitor content for gaps

### 7.2 Monthly
- [ ] Update guide articles with regulatory changes (RERA notifications, stamp duty revisions, portal updates)
- [ ] Refresh `dateModified` on actually updated articles
- [ ] Audit internal links for new pages
- [ ] Review top 20 landing pages for content freshness

### 7.3 Quarterly
- [ ] Full content audit: word count, readability, schema validity
- [ ] Keyword gap analysis vs. top 5 competitors
- [ ] Update locality pages with new market data
- [ ] Refresh feature pages with new screenshots/workflows
- [ ] Review and update legal pages (privacy, terms, DPDP compliance)

### 7.4 Annually
- [ ] Complete keyword research refresh
- [ ] Content strategy review and pivot
- [ ] Professional legal review of all guide articles
- [ ] Accessibility audit (WCAG 2.1 AA)
- [ ] Translation quality review (if multilingual)

---

## 8. Metrics & KPIs

### 8.1 Content Performance Metrics
| Metric | Target | Tool |
|---|---|---|
| Organic sessions (guide) | +20% QoQ | GA4 / Search Console |
| Guide article avg. time on page | > 3:00 | GA4 |
| Property detail page views | +15% QoQ | Internal analytics |
| Agency registration conversions | +10% QoQ | Internal analytics |
| Enquiry submissions | +15% QoQ | Internal analytics |
| Branded search volume | +25% YoY | Search Console / Ahrefs |
| Backlinks (quality) | +5 referring domains/month | Ahrefs / Semrush |

### 8.2 Content Quality Metrics
| Metric | Target |
|---|---|
| Pages with complete schema | 100% |
| Pages with `dateModified` (guides) | 100% |
| Pages with author attribution | 100% |
| Pages with internal links (≥3) | 90% |
| Pages with external citations (guides) | 100% |
| Thin content pages (< 300 words) | 0 (excl. dynamic) |

---

## 9. Editorial Governance

### 9.1 Roles
| Role | Responsibility |
|---|---|
| **Content Lead** | Strategy, calendar, quality gates, legal review coordination |
| **Subject Matter Expert** | Real estate law, Karnataka regulations, agent workflows |
| **Writer** | Drafting, research, citations, schema markup |
| **Editor** | Fact-check, readability, brand voice, SEO optimization |
| **Legal Reviewer** | Compliance (DPDP, RERA, consumer protection), disclaimers |
| **Developer** | Schema implementation, CMS integration, performance |

### 9.2 Approval Workflow
1. **Brief** → Content Lead approves topic, keywords, target page
2. **Draft** → Writer produces with citations
3. **Expert Review** → SME verifies accuracy
4. **Legal Review** → Legal approves disclaimers, compliance
5. **Edit** → Editor optimizes for SEO, readability, brand voice
6. **Publish** → Developer deploys with schema, sitemap update
7. **Monitor** → Content Lead tracks performance at 30/90 days

---

## 10. Resources & References

### 10.1 Primary Sources (Always Cite)
- **Kaveri Online** (kaveri.karnataka.gov.in) — Deed registration, EC, certified copies
- **Bhoomi** (bhoomi.karnataka.gov.in) — RTC, mutation, land records
- **e-Aasthi** (easthi.karnataka.gov.in) — e-Khata, property tax
- **e-Swathu** (eswathu.karnataka.gov.in) — Form 9/11, Gram Panchayat records
- **K-RERA** (rera.karnataka.gov.in) — Project/agent registration, complaints
- **Kaveri 2.0 / Dishaank** — Survey maps, geo-coordinates
- **Official Gazette Notifications** — Stamp duty, registration fees, rule changes
- **Acts:** Transfer of Property Act 1882, Registration Act 1908, Karnataka Stamp Act 1957, Karnataka Land Revenue Act 1964, Karnataka Land Reforms Act 1961, RERA 2016, Karnataka RERA Rules 2017

### 10.2 Tools
- **Content:** Notion/GitHub for editorial calendar, Markdown for articles
- **SEO:** Ahrefs/Semrush for keywords, Search Console for performance
- **Schema:** Schema.org validator, Google Rich Results Test
- **Readability:** Hemingway Editor, Grammarly
- **Translation:** Professional translators (not machine) for kn-IN/hi-IN

---

## 11. Appendix: Quick Reference — Content Types by Funnel Stage

| Funnel Stage | Content Types | Target Pages | Intent |
|---|---|---|---|
| **Awareness** | Guide articles, market reports, "What is" explainers | `/guide/*`, `/what-is-nammabhoomi` | Informational |
| **Consideration** | Feature pages, comparison guides, locality overviews | `/features/*`, `/properties/[city]`, `/features/real-estate-tools` | Commercial |
| **Decision** | Property listings, agency storefronts, registration page | `/[agency-slug]/property/[id]`, `/[agency-slug]`, `/register` | Transactional |
| **Retention/Advocacy** | CRM workflow guides, QR sharing tips, agent success stories | `/features/real-estate-crm`, `/features/qr-property-sharing`, blog | Loyalty |