# SQL installation and migration

Run SQL using the Supabase SQL editor as `postgres`. Never put service-role keys
inside SQL or commit them. These files do not create Auth passwords.

## Folder layout

- `schema/`: canonical PostgreSQL and SQLite schemas.
- `migrations/`: ordered upgrades for existing Supabase projects.
- `modules/`: feature SQL modules for review; prefer the combined migrations.
- `seeds/`: optional local or Supabase sample data.
- `provisioning/`: one-time Supabase profile and agency setup.
- `fixes/`: targeted repair scripts for existing databases.

## New database

Run **`schema/postgres.sql`** once. This is the complete, current PostgreSQL
schema: agency roles, private workspaces, storage, summaries, agency-scoped
property catalogues, public agency QR enquiries, office-map updates, and agency caps of 30 properties,
30 enquiries, and 30 service providers. No other migration is needed afterward.

To add sample listings to the agency attached to `babywaseem786@gmail.com`,
run `seeds/demo-properties-babywaseem786.postgres.sql` after that Auth user has
an `agency_admin` profile. The six Bengaluru examples are marked `pending` and
use placeholder descriptions and local sample photos; review and replace their
details before publishing.

To test WhatsApp rental drafts for that agency, apply
`migrations/20261209_whatsapp_rental_sharing.sql`, then run
`seeds/whatsapp-rentals-babywaseem786.postgres.sql` in the Supabase SQL
Editor as `postgres`. It creates two published demo rentals with no owner
contacts. This seed is for Baby Waseem Agency; a different signed-in agency will
not see those rows.

For an existing Auth account, optionally edit the email in
`provisioning/super-admin.postgres.sql` and run it to grant platform-admin access.
Demo data is optional and belongs in a test project, not your production data.

For a single test agency login, run `provisioning/demo-agency.postgres.sql`. It
creates the approved `Demo Agency One` workspace. If `demoagency1@gmail.com` is
not in Auth yet, it prints a notice; create or invite the user in Supabase Auth,
then rerun the SQL to grant agency-admin access. Set the password in Supabase
Auth; the SQL file does not contain or change passwords.

Each agency admin and staff member signs in with their own Supabase Auth email
and password. The matching `profiles.id` is the Auth user ID, and
`profiles.agency_id` assigns that account to exactly one agency workspace. Do
not put passwords in SQL or share one login across agencies. Agency QR links
show a limited contact card for that active agency without requiring a client
login; submitted enquiries are routed to that same agency and are not publicly
readable.

## Existing database

Apply these in order (skip a migration already applied):

1. `migrations/20261101_dashboard_summary.sql`
2. **`migrations/20261102_marketplace_and_agency_map.sql`**
3. `migrations/20261103_service_provider_directory.sql`
4. `migrations/20261104_walk_in_enquiries.sql`
5. `migrations/20261105_property_owner_contacts.sql`
6. `migrations/20261106_flexible_service_providers_and_lead_ids.sql`
7. `migrations/20261107_agency_qr_enquiries.sql`
8. `migrations/20261108_service_provider_crud_access.sql`
9. `migrations/20261109_agency_qr_service_provider_rls.sql`
10. `migrations/20261110_agency_profile_details.sql`
11. `migrations/20261111_property_featured.sql`
12. `migrations/20261122_enquiry_assignment.sql`
13. `migrations/20261123_team_invites_agency_logo.sql`
14. `migrations/20261124_agency_uploads_hardening.sql`
15. `migrations/20261125_agency_feature_flags.sql`
16. `migrations/20261126_home_loans.sql`
17. `migrations/20261127_property_public_visibility.sql`

Adds approval-controlled public visibility for property listings and public service providers. Apply after the home-loans migration.

18. `migrations/20261128_agency_enable_disable.sql`

Adds the agency enable/disable flag and synchronizes it with existing agency statuses. Apply after the public-visibility migration.
19. `migrations/20261129_agency_record_limits.sql`
20. **`migrations/20261130_agency_loan_products.sql`**

