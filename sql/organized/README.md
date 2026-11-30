# Organized SQL Files

All SQL scripts for the Real Estate project have been consolidated into this single folder.
Files are grouped by purpose into numbered subfolders for logical execution order.

## Folder Structure

### `01-schema/` — Database Schema Definitions
| File | Database | Description |
|------|----------|-------------|
| `schema.sql` | SQLite | Local SQLite schema with tables, indexes, and triggers |
| `schema.postgres.sql` | PostgreSQL / Supabase | Full Supabase schema with RLS policies, functions, and triggers |

### `02-seeds/` — Demo / Seed Data
| File | Database | Description |
|------|----------|-------------|
| `demo-data.sql` | SQLite | Demo agencies, properties, leads, and activity |
| `demo-data.postgres.sql` | PostgreSQL / Supabase | Demo data for Supabase (run after schema.postgres.sql) |
| `seed-demo-properties-babywaseem786.postgres.sql` | PostgreSQL / Supabase | Optional demo listings for agency_admin `babywaseem786@gmail.com` |
| `seed-demo-whatsapp-rentals-babywaseem786.postgres.sql` | PostgreSQL / Supabase | Two published test rentals for that agency's WhatsApp drafts |

### `03-provisioning/` — Admin & Agency Provisioning
| File | Database | Description |
|------|----------|-------------|
| `provision-super-admin.postgres.sql` | PostgreSQL / Supabase | Creates a super_admin profile for a given auth email |
| `provision-demo-agency.postgres.sql` | PostgreSQL / Supabase | Sets up a demo agency and links an agency_admin auth user |

### `04-accounts/` — Account Management (mixed from `data/`)
| File | Database | Description |
|------|----------|-------------|
| `accounts-update.sql` | PostgreSQL / Supabase | Creates/updates admin and demo agency user accounts with scrypt password hashes |
| `accounts-update.sqlite.sql` | SQLite | SQLite equivalent of accounts-update.sql |

### `05-migrations/` — Schema Migrations (in date order)
All migration files must be applied sequentially by their filename prefix (YYYYMMDD_):

