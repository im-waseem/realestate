# NammaBhoomi — SEO Keyword-to-Page Mapping

**Date:** 11 December 2026  
**Domain:** `https://nammabhoomi.in`  
**Primary Market:** Karnataka, India  
**Language:** English (en-IN), Kannada (kn-IN)  

---

## 1. Keyword Strategy Overview

### Primary Keyword Themes
| Theme | Primary Keywords | Search Intent | Target Pages |
|---|---|---|---|
| **Real Estate Platform** | real estate platform, property discovery platform, real estate marketplace | Informational, Navigational | `/` (Homepage) |
| **Agency Software** | real estate agency software, real estate CRM, property management software, agency operating system | Informational, Commercial | `/features`, `/features/*` |
| **Property Listings** | properties for sale, properties for rent, properties for lease, buy property, rent property | Transactional, Commercial | `/properties`, `/properties/buy`, `/properties/rent`, `/properties/lease` |
| **Local Properties** | properties in [city], flats in [city], houses in [city], plots in [city] | Transactional, Local | `/properties/[city]` (9 Karnataka cities) |
| **Agency Catalogues** | [agency name] properties, [agency name] listings, real estate agency [city] | Navigational, Commercial | `/[agency-slug]` |
| **Property Details** | [property title], [BHK] [type] for [sale/rent] in [locality] | Transactional | `/[agency-slug]/property/[propertyId]` |
| **Karnataka Guides** | Khata certificate, encumbrance certificate Karnataka, RERA Karnataka, stamp duty Karnataka, property registration Karnataka | Informational | `/guide`, `/guide/[slug]` |

### Brand Keywords
- NammaBhoomi
- ನಮ್ಮ ಭೂಮಿ (Kannada)
- NammaBhoomi real estate
- NammaBhoomi agency software

---

## 2. Page-to-Keyword Mapping

### Homepage (`/`)
| Primary Keywords | Secondary Keywords | Content Focus |
|---|---|---|
| real estate platform | property discovery | Platform positioning + agency OS |
| real estate agency software | agency operating system | Dual value proposition |
| Karnataka real estate | Bengaluru properties | Geographic focus |

**Title:** `NammaBhoomi | Real Estate Platform & Agency Software` (52 chars)  
**H1:** `FIND YOUR PLACE. OWN YOUR FUTURE.`  
**H2:** `Discover Properties and Manage Your Real Estate Agency in One Platform`  
**Meta Description:** `Discover properties across Karnataka and explore agency catalogues. Manage real estate listings, customer enquiries and your agency workspace.` (145 chars)

### Public Property Discovery (`/properties`)
| Primary Keywords | Secondary Keywords | Content Focus |
|---|---|---|
| properties for sale in Karnataka | properties for rent in Karnataka | Aggregated listings |
| buy property Karnataka | rent property Karnataka | Intent-based filtering |
| property listings Karnataka | real estate listings Bangalore | Discovery |

**Title:** `Properties for Sale and Rent in Karnataka | NammaBhoomi`  
**H1:** `Discover properties across Karnataka.`  
**Meta Description:** `Discover customer-visible properties for sale, rent, and lease across Karnataka. Filter by city, property type, bedrooms, and budget, and enquire directly with listing agencies.`

### Intent-Specific Discovery Pages
| Page | Primary Keywords | Title Template |
|---|---|---|
| `/properties/buy` | properties for sale Karnataka, buy house Karnataka, buy apartment Bangalore | `Properties for Sale in Karnataka | NammaBhoomi` |
| `/properties/rent` | properties for rent Karnataka, rent house Bangalore, rent apartment Karnataka | `Properties for Rent in Karnataka | NammaBhoomi` |
| `/properties/lease` | lease properties Karnataka, commercial lease Bangalore | `Properties for Lease in Karnataka | NammaBhoomi` |