The loan-products migration adds Personal, Business, Home, LAP, and Education
loan switches per agency, enables only Home Loan by default where the earlier
home-loans feature was already enabled, and keeps new agency product switches
off until the platform admin enables them. It also adds the database guard for
disabled products. Apply it before using the updated loan dashboard.

21. `migrations/20261201_agencies_approval_rera_features.sql`

The approval migration changes legacy `active` agency statuses to `approved`,
adds approval and RERA metadata, and creates the private 5 MB certificate bucket.
Apply it after the loan-products migration.

22. `migrations/20261202_loan_masters.sql`

Adds editable loan types and lenders plus platform-only commission rules. Agency
accounts can select active loan types and active lenders through RLS, while
commission rules remain unreadable to agency roles. Apply after the agency
approval migration.

23. `migrations/20261203_loan_leads.sql`

Adds the feature-gated agency loan application workflow, status timeline,
admin-only review fields, and admin summary views. Agency access is limited to
the signed-in approved agency; submitted requests become read-only. Apply after
the loan-masters migration.

24. `migrations/20261204_privacy_first_loan_intake.sql`

Adds per-agency controls for applicant names, date of birth, PIN code, and
address; exposes enabled fields to platform admins as agencies save requests;
and disables new loan-document uploads. Existing document rows
are retained. Apply after the loan-leads migration.

25. `migrations/20261205_sync_agency_loan_access.sql`

Keeps an agency's Loans dashboard access synchronized with its enabled loan
types, including existing agencies whose product switches were already on.
Apply after the privacy-first loan intake migration.

26. `migrations/20261206_restore_loan_lead_read_grants.sql`

Reasserts authenticated SELECT privileges needed by the agency-scoped RLS
policies after a missing table grant caused `permission denied for table
loan_leads`. Apply after the agency loan access migration.

27. `migrations/20261207_agency_private_property_catalog.sql`

Restricts property catalogue results and listing photos to signed-in members of
the owning agency, removes anonymous access to the property catalogue RPC, and
keeps agency QR logos public.

28. `migrations/20261208_admin_loan_crud.sql`

Allows platform admins to delete loan applications through an explicit
admin-only RLS policy. Deleting an application cascades its database history.

29. `migrations/20261209_whatsapp_rental_sharing.sql`

Adds structured security deposit, monthly maintenance, and availability-date
fields to agency properties for reviewed WhatsApp rental drafts. It also creates
two published demo rentals for `babywaseem786@gmail.com` and two for the
`Sumaira Agency` test workspace when each target exists and has room under its
30-property limit. Apply after the admin loan CRUD migration. Re-running the
migration is safe and can add the test listings if the earlier run happened
before the agency accounts were created.

30. `migrations/20261210_real_estate_guide_feature.sql`

Adds the default-off `real_estate_guide` agency feature and enables the platform
admin to show or hide the guide link for each workspace. Apply after the rental
sharing migration.

31. `migrations/20261211_restore_agency_property_workspace_read.sql`

Restores the authenticated property-table read grant and agency-scoped workspace
read policy. Agency admins and agents can read listings for their own approved
agency; platform admins retain cross-agency access.

32. `migrations/20261212_sumaira_property_workspace.sql`

Reasserts the private agency property read policy and adds up to ten clearly
marked, pending demo listings for the agency linked to
`babywaseem786@gmail.com`. Listings remain hidden from public search. The seed
respects the agency's 30-property limit; apply in Supabase SQL Editor as
`postgres` after migration 29.

33. `migrations/20261213_restore_upload_metadata_rls.sql`

Restores the authenticated, agency-scoped read and insert policies for photo
upload metadata and aligns the active-agency helper with the application's
`approved` status. Apply after migration 30 if photo upload reports an RLS
policy error.

34. `migrations/20261214_agency_qr_client_edits.sql`

