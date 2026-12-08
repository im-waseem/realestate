# NammaBhoomi

A multi-tenant real estate marketplace, public agency catalog, and workspace platform built with **Next.js 16** (App Router, React 19, TypeScript, Tailwind CSS) and **Supabase** (Auth, PostgreSQL with Row-Level Security, and private Storage), plus an optional browser-only Demo Mode.

Requires **Node.js 22.13 or later**.

---

## Key Features

### Public Marketplace & Agency Discovery
- **Home & Property Search:** Featured marketplace showcase (`/`), filtered property discovery (`/properties`), and detailed property pages (`/properties/[id]`).
- **Public Agency Catalog & QR Pages:** Branded agency catalog pages (`/[slug]`, `/[slug]/property/[propertyId]`) and interactive QR enquiry capture (`/agency/[id]`).
- **Real Estate Guide & Trust Pages:** Editorial guides (`/guide`, `/guide/[slug]`) and compliance/help pages (`/about`, `/contact`, `/faq`, `/privacy-policy`, `/terms-and-conditions`, `/disclaimer`, `/listing-policy`, `/safety`, `/cookie-policy`).

### Agency Workspace (`/dashboard`)
- **Agency Overview:** Date-range filtered KPIs (Total Properties, New Enquiries, Active Deals, Commission Received), trend and lead pipeline visualizations, recent enquiries, activity timeline, and actionable insights powered by `public.realty_agency_overview_metrics`.
- **Properties & Imports (`/dashboard/properties`, `/dashboard/import`):** Create, edit, and publish listings with category-specific legal/land/RERA metadata, private owner contacts, PIN/nearby lookup (`/api/pincode/[pincode]`, `/api/property-nearby`), Excel import/export (`/api/import`, `/api/dashboard/export`), private photo uploads served through `/media/[name]`, and WhatsApp rental sharing.
- **Enquiries & Team (`/dashboard/leads/new`, `/invite/accept`):** Manage leads across pipeline stages (`new`, `contacted`, `visit` / `visit scheduled`, `negotiating`, `closed`, `lost`), assign enquiries to agents, and invite staff members.
- **Deals & Commissions:** Track `open`, `closed`, and `cancelled` property deals (`property_deals`) with deal values, commission percentages, and commission payments.
- **Service Providers & Tools (`/dashboard/services`, `/dashboard/tools`):** Private agency-scoped directory of local tradespeople gated by the `tools` feature flag.
- **Loans (`/dashboard/loans`, `/dashboard/home-loans`):** Feature-gated loan application workflow with per-agency product switches (`agency_loan_products`), privacy-first intake field controls (`agency_loan_field_settings`), and status history (`loan_lead_history`).

### Platform Admin (`/dashboard/admin/*`)
- **Agency Approvals & Feature Controls (`/dashboard/admin/agencies`):** Approve, reject, suspend, and manage agencies, verify RERA certificates, and toggle per-agency flags (`home_loans`, `loans`, `tools`, `real_estate_guide`).
- **Loan Operations & Settings (`/dashboard/admin/loans`, `/dashboard/admin/loan-settings`):** Review submitted loan leads, export CSV/Excel (`/dashboard/admin/loans/export`), and configure loan types, lenders, commission rules, and agency loan product switches.

---

## Roles, Visibility & Security

- **Visitor:** Browses public listings, agency catalogs, QR pages, and guides, and submits public enquiries.
- **Platform Admin (`super_admin`):** Full platform oversight across agencies, approvals, feature flags, and loan masters.
- **Agency Admin (`agency_admin`):** Full access to their approved agency's listings, enquiries, deals, team invites, business card settings, and office profile/map. Pending, rejected, or suspended agencies are blocked from workspace access.
- **Agent (`agent`):** Manages their agency's properties, enquiries, and enabled workflows without agency business-profile or staff-creation access.
- **Tenant Isolation & Storage:** PostgreSQL Row-Level Security (RLS) isolates every agency's workspace data. Property photos live in the private `property-photos` Supabase Storage bucket and are served through `/media/[name]` rather than exposed as public bucket URLs. Standard agencies are capped by database triggers at **30 properties**, **30 enquiries**, and **30 service providers**.

---

## Local Setup

### 1. Configure Environment Variables

Create `.env.local` (never commit this file):

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-or-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
NEXT_PUBLIC_DEMO_MODE=false

