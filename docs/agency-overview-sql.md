# Agency Overview Dashboard SQL Architecture

This document explains the PostgreSQL aggregation migration ([`sql/migrations/20270102_agency_overview_metrics.sql`](../sql/migrations/20270102_agency_overview_metrics.sql)) and how every metric on the Namma Boomi Agency Overview page is calculated directly from existing agency-scoped tables.

## 1. Tables & Columns Used

No duplicate metric tables or fake records are created. Every metric aggregates existing rows from:

| Table | Columns Read | Existing Cap / Notes |
|---|---|---|
| `public.properties` | `id`, `agency_id`, `status`, `publicly_visible`, `created_at` | Capped at 30 per agency by trigger `properties_agency_record_limit` |
| `public.leads` | `id`, `agency_id`, `status`, `source`, `property_id`, `assigned_to`, `created_at` | Capped at 30 per agency by trigger `leads_agency_record_limit`; `'visit'` and `'visit scheduled'` are grouped into `Visit Scheduled` |
| `public.property_deals` | `id`, `agency_id`, `status`, `deal_value`, `commission_amount`, `commission_paid`, `deal_date` | Supports `open`, `closed`, and `cancelled` deals |
| `public.profiles` | `id`, `agency_id`, `role` | Counts workspace members where `role <> 'super_admin'` |
| `public.service_providers` | `id`, `agency_id` | Capped at 30 per agency; RLS-gated by the `tools` feature flag |
| `public.activity` | `id`, `agency_id`, `actor`, `action`, `created_at` | Existing audit log populated by server actions (`recordActivity`) |

## 2. Indexes Added

- `leads_agency_created_status_idx` on `public.leads (agency_id, created_at DESC, status)` — accelerates period-filtered enquiry counts, time-series grouping, and lead pipeline stage distribution per agency.
- `property_deals_agency_status_date_idx` on `public.property_deals (agency_id, status, deal_date DESC)` — accelerates active deal counts, closed deal commission sums, and date-range deal filtering per agency.

## 3. RPC Function: `public.realty_agency_overview_metrics(target_days INTEGER DEFAULT 30)`

### Security & Tenant Isolation
- Declared `STABLE SECURITY INVOKER` with `SET search_path = ''` so PostgreSQL Row-Level Security (RLS) policies remain enforced for the caller.
- **No client-supplied `agency_id` parameter exists.** Agency membership is resolved strictly server-side using `public.realty_current_agency_id()`, `public.realty_current_role()`, `public.realty_is_super_admin()`, and `public.realty_agency_is_active(resolved_agency_id)`.
- Unauthenticated callers (`anon` and `PUBLIC`) are revoked (`REVOKE ALL ... FROM PUBLIC, anon`); only `authenticated` has `EXECUTE`.
- Pending, suspended, or rejected agencies receive `{"authorized": false}` with zero leaked records.

### Date Range & Time-Series Bucketing
- `target_days` supports `7` (Last 7 Days), `30` (Last 30 Days), `90` (Last 90 Days), or `<= 0` / `NULL` (All Time, clamped at 365 days max when positive).
- **Daily buckets** (`bucket = 'day'`) for `target_days <= 45` (`7d` and `30d`).
- **Weekly buckets** (`bucket = 'week'`) for `target_days > 45` (`90d`).
- **Monthly buckets** (`bucket = 'month'`) over the trailing 6 months when `All Time` is selected.
- Prior-period comparisons (`properties_prev_period`, `enquiries_prev_period`) compare `[period_start - days, period_start - 1]` against `[period_start, CURRENT_DATE]`. The UI only displays a percentage change when the prior period count is `> 0`—never fabricating comparisons.

### Metric Definitions

| Metric Key | Calculation |
|---|---|
| `total_properties` | `COUNT(*)` from `public.properties` scoped to the agency |
| `published_properties` | `COUNT(*) FILTER (WHERE status = 'published')` |
| `pending_properties` | `COUNT(*) FILTER (WHERE status = 'pending')` |
| `awaiting_publication` | `COUNT(*) FILTER (WHERE status = 'pending' OR (status = 'published' AND COALESCE(publicly_visible, FALSE) = FALSE))` |
| `properties_in_period` | Properties with `created_at::date BETWEEN period_start AND CURRENT_DATE` (or all if All Time) |
| `total_enquiries` | `COUNT(*)` from `public.leads` scoped to the agency |
| `open_enquiries` | `COUNT(*) FILTER (WHERE status NOT IN ('closed', 'lost'))` |
| `enquiries_in_period` | Leads with `created_at::date BETWEEN period_start AND CURRENT_DATE` |
| `pipeline` | Counts across all 6 stages: `new`, `contacted`, `visit_scheduled` (`'visit'` or `'visit scheduled'`), `negotiating`, `closed`, `lost` |
| `active_deals` | `COUNT(*) FILTER (WHERE status = 'open')` on `public.property_deals` |
| `active_deals_value` | `SUM(deal_value) FILTER (WHERE status = 'open')` |
| `closed_deals_in_period` | Non-cancelled `closed` deals in `period_start..CURRENT_DATE` |
| `commission_received_in_period` | `SUM(commission_paid)` for non-cancelled deals in the selected date range |
| `commission_earned_in_period` | `SUM(commission_amount)` for `closed` deals in the selected date range |
| `commission_pending_total` | `SUM(GREATEST(0, commission_amount - commission_paid))` for non-cancelled deals |
| `deals_awaiting_commission` | `COUNT(*) FILTER (WHERE status <> 'cancelled' AND commission_amount > commission_paid)` |
| `team_count` | `COUNT(*)` from `public.profiles` where `role <> 'super_admin'` |
| `service_providers_count` | `COUNT(*)` from `public.service_providers` (subject to `tools` RLS) |

## 4. Application Fallback Behavior

In `lib/data/agency-overview.ts`, the server component calls `supabase.rpc("realty_agency_overview_metrics", { target_days })`. If a target Supabase project has not yet run `20270102_agency_overview_metrics.sql`, the server helper falls back to computing the identical aggregation from the existing RLS-scoped `properties`, `leads`, `property_deals`, `profiles`, and `service_providers` queries so the dashboard never breaks.
