# NammaBhoomi — WhatsApp Production Readiness & Security Audit (Phase F)

**Audit Scope:** Multi-tenant Meta WhatsApp Business Platform integration (Phases B–E)  
**Target Platform:** Next.js 16 App Router, React 19, TypeScript, Supabase PostgreSQL + RLS  
**Audit Date:** 2026-12-13  

---

## 1. Executive Readiness Verdict

NammaBhoomi's multi-tenant WhatsApp foundation enforces strict database-level tenant isolation, server-side OAuth code exchange, AES-256-GCM AAD-bound credential encryption, HMAC-SHA256 webhook verification, content-minimized inbox logging, and compliance-first consent management.

**Production launch remains gated on external prerequisites** (applying the three SQL migrations to the remote Supabase project, provisioning Meta Developer App secrets, and completing Meta Business Verification / Tech Provider / Advanced Access App Review). Do not mark the integration live in production until those external gates pass.

### Evidence Boundaries

| Category | Status | Scope Covered |
| :--- | :--- | :--- |
| **Verified and tested (unit + local PostgreSQL/PGlite)** | Passing | Multi-agency RLS policies, column-level `encrypted_access_token` denial, AES-256-GCM AAD binding & key rotation, phone E.164 normalization, Meta Graph API v21.0 mocked onboarding/sync/health flows, HMAC webhook verification, 1 MB payload ceiling, stale-lock SQL queue reclaim, opt-out suppression, CSV formula escaping, CRM agent permissions, production Next.js build boundaries. |
| **Implemented with mocked external boundaries** | Mocked HTTP | Live `graph.facebook.com` OAuth code exchange (`POST /oauth/access_token`), WABA/phone ownership checks, `/subscribed_apps`, and `/message_templates` sync/creation were validated using mocked Meta responses. |
| **Requires remote Supabase verification** | Pending operator run | Execution of `20270103`, `20270104`, and `20270105` migrations on the live Supabase project, plus end-to-end Supabase Auth JWT + `service_role` runtime smoke tests against live Postgres. |
| **Requires Meta approval / external config** | Pending Meta | Meta Business Portfolio verification, Tech Provider onboarding, Advanced Access review (`whatsapp_business_management`, `whatsapp_business_messaging`), OAuth allowlist configuration, and live Webhook challenge handshake. |
| **Out of scope / Phase G+ roadmap** | Not implemented | Outbound bulk campaign sending/wizard, automated rule execution workers, Redis/BullMQ migration, scheduled cron runner for queued `whatsapp_job_queue` jobs. |

---

## 2. Prioritized Security Findings Register

### Resolved During Phase F Audit

| ID | Severity | Finding | Evidence | Impact | Remediation & Regression Test |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F-01** | **HIGH** | Disabled agencies (`agencies.is_active = false`) bypassed application-layer API guards | `lib/auth.ts` only selected `status,features` from `agencies`; `requireAuthorizedWhatsAppUser()` in `lib/whatsapp/onboarding.ts` checked `agency_status !== "approved"` but not `is_active` while using `admin` client. | Deactivated agencies whose `status` remained `'approved'` could still hit service-role-backed API routes even though SQL RLS blocked direct DB reads. | Selected `is_active` in `lib/auth.ts`, added `agency_is_active === false` denial in `requireUser`, `requireAgencyUser`, `requireAuthorizedWhatsAppUser`, and `requireWhatsAppDashboardAccess`. Verified in `tests/app/whatsapp-security-audit.test.ts`. |
| **F-02** | **HIGH** | Unbounded request body buffering on `POST /api/webhooks/whatsapp` | `app/api/webhooks/whatsapp/route.ts` called `request.arrayBuffer()` without checking `Content-Length` or byte size. | Unauthenticated attackers could send oversized bodies prior to HMAC verification, exhausting worker memory/CPU. | Added `MAX_WEBHOOK_PAYLOAD_BYTES = 1048576` (1 MB) upfront check on both `Content-Length` and raw buffer bytes (`413 Payload Too Large`). Verified in `tests/app/whatsapp-security-audit.test.ts`. |
| **F-03** | **HIGH** | Stuck `'processing'` locks never reclaimed + concurrent double-processing window | `realty_claim_whatsapp_jobs` in `20270103` only selected `status IN ('queued','failed')`; `processSingleWebhookEvent` did not guard `processing_status === 'processing'`. | Worker crashes during `after()` or cron runs left jobs stranded indefinitely or risked overlapping execution. | Added `sql/migrations/20270105_whatsapp_hardening.sql` updating `realty_claim_whatsapp_jobs` to reclaim stale locks (`locked_at < now() - 5 minutes`) plus indexes; added `'processing'` guard in `lib/whatsapp/webhook-processor.ts`. Verified in `tests/lib/whatsapp-rls.test.ts` and `tests/app/whatsapp-security-audit.test.ts`. |
| **F-04** | **MEDIUM** | Agent could claim contact whose linked CRM lead was assigned to another agent; empty inbox PATCH crashed `update({})` | `lib/whatsapp/inbox.ts` (`updateConversationHandoff`) checked `contact.assigned_to` but not `linkedLead.assigned_to` before syncing `leads.assigned_to`; omitted empty `patch` check. | Non-admin `agent` could steal lead ownership when `whatsapp_contacts.assigned_to` was null; empty PATCH returned 500 instead of 400. | Added `linkedLead.assigned_to` authorization check and `Object.keys(patch).length === 0` `400` validation in `lib/whatsapp/inbox.ts`. Verified in `tests/app/whatsapp-security-audit.test.ts`. |
| **F-05** | **MEDIUM** | Dashboard WhatsApp subpages did not check global kill switch (`platform_settings.whatsapp_enabled`) | `app/dashboard/marketing/whatsapp/*` called `requireAgencyFeature("whatsapp")` without checking `platform_settings`. | When `whatsapp_enabled` was toggled off globally, API routes returned 403 while page UI shells still rendered stale data. | Extracted `requireWhatsAppDashboardAccess()` in `lib/whatsapp/onboarding.ts` enforcing active agency + `isGlobalWhatsAppEnabled()` across all four `/dashboard/marketing/whatsapp/*` pages. |
| **F-06** | **MEDIUM** | Leading-whitespace formula injection edge case in CSV export + Client bundle import check | `escapeCsvCell` regex missed whitespace before `=`, `+`, `-`, `@` (`" =CMD()"`); `whatsapp-contacts-client.tsx` imported runtime constants from server module. | Whitespace-padded spreadsheet formulas could bypass prefix checks; importing server module constants broke `next build` client bundling. | Tightened regex to `/^\s*[=+\-@\t\r]/` (excluding strict `^\+\d{8,15}$` phones); moved client constants/types into `lib/whatsapp/types.ts`. Verified by `npm run build` and `tests/app/whatsapp-security-audit.test.ts`. |