### Karnataka Locality Pages (`/properties/[city]`)
| City (Slug) | Primary Keywords | Title |
|---|---|---|
| bengaluru | properties in Bengaluru, flats in Bengaluru, houses in Bangalore, Bengaluru real estate | `Properties in Bengaluru | Houses, Flats & Plots` |
| mysuru | properties in Mysuru, houses in Mysore, Mysuru real estate | `Properties in Mysuru | Homes, Plots & Commercial` |
| kolar | properties in Kolar, plots in Kolar, land for sale Kolar | `Properties in Kolar | Plots, Land & Homes` |
| bangarapet | properties in Bangarapet, houses in Bangarapet, Bangarapet real estate | `Properties in Bangarapet | Residential & Plots` |
| tumakuru | properties in Tumakuru, houses in Tumkur, Tumakuru real estate | `Properties in Tumakuru | Homes, Plots & Commercial` |
| mandya | properties in Mandya, plots in Mandya, land for sale Mandya | `Properties in Mandya | Houses, Plots & Land` |
| hubballi-dharwad | properties in Hubballi-Dharwad, houses in Hubli, Hubballi real estate | `Properties in Hubballi-Dharwad | Homes & Plots` |
| mangaluru | properties in Mangaluru, flats in Mangalore, Mangaluru real estate | `Properties in Mangaluru | Flats, Villas & Commercial` |
| belagavi | properties in Belagavi, houses in Belgaum, Belagavi real estate | `Properties in Belagavi | Houses, Plots & Commercial` |

**Each locality page includes:**
- Unique intro paragraph (150-200 words)
- 3 highlight bullets with local context
- 6 nearby areas with links
- 3 nearby locality page links
- Real property filtering via `cityQueryTerms`

### Agency Storefronts (`/[agency-slug]`)
| Dynamic Keywords | Template |
|---|---|
| [Agency Name] properties | `[Agency Name] | Properties in [City]` |
| [Agency Name] listings | `[Agency Name] | Property Listings` |
| real estate agency [City] | `[Agency Name] | Properties in [City, State]` |

**Meta Description Template:**
```
Explore customer-visible properties from [Agency Name][ in [City]]. View specifications, photos, and contact the agency directly on NammaBhoomi.
```
**Thin agency protection:** `noindex, follow` if 0 listings AND empty description; excluded from sitemap.

### Property Detail Pages (`/[agency-slug]/property/[propertyId]`)
| Dynamic Keywords | Template |
|---|---|
| [BHK] [Type] for [Sale/Rent] in [Locality] | `[BHK] [Type] for [Sale/Rent] in [Locality, City] | NammaBhoomi` |
| [Type] for [Sale/Rent] in [Locality] | `[Type] for [Sale/Rent] in [Locality, City] | NammaBhoomi` |

**Example:** `2 BHK Apartment for Sale in Whitefield, Bengaluru | NammaBhoomi`

**Meta Description Template:**
```
Explore this [BHK] [type] for [sale/rent][ in [Locality, City]][ ([area] sq ft)]. View property details and photos, and contact [Agency Name] directly.
```

### Feature Pages (`/features/[slug]`)
| Slug | Primary Keywords | Meta Title | Meta Description |
|---|---|---|---|
| property-management | property management software, real estate inventory management, property listing software | Property Management Software for Real Estate Agents | Organize sale, rent, and lease listings with structured area specs, Karnataka compliance fields, photos, and map coordinates in one isolated agency workspace. |
| real-estate-crm | real estate CRM, real estate lead management, property enquiry management | Real Estate CRM & Lead Management Software India | Capture website, QR catalogue, walk-in, and phone enquiries in one agency CRM pipeline with agent assignment, stage tracking, and privacy controls. |
| agency-website | real estate agency website, agency website builder, property catalogue website | Real Estate Agency Website Builder & Public Catalogue | Launch a clean, mobile-friendly branded property catalogue at your own NammaBhoomi slug with search filters, map view, and direct WhatsApp and form enquiries. |
| qr-property-sharing | QR property sharing, QR code real estate, property catalogue QR | QR Property Catalogue Sharing for Real Estate Agencies | Generate scannable QR codes for your agency storefront and share live property specs via WhatsApp or print signage without stale PDF brochures. |
| commission-management | real estate commission software, deal management real estate, brokerage commission tracking | Real Estate Deal & Commission Management Software | Track property deals, earned and pending agency commissions, team performance, and optional home-loan referral workflows inside NammaBhoomi. |
| real-estate-tools | real estate calculators, EMI calculator, stamp duty calculator, rental yield calculator | Real Estate EMI, Stamp Duty & Area Calculators India | Access EMI, home-loan affordability, Karnataka stamp duty estimates, rental yield, property comparison, and area conversion tools alongside plain-language Karnataka guides. |