Adds agency-controlled 1- or 2-day QR enquiry edit windows and stores hashed
six-digit client edit codes. Agency admins generate and manually share codes;
customers can update their QR enquiry through the agency QR page until the
window expires. Apply in Supabase SQL Editor as `postgres` after migration 31.

35. `migrations/20261215_restore_approved_agency_qr.sql`

Restores public QR agency lookup and enquiry submission for approved agencies,
including projects that still have the legacy `active` status check. It also
uses the current approval status when accepting new QR enquiries.

36. `migrations/20261216_repair_agency_approval_permissions.sql`

Restores the authenticated column privileges needed by main-admin agency
approval, suspension, and RERA verification actions. Row access remains
restricted by the existing agency RLS policy. Apply after the approval/RERA
migration if the dashboard reports `permission denied for table agencies`.

37. `migrations/20261217_scope_agency_directory.sql`

Restricts authenticated agency users to reading their own agency record while
preserving platform-wide reads for the main admin. It changes only the RLS
policy and grants; no agency data is modified.

38. `migrations/20261218_scope_dashboard_summary_to_agency.sql`

Replaces the dashboard summary function with explicit agency-ID filters for
inventory, enquiry, and team totals. Main admins retain platform-wide totals.

39. `migrations/20261219_agency_business_cards.sql`

Adds editable headline and tagline fields for the agency business card in
profile settings.

40. `migrations/20261220_agency_business_card_styles.sql`

Adds agency-specific business card color and typography choices.

41. `migrations/20261221_public_agency_listing_catalog.sql`

Adds a public, paginated catalog that returns published listings for a single
approved agency for sharing with clients.

42. `migrations/20261222_public_agency_listing_visibility.sql`

Restricts shared agency catalogs to published sale/rent listings approved for
customer visibility and adds an admin control for approving or hiding them.

43. `migrations/20261223_agency_catalog_filters.sql`

Adds search, sale/rent, property-type, price, and bedroom filters to shared
agency catalogs.

44. `migrations/20261224_publish_listings_to_agency_catalog.sql`

Makes published sale/rent listings appear automatically in the agency catalog.
Draft and pending listings remain private until published.

45. `migrations/20261225_public_agency_property_detail.sql`

Adds editable property facts and PIN-code/nearby-place fields, plus the public
agency property-detail projection. Exact addresses and owner contacts stay private.

46. `migrations/20261226_agency_public_catalog_slug.sql`

Adds stable, unique public catalog URLs for every agency and assigns slugs to
existing and newly created agencies. Apply after the agency property-detail migration.

47. `migrations/20261227_property_photo_array_limit.sql`

Enforces a maximum of five property photos in the database when a photo array
is inserted or changed. Existing listings with more than five photos remain
intact until edited. Photo URLs stay in the existing `properties.images` array;
no data conversion is needed. Apply after the public catalog slug migration.

48. `migrations/20261228_property_pin_nearby_details.sql`

Ensures property PIN codes and automatically fetched nearby-place details are
stored with each listing, with database validation for both fields. Apply after
the five-photo limit migration.

49. `migrations/20261229_property_deal_management.sql`

Adds agency-scoped buy, sell, rent, and lease deal records with source details,
percentage-based commission calculation, payment method tracking, and secure admin reporting. It restores
property editor column updates for authenticated workspaces and automatically
hides sold/rented listings while clearing their photo links. Apply after the
PIN and nearby-place migration.

50. `migrations/20261230_public_lease_catalog_photos.sql`

Publishes approved, published lease listings in agency catalogs, restores
visibility for existing published leases, and allows their attached images to
be served publicly. Apply after the property deal management migration.

51. `migrations/20261231_publish_active_listings.sql`

Makes published sale, rent, and lease properties visible in the public catalog
for approved agencies, including existing published inventory that was hidden
by the old visibility flag. A trigger keeps future publish and intent updates
visible automatically. Apply after the public lease catalog migration.