### Remaining Advisory Items (Non-Blocking for Phase E, Required Before Bulk Phase G)

| ID | Severity | Area | Recommendation |
| :--- | :--- | :--- | :--- |
| **A-01** | **LOW / SCALE** | Serverless rate limiting (`onboarding.ts`) | Onboarding rate limiter (`20` req / `5` min per agency) uses process memory, which resets across serverless cold starts. Back with `public.realty_take_rate_limit()` PostgreSQL RPC before scaling public onboarding traffic. |
| **A-02** | **LOW / SCALE** | JS-side pagination in `buildEnrichedContacts` | `listWhatsAppContacts` currently loads all agency contacts and consent rows into memory before slicing. Works smoothly up to several thousand rows per agency; migrate to SQL pagination + lateral latest-consent view before supporting 25k+ contacts per agency. |
| **A-03** | **MEDIUM / OPS** | Scheduled queue drain worker | Webhook `after()` handles real-time events, and `processWhatsAppWebhookQueue()` drains durable PostgreSQL retries, but a periodic cron/worker route invoking `processWhatsAppWebhookQueue()` should be wired in Phase G alongside bulk campaign workers. |

---

## 3. Domain-by-Domain Verification Summary

### 3.1 Authentication & Authorization
- Every `/api/integrations/whatsapp/*` and `/api/marketing/whatsapp/*` route calls `requireAuthorizedWhatsAppUser()` which verifies:
  1. `DEMO_MODE` disabled (`403`).
  2. Authenticated Supabase session (`currentUser()`, `401` when missing).
  3. Active `profile` and approved active agency (`agency_status === "approved"` and `agency_is_active !== false`, `403`).
  4. Global `platform_settings.whatsapp_enabled !== false` (`403`) and per-agency `features.whatsapp === true` (`403`).
  5. Strict `agency_admin` enforcement (`403` for `agent`) on Meta connect, complete-signup, disconnect, primary selection, template sync, and template submission.
  6. Same-origin CSRF validation (`verifySameOriginRequest`) on all `POST` and `PATCH` route handlers.

### 3.2 Database & Tenant Isolation (`20270103`, `20270104`, `20270105`)
- `whatsapp_connections` grants column-level `SELECT` to `authenticated` omitting `encrypted_access_token` (`SELECT encrypted_access_token` fails with permission denied even for `super_admin` JWTs); all writes go exclusively through `service_role`.
- Partial unique indexes (`whatsapp_connections_active_waba_uidx`, `whatsapp_connections_active_phone_uidx`, `whatsapp_connections_primary_agency_uidx`) prevent cross-agency claiming of active Meta WABAs and phone numbers while supporting multiple independent connections per agency and clean historical disconnect retention.
- Cross-tenant triggers (`realty_guard_whatsapp_agency_ownership()` across templates/consents/campaigns/recipients/messages/rules/queue, plus `realty_guard_whatsapp_contact_links()` on `assigned_to` and `linked_lead_id`) enforce referential agency integrity even for `service_role`.
- All three SQL migrations passed repeatable double-application checks in PGlite (`tests/lib/whatsapp-rls.test.ts`).

