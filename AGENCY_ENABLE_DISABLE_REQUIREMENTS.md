# Codex Instructions — Add the Karnataka Real Estate Guide + Agency On/Off Switch

Paste everything below into Codex. Content source: `karnataka-real-estate-guide.md` (attach it or put it in the repo first).

---

## Context
Project: https://realestatewaseem.vercel.app/ (deployed on Vercel). Inspect the repo first to confirm the stack (assumed Next.js + Supabase) and reuse existing components, styling, auth and admin patterns. Do not rewrite unrelated parts.

## Goal
1. Add a public **Learn / Guide** section that teaches people about Karnataka real estate and the government portals.
2. Let the admin **edit** that content without redeploying.
3. Add an admin switch to **enable or disable the Agency feature**, both globally and per agency.

---

## Part 1 — Public guide section

**Routes**
- `/learn` — index with search, category filter, and cards for each article.
- `/learn/[slug]` — article page with table of contents, "Last verified" date, related articles, and the disclaimer banner.
- `/learn/portals` — portal directory (cards: name, what it is for, official link, "when to use").
- `/learn/calculator` — stamp duty and registration calculator (see below).

**Content import**
- Split `karnataka-real-estate-guide.md` on `## ` headings. The slug is in the `<!-- slug: ... -->` comment under each heading.
- Seed the articles into the database (or `/content/guide/*.md` if the project has no database for content). Render markdown with tables, and keep headings linkable.
- Categories: Basics, Records & Khata, Approvals (CC/OC/DC), Buying, Selling, Costs, RERA, Agents, Glossary & FAQ.
- Show a **disclaimer banner** on every article: "General information, not legal advice. Verify on official portals and consult an advocate."
- Each article has: `title`, `slug`, `category`, `body_md`, `last_verified_at`, `is_published`, `sort_order`, `official_links` (array).
- Add SEO: unique title and description per article, canonical URL, `sitemap.xml` entries, FAQ schema on the FAQ page.
- Mobile first. Fast. No client-side-only rendering for article text.

**Portal directory data** (seed from section 9 of the guide). Fields: `name`, `url`, `purpose`, `use_when`, `steps_md`, `is_active`. Links must open in a new tab with `rel="noopener noreferrer"`. Display a notice: "Always open portals from the official address."

**Calculator**
- Inputs: property value, guidance value (optional), city type (urban / other), deed type.
- Uses the **higher** of property value and guidance value.
- Reads rates from a settings table, never hard-coded, so the admin can update them:
  - stamp duty slabs: below ₹20 lakh = 2%, ₹20–45 lakh = 3%, above ₹45 lakh = 5% (slab applies to whole value)
  - cess = 10% of stamp duty
  - surcharge (urban) = 2% of stamp duty
  - registration fee = 2% of value
- Shows a line-by-line breakdown and the total.
- Shows "Estimate only. Confirm on the Kaveri calculator before paying."
- Test cases: ₹15L → ₹63,600; ₹30L → ₹1,60,800; ₹50L → ₹3,80,000; ₹75L → ₹5,70,000; ₹1Cr → ₹7,60,000.

---

## Part 2 — Admin: edit content

Under the existing admin area (add `/admin/learn`):
- List, search, create, edit, delete, reorder articles.
- Markdown editor with live preview.
- Toggle **Published / Draft** per article.
- Set `last_verified_at` with a "Mark as verified today" button.
- Manage portal directory entries.
- Manage calculator rates (`/admin/learn/rates`) with an audit log (who changed what and when).
- Only authenticated admins can access. Enforce this on the server and in database rules, not only in the UI.

---

## Part 3 — Agency enable / disable

**Global switch**
- Create a `site_settings` record (key/value) with `agency_enabled` (boolean, default `true`).
- Admin page `/admin/settings` with a toggle and a confirmation dialog.
- When **off**:
  - Hide the Agency link from navigation and footer.
  - Hide agency directory, agency profile pages, agency sign-up and agency login.
  - Hide agent contact details and "listed by agency" labels on property pages.
  - Agency routes return 404, and agency API routes return 403.
  - Do **not** delete any agency data.
- When **on**, everything returns as before.
- Cache carefully: after the admin toggles, public pages must reflect the change within a minute (use revalidation).

**Per-agency switch**
- Add `is_active` (boolean, default `true`) to the agencies table, plus `disabled_reason` and `disabled_at`.
- Admin list at `/admin/agencies` with an enable/disable toggle on each row, a bulk action, and a filter for active/disabled.
- When an agency is **disabled**:
  - Its listings and profile are hidden from public pages.
  - Its users cannot log in to the agency dashboard and see a clear message.
  - Data is kept and can be restored by re-enabling.
- Log every change in an audit table.

**Agency compliance fields** (from section 18 of the guide)
- `rera_agent_number`, `rera_valid_until`, `rera_verified` (admin tick).
- Show the RERA number and a link to the K-RERA record on the agency profile.
- Optional rule: an agency without a verified RERA number cannot publish listings.
- Admin warning list: agencies whose RERA registration expires in the next 60 days.

---

## Security and quality
- Server-side authorization on every admin route and API.
- Row-level security (if using Supabase): public read for published articles only; writes for admins only.
- Sanitize markdown output to prevent XSS.
- Do not expose service keys in client code.
- Add tests for the calculator, the feature flag, and the admin permission checks.
- Keep the code in small, reviewable commits. Run lint and build before finishing.

## Done when
- [ ] `/learn`, `/learn/[slug]`, `/learn/portals`, `/learn/calculator` work and look right on mobile.
- [ ] All 21 articles are seeded and editable in admin.
- [ ] Admin can change rates and the calculator updates without a redeploy.
- [ ] Turning `agency_enabled` off hides all agency pages and APIs; turning it on restores them.
- [ ] Disabling one agency hides only that agency.
- [ ] Tests pass and `next build` succeeds.

## Report back with
A short summary of the files changed, the database migrations to run, and anything you assumed because the repo did not make it clear.