### Karnataka Real Estate Guide (`/guide/[slug]`)
| Article Slug | Primary Keywords | Search Intent |
|---|---|---|
| what-is-real-estate | what is real estate, real estate meaning, real estate definition | Informational |
| property-types-and-area-terms | carpet area vs built-up area, super built-up area meaning, UDS real estate, guidance value Karnataka | Informational |
| laws-and-authorities | Karnataka real estate laws, Transfer of Property Act, RERA Karnataka, Stamp Act Karnataka | Informational |
| land-records-explained | RTC Karnataka, mutation register, encumbrance certificate, survey number, Tippani | Informational |
| khata-explained | A Khata vs B Khata, e-Khata Karnataka, Form 9 11 Karnataka, e-Aasthi, e-Swathu | Informational |
| cc-oc-dc-explained | commencement certificate, occupancy certificate, completion certificate, DC conversion Karnataka | Informational |
| land-conversion | DC conversion Karnataka, land conversion Karnataka, Section 95 Karnataka Land Revenue Act | Informational |
| buying-agricultural-land | buying agricultural land Karnataka, Karnataka Land Reforms Act, agricultural land purchase | Informational |
| portal-search-playbook | Kaveri online search, Bhoomi RTC online, e-Aasthi search, EC search Karnataka | Informational |
| documents-checklist | property documents checklist Karnataka, sale deed documents, mother deed, chain of title | Informational |
| how-to-buy | how to buy property Karnataka, property purchase process, buying flat Bangalore steps | Informational |
| how-to-sell | how to sell property Karnataka, property sale process, selling flat Bangalore | Informational |
| costs-and-stamp-duty | stamp duty Karnataka, registration charges Karnataka, guidance value calculator, property tax Bangalore | Informational |
| after-registration | khata transfer Karnataka, mutation after registration, property registration process | Informational |
| rera-karnataka | K-RERA, RERA Karnataka, RERA registered projects, RERA agent registration | Informational |
| red-flags | property fraud Karnataka, real estate scams Bangalore, fake property documents, advance payment fraud | Informational |
| special-cases | NRI property purchase India, inheritance property Karnataka, GPA property sale, gift deed Karnataka | Informational |
| agency-guide | real estate agent registration Karnataka, RERA agent registration, property broker license | Informational |
| glossary | real estate terms Kannada, Khata meaning, RTC meaning, EC meaning, mutation meaning | Informational |
| faq | property FAQ Karnataka, real estate questions Bangalore, buying property questions | Informational |
| verification-notes | property verification Karnataka, document verification Bangalore, title verification process | Informational |

### Trust & Governance Pages
| Page | Primary Keywords | Purpose |
|---|---|---|
| `/about` | NammaBhoomi about, NammaBhoomi company, real estate platform India | Brand credibility |
| `/contact` | NammaBhoomi contact, NammaBhoomi support, real estate platform contact | Conversion, trust |
| `/faq` | NammaBhoomi FAQ, how NammaBhoomi works, agency workspace FAQ | Support, trust |
| `/safety` | property listing safety, report fake listing, real estate fraud reporting | Trust, compliance |
| `/listing-policy` | listing policy, property listing rules, agency publishing policy | Transparency |
| `/privacy-policy` | privacy policy, data protection, DPDP Act compliance | Legal, trust |
| `/terms-and-conditions` | terms of service, terms and conditions, user agreement | Legal |
| `/disclaimer` | disclaimer, legal disclaimer, not legal advice | Legal |
| `/cookie-policy` | cookie policy, analytics consent, privacy choices | Legal, compliance |

---

## 3. Keyword Usage Rules