| # | File | Description |
|---|------|-------------|
| 1 | `20261101_dashboard_summary.sql` | Dashboard summary function + indexes |
| 2 | `20261102_marketplace_and_agency_map.sql` | Public property listing functions + agency update trigger |
| 3 | `20261103_service_provider_directory.sql` | Service providers table + RLS policies |
| 4 | `20261104_walk_in_enquiries.sql` | Walk-in enquiry support on leads table |
| 5 | `20261105_property_owner_contacts.sql` | Owner contact fields on properties table |
| 6 | `20261106_flexible_service_providers_and_lead_ids.sql` | Flexible service provider category + lead ID defaults |
| 7 | `20261107_agency_qr_enquiries.sql` | Public agency lookup + agency enquiry submission |
| 8 | `20261108_service_provider_crud_access.sql` | Reassert service provider CRUD RLS policies |
| 9 | `20261109_agency_qr_service_provider_rls.sql` | QR visitor agency access + service provider RLS |
| 10 | `20261110_agency_profile_details.sql` | Agency contact/profile detail fields |
| 11 | `20261111_property_featured.sql` | Featured listing flag on properties |
| 12 | `20261122_enquiry_assignment.sql` | Lead assignment + status check constraint |
| 13 | `20261123_team_invites_agency_logo.sql` | Profile is_active + agency logo_url |
| 14 | `20261124_agency_uploads_hardening.sql` | Updated_at timestamps + upload indexing + delete agency fix |
| 15 | `20261125_agency_feature_flags.sql` | Agency feature flags (home_loans, tools) |
| 16 | `20261126_home_loans.sql` | Loan leads and loan documents tables + RLS |
| 17 | `20261127_property_public_visibility.sql` | Public visibility control for properties + public service providers |
| 18 | `20261128_agency_enable_disable.sql` | Agency enable/disable status flag |
| 19 | `20261129_agency_record_limits.sql` | Maximum 30 properties, enquiries, and service providers per agency |
| 20 | `20261130_agency_loan_products.sql` | Agency-scoped loan categories |
| 21 | `20261204_privacy_first_loan_intake.sql` | Agency-controlled applicant fields, Indian PIN lookup fields, and disabled loan-document uploads |
| 22 | `20261205_sync_agency_loan_access.sql` | Synchronizes agency dashboard access with enabled loan types |
| 23 | `20261206_restore_loan_lead_read_grants.sql` | Restores authenticated read grants required by the loan RLS policies |
| 24 | `20261207_agency_private_property_catalog.sql` | Restricts listings and photos to the owning agency |
| 25 | `20261208_admin_loan_crud.sql` | Allows platform-admin deletion of loan applications |
| 26 | `20261209_whatsapp_rental_sharing.sql` | Rental fields, safe WhatsApp drafts, and test listings for two agencies |
| 27 | `20261210_real_estate_guide_feature.sql` | Per-agency enable/disable switch for the real estate guide link |
| 28 | `20261211_restore_agency_property_workspace_read.sql` | Restores authenticated reads for each approved agency's own property listings |
| 29 | `20261212_sumaira_property_workspace.sql` | Reasserts workspace property reads and seeds up to ten private demos for `babywaseem786@gmail.com` |
| 30 | `20261213_restore_upload_metadata_rls.sql` | Restores agency-scoped upload metadata RLS using the app's approved-agency status |
| 31 | `20261214_agency_qr_client_edits.sql` | Adds agency-configured QR enquiry edit windows and hashed six-digit access codes |
| 32 | `20261215_restore_approved_agency_qr.sql` | Restores QR lookup and enquiry submission for approved agencies |
| 33 | `20261216_repair_agency_approval_permissions.sql` | Restores main-admin agency approval and RERA update privileges |
| 34 | `20261217_scope_agency_directory.sql` | Limits agency-directory reads to the signed-in agency; main admin retains all |
| 35 | `20261218_scope_dashboard_summary_to_agency.sql` | Explicitly scopes dashboard inventory, enquiry, and team totals |
| 36 | `20261219_agency_business_cards.sql` | Adds editable agency business card headline and tagline |
| 37 | `20261220_agency_business_card_styles.sql` | Adds agency-specific business card colors and font styles |
| 38 | `20261221_public_agency_listing_catalog.sql` | Adds a public paginated listing catalog for one approved agency |
| 39 | `20261222_public_agency_listing_visibility.sql` | Restricts catalogs to approved public listings |
| 40 | `20261223_agency_catalog_filters.sql` | Adds search and property filters to shared agency catalogs |
| 41 | `20261224_publish_listings_to_agency_catalog.sql` | Automatically shows published sale/rent listings in public agency catalogs |
| 42 | `20261225_public_agency_property_detail.sql` | Adds editable property-detail fields and secure public agency detail pages |
| 43 | `20261226_agency_public_catalog_slug.sql` | Adds stable shareable catalog URLs for all agencies |

### `06-modules/` — Reusable Module Functions
| File | Description |
|------|-------------|
| `01-public-catalog.sql` | Agency-scoped property search + photo access check + public service providers |
| `02-public-enquiries.sql` | Public enquiry submission function |
| `03-agency-map.sql` | Agency update timestamp trigger |

## Execution Order (for a fresh PostgreSQL/Supabase setup)

1. `01-schema/schema.postgres.sql`
2. `03-provisioning/provision-super-admin.postgres.sql`
3. `03-provisioning/provision-demo-agency.postgres.sql`
4. `02-seeds/demo-data.postgres.sql`
5. `05-migrations/` — apply migration files in numeric order through `20261226_agency_public_catalog_slug.sql`
6. `06-modules/` — apply all 3 module files
7. `02-seeds/seed-demo-properties-babywaseem786.postgres.sql` (optional)

## Execution Order (for SQLite local development)

1. `01-schema/schema.sql`
2. `04-accounts/accounts-update.sqlite.sql`
3. `02-seeds/demo-data.sql`

## Notes

- SQLite files use `PRAGMA` directives and `TEXT`/`REAL`/`INTEGER` types.
- PostgreSQL/Supabase files use `TIMESTAMPTZ`, `UUID`, `JSONB`, RLS policies, and `gen_random_uuid()`.
- Do NOT store passwords in SQL files except the pre-hashed scrypt values already present in `accounts-update.*` files.
- All migration files are idempotent (safe to rerun) where possible.