### 3.3 Encryption & Secrets
- [crypto.ts](file:///Volumes/ProjectZero/web-development/fullstack/realestate/lib/whatsapp/crypto.ts) uses Node `crypto` `aes-256-gcm` with fresh `randomBytes(12)` IVs per encryption, 16-byte authentication tag validation, versioned envelope (`v{n}:iv:tag:cipher`), and optional AAD (`"${agencyId}:${connectionId}"`) binding ciphertext to its owning agency row.
- Supports seamless zero-downtime key rotation via `WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON` + `WHATSAPP_TOKEN_ENCRYPTION_ACTIVE_VERSION`.
- Error messages from Meta (`meta-client.ts`) strip `EAA...` bearer token patterns, and client responses project safe column lists exclusively.

### 3.4 Meta Integration (Embedded Signup v4 & Cloud API)
- Uses official Meta JS SDK `FB.login` v4 (`config_id`, `response_type: "code"`, `override_default_response_type: true`, `extras: { setup: {}, sessionInfoVersion: "3" }`) and `WA_EMBEDDED_SIGNUP` `postMessage` origin-checked against `https://www.facebook.com` and `https://web.facebook.com`.
- Code exchange calls `POST /oauth/access_token` omitting `redirect_uri` per JS SDK v4 spec, verifies WABA + phone number ownership via Graph API, subscribes `subscribed_apps`, and signs/consumes single-use `onboardingState` HMAC tokens to prevent cross-agency state hijacking or replay.
- `next.config.ts` CSP explicitly permits `https://connect.facebook.net`, `https://www.facebook.com`, `https://web.facebook.com`, and `https://graph.facebook.com`.
- Template sync/submission preserves Meta's exact returned `approval_status` (default `PENDING` on submit; never auto-approved locally).

### 3.5 Webhook Security & Reliability
- `GET /api/webhooks/whatsapp` verifies `hub.mode=subscribe` and compares `hub.verify_token` via SHA-256 + `crypto.timingSafeEqual`.
- `POST /api/webhooks/whatsapp` caps bodies at 1 MB (`413`), verifies `X-Hub-Signature-256` against raw request bytes (`401`), parses Meta Zod schemas (`400`), resolves agency exclusively via active `whatsapp_connections` (quarantining unknown/mismatched/disconnected targets with `agency_id = null`), deduplicates via unique `dedup_key`, persists jobs onto PostgreSQL `whatsapp_job_queue`, processes via `after()`, and updates delivery statuses (`sent` → `delivered` → `read`, rejecting backward regressions).

### 3.6 Consent, Opt-Out & Inbox Privacy
- `whatsapp_contact_consents` provides an immutable, purpose-specific consent ledger (`property_marketing`, `new_property_alerts`, `appointment_notifications`, `service_updates`).
- CSV import (`previewWhatsAppCsvImport` / `commitWhatsAppCsvImport`) creates **zero** consent rows regardless of CSV columns.
- Inbound `STOP`, `UNSUBSCRIBE`, Kannada (`ನಿಲ್ಲಿಸಿ`, `ಬೇಡ`), Hindi (`रुको`, `बंद करो`), interactive payloads, and agency-configured opt-out phrases immediately suppress `whatsapp_contacts`, revoke `"granted"` consents, append a `"whatsapp_stop"` ledger row, and skip queued campaign recipients within that agency only.
- Raw inbound chat text and private media URLs are evaluated in memory and discarded before DB writes (`docs/whatsapp-privacy-inbox.md`).

---

## 4. Production Deployment Checklist

- [ ] **Database Backup**: Take an on-demand Supabase snapshot before applying migrations.
- [ ] **Migrations Applied in Order (as `postgres`)**:
  1. `sql/migrations/20270103_whatsapp_multi_tenant.sql`
  2. `sql/migrations/20270104_whatsapp_inbox_handoff.sql`
  3. `sql/migrations/20270105_whatsapp_hardening.sql`
- [ ] **Environment Variables Verified**: All secrets present in production secret manager (`META_APP_ID`, `META_APP_SECRET`, `META_CONFIG_ID`, `META_GRAPH_API_VERSION`, `META_WEBHOOK_VERIFY_TOKEN`, `META_WEBHOOK_APP_SECRET`, `WHATSAPP_TOKEN_ENCRYPTION_KEY`, `APP_BASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
- [ ] **Meta App Dashboard Ready**: Business Verification, Tech Provider onboarding, Advanced Access (`whatsapp_business_management`, `whatsapp_business_messaging`), JS SDK Allowed Domains, and Webhook Callback URL (`https://nammabhoomi.in/api/webhooks/whatsapp`) subscribed.
- [ ] **Pilot Canary**: Enable `whatsapp` feature flag on a single internal/test approved agency via Super Admin → Agencies → Feature access before rolling out to partner agencies.
- [ ] **Smoke Verification**: Connect test number via `/dashboard/settings/integrations/whatsapp`, verify webhook handshake & inbound `STOP` suppression, sync templates, and confirm `encrypted_access_token` is absent from all network responses.
