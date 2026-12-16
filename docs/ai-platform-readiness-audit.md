# NammaBhoomi Native AI Agent Platform — Security & Production Readiness Audit

**Platform Architecture:** Next.js 16 + Supabase PostgreSQL + Existing Meta WhatsApp Cloud API Integration  
**Non-Goals Verified:** Zero separate OpenBot deployment, zero duplicate WhatsApp integration, zero duplicate auth system, zero browser exposure of LLM/Meta secrets, and zero active payment checkout/billing without an approved pricing design.

---

## 1. Multi-Tenant & Data Isolation Controls

| Layer | Enforcement Mechanism | Verification |
| :--- | :--- | :--- |
| Authentication & Role Context | `lib/ai/access.ts` derives `agencyId` exclusively from server-verified `currentUser()` / `requireUser()` + `realty_ai_enabled(target_agency_id)` | Unit + route tests (`tests/app/ai-routes.test.ts`, `tests/lib/ai-metering-credits.test.ts`) |
| PostgreSQL RLS | Tenant-scoped policies across `ai_agents`, `ai_conversations`, `ai_messages`, `ai_agent_skills`, `ai_tool_executions`, `ai_audit_events`, `ai_agency_memory`, `ai_customer_memory`, `ai_routines`, `ai_routine_runs`, `ai_approval_requests`, `ai_job_queue`, `ai_agency_entitlements`, `ai_credit_ledger`, `ai_usage_events` | Verified in PGlite (`tests/lib/ai-rls.test.ts`, `ai-skills-rls.test.ts`, `ai-memory-rls.test.ts`, `ai-routines-rls.test.ts`, `ai-metering-credits.test.ts`) |
| Cross-Tenant Trigger Guard | `realty_guard_ai_agency_ownership()` enforces matching `agency_id` across agents, conversations, leads, properties, WhatsApp contacts, routines, runs, and approval requests | Tested against cross-tenant inserts in PGlite |
| Tool Gateway Tenant Defense | Step 4 of `executeToolCall()` (`lib/ai/gateway/index.ts`) rejects any `agency_id` or `agencyId` argument passed by a model | Verified in `tests/lib/ai-gateway.test.ts` & `tests/lib/ai-security-audit.test.ts` |

---

## 2. Credential, Prompt-Injection & Capability Hardening

- **Server-Encrypted Secrets:** `ai_providers.encrypted_api_key` and `whatsapp_connections.encrypted_access_token` are encrypted with AES-256-GCM (`lib/crypto/secrets.ts`) bound by tenant AAD and masked via column-level `SELECT` grants (`REVOKE SELECT` on `encrypted_api_key` from `authenticated`). `SAFE_AI_PROVIDER_COLUMNS` omits `encrypted_api_key`.
- **Forbidden Tool Blocking:** Unrestricted tools (`shell`, `bash`, `sh`, `exec`, `sql`, `raw_sql`, `query_db`, `filesystem`, `read_file`, `write_file`, `browser`, `puppeteer`, `playwright`, `http_fetch`) are hard-blocked inside Step 3 of `executeToolCall()`.
- **Untrusted Data Boundaries:** `buildAgentSystemPrompt()` (`lib/ai/runtime/prompt-builder.ts`) wraps inbound customer text, retrieved agency knowledge, and retrieved customer memory in `<untrusted_*>` tags with explicit non-overridable security instructions. `validateAiWhatsAppReplyText()` strips leaked delimiter tags and blocks credential patterns (`sk-...`, `AIza...`, `EAA...`).
- **CSRF Same-Origin Checks:** Every state-changing Agency AI & Super Admin endpoint verifies `Origin` via `verifySameOriginRequest(request)` returning HTTP `403` on mismatch.
- **Privacy Minimization:** Inbound WhatsApp text is evaluated ephemerally in memory (`lib/whatsapp/webhooks.ts`, `lib/whatsapp/webhook-processor.ts`) and never stored in `whatsapp_webhook_events` or `whatsapp_messages`.
- **Demo Mode Safety:** `NEXT_PUBLIC_DEMO_MODE=true` immediately returns `isGlobalAiEnabled() = false` and blocks `requireAuthorizedAiUser` / `requireAiSuperAdmin` with `403`.

---

## 3. Concurrency, Idempotency & Compliance

- **Atomic Credit Deduction:** `realty_deduct_ai_credits()` locks `ai_agency_entitlements` with `FOR UPDATE`, prevents negative credit overdrafts under concurrent load, and deduplicates retries via `(agency_id, reference_key)`.
- **Durable Queues:** Both `realty_claim_whatsapp_jobs()` and `realty_claim_ai_jobs()` use `FOR UPDATE SKIP LOCKED` and automatically reclaim crashed `processing` locks older than 5 minutes.
- **WhatsApp Outbound Policy:** Free-form AI replies require an active 24-hour customer service window (`last_inbound_at`); outreach outside 24 hours requires an `APPROVED` Meta template + valid `whatsapp_contact_consents` grant, and opted-out or AI-paused contacts are skipped across both live replies and scheduled routines.