The marketplace migration contains all three feature modules in one transaction.
The service-provider migration adds an agency-owned directory for local trades.
The walk-in enquiry migration makes manual lead email optional and adds source
and client-area fields. These migrations can be rerun and do not delete records
or change existing agency approvals. The property owner-contact migration adds
private listing-owner details, which are excluded from public property results.
The service-provider update permits any 2–60 character trade or local service,
and restores the database-generated id default for customer enquiries.
The agency QR migration exposes a limited active-agency contact projection and
adds rate-limited enquiry capture without granting public access to lead records.
The service-provider CRUD migration reapplies agency-scoped read, create, update,
and delete policies and grants those operations only to authenticated users.
The final security migration restricts service-provider rows to the signed-in
user's active agency, exposes only limited active-agency contact details to QR
visitors, and keeps QR enquiry insertion behind the server-side service role.
Trade categories remain flexible text in SQL; the agency form provides a broad
real-estate service dropdown without requiring future schema changes.
The agency-profile migration adds contact, registration, location and business
details to each workspace and prefills the agency-admin contact from its login
profile. Run the demo property seed only when you intentionally want sample data
inside that agency; it never changes passwords or publishes the listings.
Property catalogues and listing photos are restricted to signed-in members of
the owning agency. Agency QR contact cards remain public. Workspace tables
remain inaccessible to anonymous API clients.
The existing agency/property permissions remain in effect.

## Separate feature files

For reviewing each feature independently:

- `modules/01-public-catalog.sql`: agency-scoped listing/search projection and
  listing photo eligibility. No office address, account details, customer details,
  property street address, or exact coordinates are exposed by the projection.
- `modules/02-public-enquiries.sql`: validated, throttled enquiry insertion.
  Only the application server's service role can execute it. The destination
  agency is derived from the property, never trusted from the visitor's form.
- `modules/03-agency-map.sql`: agency update timestamp and trigger. Existing
  address/latitude/longitude columns store the office location together.

Prefer the combined migration when installing. Do not run the legacy SQLite
files (`schema/sqlite.sql`, `seeds/demo-data.sqlite.sql`) for this Supabase application.

`migrations/20261125_agency_feature_flags.sql` adds the default-off
`agencies.features` JSONB flags (`home_loans` and `tools`), restricts changing
them to the platform admin, and gates service-provider RLS with the `tools`
flag. It also safely restores `profiles.is_active` if an earlier account
migration was missed. Platform-admin access is not feature-gated. Apply the
migrations in the listed order to the same Supabase project configured by the
application.
The home-loans migration adds feature-gated agency pipelines, private loan
document metadata and a private `loan-documents` storage bucket. Uploads and
downloads go through authenticated server routes; the bucket must remain
private. The privacy-first loan intake migration below disables this historical
document flow, removes its upload/download routes, and revokes application read
access. Existing document records and stored files are retained.
The agency-record-limits migration rejects property, customer-enquiry, or
service-provider inserts that would exceed 30 rows of that type for an agency.
It applies to all statuses and to enquiries submitted through property, agency
and walk-in forms. Existing rows are retained; deleting a row frees a slot. It
also serializes concurrent saves per agency so simultaneous requests cannot
pass a cap.
The `tools` flag gates `/dashboard/tools`, a browser-only suite of eight
property-finance calculators. Its editable state/UT stamp-duty defaults are
indicative estimates and should be checked against current local rules.

The team-invites migration enables team-account deactivation and agency-logo
uploads/display. The upload-hardening migration adds `updated_at` triggers to
properties, leads, uploads, activity and service providers, indexes uploads by
agency, includes the `visit` status in lead workspace policies, and fixes agency
deletion so it removes workspace profiles and Auth accounts instead of the
nonexistent `public.users` table.

## Verification

`npm run test:sql` creates an isolated PGlite PostgreSQL-compatible database,
applies migrations twice, and checks public/private boundaries, image ownership,
agency-isolated counts, enquiry routing and rate limits. It does not connect to,
seed, or modify your Supabase project. Run live role checks against your configured
project before deployment.