# Optional
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_BUSINESS_EMAIL=hello@nammabhoomi.com
ADMIN_NAME="Platform Admin"
ADMIN_EMAIL=admin@example.com
```

> **Security:** Never prefix `SUPABASE_SERVICE_ROLE_KEY` with `NEXT_PUBLIC_`. `lib/supabase/admin.ts` explicitly rejects `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY`.

### 2. Set Up Supabase PostgreSQL

Run SQL in the **Supabase SQL Editor** as `postgres`:

- **Fresh database:** Run [`sql/schema/postgres.sql`](sql/schema/postgres.sql) once. See [`sql/README.md`](sql/README.md) for full installation notes.
- **Existing database:** Apply the ordered upgrade scripts in [`sql/migrations/`](sql/migrations/).
- **Missing loan or assignment tables on an existing database:** If your database has core/property/deal tables but is missing `agency_loan_products`, `loan_types`, `loan_leads`, or `leads.assigned_to`, run [`sql/fixes/repair-loan-schema.sql`](sql/fixes/repair-loan-schema.sql) once.
- **Grant platform admin access:** Edit and run [`sql/provisioning/super-admin.postgres.sql`](sql/provisioning/super-admin.postgres.sql) or use `npm run setup:admin`.

Legacy `.sqlite.sql` files are not used by the Supabase deployment.

### 3. Install & Run

```sh
npm ci
npm run dev
```

#### Switching Between Demo Mode and Live Supabase

When `NEXT_PUBLIC_DEMO_MODE=true`, [`next.config.ts`](next.config.ts) clears `NEXT_PUBLIC_SUPABASE_*` variables at server startup, and Turbopack caches compile-time `NEXT_PUBLIC_*` values inside `.next`. Whenever you change `NEXT_PUBLIC_DEMO_MODE` or update Supabase keys in `.env.local`, stop the dev server, delete `.next`, and start it fresh:

- **macOS / Linux / Git Bash:**
  ```bash
  rm -rf .next && npm run dev
  ```
- **Windows PowerShell:**
  ```powershell
  Remove-Item -Recurse -Force .next -ErrorAction SilentlyContinue; npm run dev
  ```
- **Windows Command Prompt (CMD):**
  ```cmd
  (if exist .next rmdir /s /q .next) && npm run dev
  ```

---

## Demo Mode & Deployments

- **Browser-only Demo Mode:** Set `NEXT_PUBLIC_DEMO_MODE=true` (see [`.env.demo.example`](.env.demo.example) as a starting point) to run an isolated browser-local workspace seeded with sample data—no Supabase database variables required. Leave `NEXT_PUBLIC_DEMO_MODE=false` (or unset) for real Supabase deployments.
- **Vercel Deployment:** Follow [`DEPLOY.md`](DEPLOY.md) for environment variable hygiene, storage bucket verification, and post-deploy checks.

---

## Scripts & Verification

```sh
npm run dev         # Start Next.js development server
npm run build       # Create production build
npm run start       # Start production server
npm run lint        # Run ESLint
npm run test        # Run Vitest unit tests
npm run test:sql    # Run local PGlite RLS, isolation, and SQL migration tests
npm run test:smoke  # Run HTTP smoke checks (requires Supabase env config)
npm run setup:admin # Provision configured super-admin profile in Supabase
npm run setup:demo  # Seed fictional demo agencies/listings in a dev Supabase project
```

`npm run test:sql` runs locally inside PGlite with no network required. `npm run build` and `npm run test:smoke` require configured Supabase environment variables (unless `NEXT_PUBLIC_DEMO_MODE=true`).

---

## Additional Documentation

- [`sql/README.md`](sql/README.md) — Ordered database schema, migrations, provisioning, and seeds
- [`DEPLOY.md`](DEPLOY.md) — Vercel deployment and verification checklist
- [`docs/agency-overview-sql.md`](docs/agency-overview-sql.md) — Agency Overview RPC calculations, indexes, and tenant isolation
- [`docs/marketplace-setup.md`](docs/marketplace-setup.md) — Marketplace, map, and validation setup notes
- [`docs/dashboard-upgrade.md`](docs/dashboard-upgrade.md) — Dashboard architecture and upgrade details
- [`docs/product-requirements.md`](docs/product-requirements.md) — Product requirements reference
- [`docs/whatsapp-rent-sharing-requirements.md`](docs/whatsapp-rent-sharing-requirements.md) — WhatsApp rental sharing specification