### Do's
- Use primary keyword in **title tag** (front-loaded)
- Use primary keyword in **H1** (naturally)
- Use secondary keywords in **H2/H3** and body content
- Include location modifiers (Karnataka, Bengaluru, city names) where relevant
- Use schema.org structured data to reinforce entities
- Write for humans first; keywords should flow naturally

### Don'ts
- **No keyword stuffing** — max 1-2% keyword density
- **No duplicate H1s** across pages
- **No identical meta descriptions** across pages
- **No invented keywords** — only target terms with actual search volume
- **No hidden text** or cloaking

### Kannada Keywords (for future kn-IN pages)
| English | Kannada | Transliteration |
|---|---|---|
| Property | ವಾಸ್ತುವಸ್ತು | vastuvastu |
| House | ಮನೆ | mane |
| Plot | ಸೈಟ್ | site |
| Rent | ಬಾಡಿಗೆ | badige |
| Buy | ಖರೀದಿ | khareedi |
| Agency | ഏಜೆನ್ಸಿ | agency |
| Guide | ಮಾರ್ಗದರ್ಶಿ | margadarshi |

---

## 4. Content Gap Analysis

### High-Priority Gaps to Fill
1. **"What is NammaBhoomi?"** — Brand awareness page (new `/what-is-nammabhoomi` or enhance `/about`)
2. **"How NammaBhoomi helps agencies"** — Use case page for agency prospects
3. **"QR property sharing guide"** — Step-by-step for agents (extend `/features/qr-property-sharing`)
4. **"Property buying guide Karnataka"** — Consolidated buyer journey (extend `/guide/how-to-buy`)
5. **"Property renting guide Karnataka"** — Tenant-focused guide (new article)
6. **"RERA awareness for buyers"** — Simplified RERA explanation (extend `/guide/rera-karnataka`)
7. **"Home loan EMI calculator guide"** — How to use the calculator (extend `/features/real-estate-tools`)
8. **"Agency CRM best practices"** — For agency admins (extend `/features/real-estate-crm`)

### Local Long-Tail Opportunities
| Keyword Pattern | Example | Target Page |
|---|---|---|
| `[BHK] flat for sale in [locality]` | 2 BHK flat for sale in Whitefield | Property detail (dynamic) |
| `[type] for rent in [locality]` | Villa for rent in Indiranagar | Property detail (dynamic) |
| `properties near [landmark]` | properties near Whitefield metro | Locality page + filters |
| `[city] RERA registered projects` | Bengaluru RERA registered projects | Guide article + filters |

---

## 5. Tracking & Measurement

### Target Rankings (6-month horizon)
| Keyword | Current Est. Position | Target Position | Target Page |
|---|---|---|---|
| NammaBhoomi | #1 (brand) | #1 | `/` |
| real estate platform Karnataka | Not ranked | Top 10 | `/` |
| real estate agency software India | Not ranked | Top 20 | `/features` |
| properties for sale Bengaluru | Not ranked | Top 20 | `/properties/bengaluru` |
| properties for rent Bengaluru | Not ranked | Top 20 | `/properties/bengaluru` |
| Khata certificate Karnataka | Not ranked | Top 10 | `/guide/khata-explained` |
| RERA Karnataka | Not ranked | Top 10 | `/guide/rera-karnataka` |
| stamp duty calculator Karnataka | Not ranked | Top 10 | `/features/real-estate-tools` |

### KPIs to Monitor
- **Organic sessions** (Google Analytics / Search Console)
- **Keyword rankings** (Ahrefs/Semrush/Google Search Console)
- **Click-through rate** from SERP (Search Console)
- **Property detail page views** (internal analytics)
- **Agency registration conversions** (internal analytics)
- **Enquiry submissions** (internal analytics)

---

## 6. Maintenance Schedule

| Frequency | Task |
|---|---|
| Weekly | Check Search Console for indexing errors, manual actions |
| Monthly | Review keyword rankings for top 50 target terms |
| Monthly | Update guide articles with latest regulation changes |
| Quarterly | Audit meta titles/descriptions for new pages |
| Quarterly | Review competitor keyword gaps |
| Annually | Full keyword research refresh |