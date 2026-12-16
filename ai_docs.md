# NammaBhoomi Native AI Agent Platform — Complete Feature, Benefit & Architecture Guide (`ai_docs.md`)

**Status:** Complete & Verified (Phases 1–8 + OpenRouter & Live Model Catalog Discovery)  
**Scope:** Native, multi-tenant TypeScript AI agent platform built directly inside NammaBhoomi CRM using Next.js 16, Supabase PostgreSQL, and the single existing Meta WhatsApp Cloud API integration—with zero separate OpenBot deployment, zero duplicate databases, zero duplicate auth, and zero active payment checkout/billing.

---

## 1. Executive Summary — What AI Features Are Built?

NammaBhoomi includes a full, agency-isolated AI operating system integrated directly into CRM enquiries, property inventory, WhatsApp inbox, background job queues, and governance controls:

1. **Multi-Provider LLM Runtime (`lib/ai/providers/`, `lib/ai/runtime/`):**
   - Native TypeScript adapters (no third-party SDK bloat) supporting **OpenAI**, **OpenRouter**, **Anthropic**, **Google Gemini**, and any **OpenAI-compatible HTTPS API** (e.g., Groq, DeepSeek, Together).
   - **Live Model Catalog Discovery:** Super Admins save a provider API key once (AES-256-GCM encrypted server-side) and click **Fetch Models from Platform** to pull live available models (including context limits and OpenRouter USD token pricing) and approve them for agencies.
2. **Agency Agent Builder & Profiles (`/dashboard/ai/agents/new`):**
   - Agencies build multiple custom agents with custom name, avatar preset, personality tone (`warm_professional`, `concise_direct`, `luxury_concierge`, `analytical_advisor`), system instructions, temperature/token caps, multi-language support (**English, Kannada, Hindi, Tamil, Telugu, Malayalam**), channel scope (`studio`, `whatsapp`, `routine`), default WhatsApp routing (`is_default_whatsapp`), and per-agent privacy retention controls.
3. **Versioned Real Estate Skills & 8-Step Server Tool Gateway (`lib/ai/skills/`, `lib/ai/gateway/`):**
   - 10 built-in real estate CRM skills reusing existing `lib/crm/leads.ts` and `lib/crm/properties.ts` business logic (preserving the 30-record limit trigger).
   - Every tool call runs through an 8-step server-side Tool Gateway enforcing agency isolation, permission grants, Zod input/output validation, idempotency, approval gating, and immutable audit logging while blocking unrestricted shell, SQL, filesystem, or browser capabilities.
4. **Dual-Domain Persistent Memory & RAG (`lib/ai/memory/`):**
   - **Agency Memory (`/dashboard/ai/knowledge`):** Policies, FAQs, working hours, communication preferences, and 1-click **Sync from CRM & Inventory**.
   - **Customer Memory (`/dashboard/ai/memory`):** Strict per-customer memory (`requirements`, `budget`, `preferred_locations`, `property_type`, `language`, `recommendation`, `conversation_summary`, `pending_followup`) indexed via PostgreSQL FTS (`GIN`) + optional Supabase `pgvector` HNSW, with post-turn automatic extraction and full agency review/edit/delete controls.
5. **WhatsApp Business AI Automation & Human Handoff (`lib/ai/whatsapp-bridge.ts`, `lib/whatsapp/policy.ts`):**
   - Connects directly to the existing single Meta Cloud API webhook and PostgreSQL `whatsapp_job_queue`.
   - Enforces ephemeral privacy minimization (raw inbound WhatsApp text is not written to `whatsapp_webhook_events` or `whatsapp_messages`), opt-out gates, 24-hour customer service window checks, `APPROVED` Meta template + `whatsapp_contact_consents` validation, automatic human escalation detection, and per-thread **Pause AI Replies / Resume AI Replies** inside WhatsApp Inbox.
6. **Timezone-Aware Routines Scheduler (`lib/ai/routines/`, `app/api/internal/ai/worker/route.ts`):**
   - Supports **event-based**, **one-shot scheduled**, and **recurring cron** automations in the agency's IANA timezone (default `Asia/Kolkata`) on a durable `FOR UPDATE SKIP LOCKED` PostgreSQL queue (`ai_job_queue`) with retry backoff, 5-minute stale-lock reclaim, and dead-letter handling.
   - Ships with 6 real estate routine blueprints: **New Enquiry Response**, **After-Hours Auto-Responder**, **Daily Follow-Up Reminders**, **Inactive Lead Re-Engagement**, **Site Visit Reminders**, and **Internal Agent Escalation Alerts**.
7. **Human-in-the-Loop Approvals (`/dashboard/ai/approvals`, `lib/ai/approvals/`):**
   - Pauses high-risk CRM changes, site visit booking confirmations, discounts, commercial commitments, and sensitive WhatsApp messages until an `agency_admin` clicks **Approve & Execute**, **Modify & Approve** (editing JSON arguments), or **Reject**.
8. **Agency AI Studio (11 Pages) & Super Admin Control Plane (`/dashboard/ai/*`, `/dashboard/admin/ai`):**
   - Complete Albert Sans + lime-green glass UI matching light/dark modes for both agency staff and platform administrators.
9. **Atomic Usage Metering & Credit Controls (`lib/ai/metering/`, `sql/migrations/20270111_ai_metering_credits.sql`):**
   - Tracks prompt/completion/total tokens, latency, and estimated USD cost per turn; enforces credit balances atomically via `SELECT ... FOR UPDATE` (`realty_deduct_ai_credits`) so concurrent conversations never overdraft an agency's balance.

---

## 2. Benefits for Real Estate Agencies

| Area | Benefit to Agency Owners & Advisors | How NammaBhoomi Delivers It |
| :--- | :--- | :--- |
| **Zero Missed Leads** | Instant, 24/7 qualification on incoming enquiries & after-hours WhatsApp messages | `new_enquiry_response` & `after_hours_response` routines + default WhatsApp AI concierge respond in seconds instead of hours |
| **Multilingual Client Reach** | Buyers/tenants can converse naturally in Kannada, Hindi, Tamil, Telugu, Malayalam, or English | Language preferences configured in Agent Builder + automatic language extraction in Customer Memory |
| **Accurate Inventory Matching** | Suggests actual published agency listings matched by budget, BHK, intent, and locality—without inventing prices or RERA details | `property_search` & `property_matching` skills query only the agency's own CRM listings + RAG from synced Knowledge Base |
| **Continuous Context Across Visits** | Advisors never have to re-ask a returning client's budget, preferred neighborhoods, or past shortlists | Customer Memory retains `budget`, `preferred_locations`, `property_type`, `conversation_summary`, and `pending_followup` strictly per customer |
| **Safe Guardrails on Deals** | AI never secretly promises discounts, unapproved booking dates, or sensitive messages | `site_visit_requests`, discounts, and commercial commitments pause in `/dashboard/ai/approvals` for an `agency_admin` to approve, edit, or reject |
| **Seamless Human Handoff** | Urgent or frustrated buyers immediately reach a human advisor without arguing with a bot | Saying *"human"*, *"agent"*, *"manager"*, or *"call me"* automatically pauses AI on that thread (`ai_paused = true`, `handoff_status = 'needs_human'`), plus manual Inbox pause/resume |
| **Meta WhatsApp Compliance** | Avoids Meta account bans or spam violations | Strictly blocks opted-out contacts, enforces the 24-hour customer service window for free-form text, and requires `APPROVED` templates + granted consent outside 24h |
| **Privacy-First Chat Handling** | Protects customer PII and reduces raw transcript liability | Inbound webhook raw text stays ephemeral in memory unless `transcript_retention_enabled` is explicitly opted in; `whatsapp_messages` stores metadata only |
| **Cost Predictability** | No surprise LLM bills | Super Admins set per-model credits/USD rates, monthly allowances, and hard balance caps (`enforce_credit_limit`) enforced atomically in PostgreSQL |

---

## 3. How the AI Platform Works End-to-End

### 3.1 Core Runtime Execution Flow (`lib/ai/runtime/engine.ts`)

```text
User / WhatsApp / Routine Input
  │
  ▼
1. Verify Platform & Agency Access (realty_ai_enabled + credit preflight balance check)
  │
  ▼
2. Load Agent Profile & Resolve Approved Model + Decrypt Provider Key (server-only)
  │
  ▼
3. Retrieve RAG Context (delimited inside <retrieved_agency_knowledge> & <retrieved_customer_memory>)
  │
  ▼
4. Build Non-Overridable System Prompt + Expose ONLY Skills Granted to This Agent
  │
  ▼
5. Call Provider Adapter (OpenAI / OpenRouter / Anthropic / Gemini / OpenAI-Compatible)
  │   └─ If tool call requested ──▶ 8-Step Server Tool Gateway (executeToolCall)
  │                                  ├─ Validates tenant ownership & permissions
  │                                  ├─ Blocks shell/SQL/FS/browser & agency_id spoofing
  │                                  ├─ Checks idempotency & creates Approval Request if required
  │                                  └─ Runs lib/crm/* business logic + logs ai_audit_events
  ▼
6. Validate Output & Log Metadata / Transcript (per agent.memory_config.transcript_retention_enabled)
  │
  ▼
7. Extract & Update Customer Memory (budget, location, BHK, language, summary)
  │
  ▼
8. Record Usage Event (ai_usage_events) & Atomically Deduct Credits (realty_deduct_ai_credits)
```

---

### 3.2 How Super Admin Operates the Platform (`/dashboard/admin/ai` & `/dashboard/admin/agencies`)

| Task | Where | What Happens Behind the Scenes |
| :--- | :--- | :--- |
| **Emergency Global Pause / Resume** | `/dashboard/admin/ai` | Updates `platform_settings` key `ai_platform_enabled` (`{ enabled: true/false }`), inspected by `realty_ai_enabled()`. Immediately halts or resumes AI across all agencies without disrupting CRM/WhatsApp |
| **Save Encrypted AI Provider Keys** | `/dashboard/admin/ai` (Providers panel) | Calls `POST /api/admin/ai/providers` (`upsert_provider`). Encrypts API key via AES-256-GCM (`aad = ai_provider:<id>`) and stores only ciphertext in `ai_providers` |
| **Fetch Live Models & Set Costs** | `/dashboard/admin/ai` (Fetch Models) | Calls `discoverModelsForSavedProvider()`, querying `/models` from OpenAI, OpenRouter, Anthropic, Gemini, or custom HTTPS endpoints on the server. Selecting a fetched model pre-fills `model_key`, `display_name`, context limits, and OpenRouter USD pricing |
| **Govern Global Skills** | `/dashboard/admin/ai` (Global Skill Registry) | Toggles `is_enabled` or `requires_approval` on any of the 10 `ai_skills` entries (`POST /api/admin/ai/metering`) |
| **Enable AI per Agency** | `/dashboard/admin/agencies?status=approved` | Agencies default to `ai_agents = false`. Super Admin clicks **Enable** on **AI Agent Platform**, flipping `agencies.features.ai_agents = true` (guarded by `realty_guard_agency_features()`) |
| **Manage Agency Credits & Tiers** | `/dashboard/admin/ai` (Entitlements panel) | Calls `realty_grant_ai_credits()` (`monthly_grant`, `admin_topup`, `refund`, `adjustment`), configures `plan_tier`, `monthly_credit_allowance`, and hard/soft cap mode |
| **Audit & Job Monitoring** | `/dashboard/admin/ai` (Bottom panels) | Inspects `ai_credit_ledger`, `ai_usage_events`, `ai_job_queue` failed/dead-letter jobs, active `ai_agents`, and platform-wide `ai_audit_events` |

---

### 3.3 How Agency Admin (& Agents) Use AI Studio (`/dashboard/ai/*`)

All 11 Agency AI Studio pages appear automatically in the sidebar once an agency's `ai_agents` flag is enabled:

1. **Overview (`/dashboard/ai`):** Quick status of active vs. paused/draft agents, Studio conversations, and approved models.
2. **Agents (`/dashboard/ai/agents`):** List of all agency agents with live **Activate / Pause** switches.
3. **Agent Builder (`/dashboard/ai/agents/new` & `/dashboard/ai/agents/[id]`):**
   - Configure identity, instructions, languages, model, channels, WhatsApp default flag, memory retention, and per-skill grants (including per-agent approval overrides).
   - Includes a live **Test Sandbox** on existing agents to test responses and tool executions before activating for customers.
4. **Skills (`/dashboard/ai/skills`):** Read-only view of all 10 versioned CRM skills, risk tiers (`low`, `medium`, `high`), default approval requirements, required permissions, and input schemas.
5. **Knowledge (`/dashboard/ai/knowledge`):**
   - Manage agency policies, FAQs, communication preferences, and property highlights.
   - Click **Sync from CRM & Inventory** (`syncAgencyKnowledgeFromCrm()`) to populate published listings and agency profile data cleanly into `ai_agency_memory`.
6. **Memory (`/dashboard/ai/memory`):** Inspect, edit, deactivate, or delete saved customer memory entries scoped strictly per customer (`customer_key` / WhatsApp contact / CRM enquiry).
7. **Routines (`/dashboard/ai/routines`):**
   - Schedule event-based, one-shot, or recurring cron workflows (with agency IANA timezone) from the 6 real estate blueprints.
   - Click **Pause / Resume** or **Run Now**, and inspect per-run status and errors in Execution History (`ai_routine_runs`).
8. **Approvals (`/dashboard/ai/approvals`):**
   - Queue of high-risk actions waiting for **`agency_admin`** review (`booking_confirmation`, `sensitive_message`, `commercial_commitment`, `discount`, `crm_record_change`).
   - Edit the JSON arguments if needed and click **Approve & Execute**, **Modify & Approve**, or **Reject**. Regular `agent` users can view but cannot approve/reject.
9. **Conversations (`/dashboard/ai/conversations`):** Browse AI conversation history across `studio`, `whatsapp`, and `routine` channels.
10. **Usage & Credits (`/dashboard/ai/usage`):** View current `credit_balance`, `monthly_credit_allowance`, total tokens consumed, estimated provider cost, recent usage events, and credit ledger transactions.
11. **Settings & Audit (`/dashboard/ai/settings`):** Check default WhatsApp routing, prompt-injection shield status, transcript retention posture, and filterable agency **Audit Log** (`ai_audit_events`).

---

### 3.4 How WhatsApp AI Integration Works (`/dashboard/marketing/whatsapp/inbox`)

1. Incoming Meta webhook hits `POST /api/webhooks/whatsapp` → verifies Meta signature → saves only structural metadata to `whatsapp_webhook_events` and forwards inbound text ephemerally in memory (`ephemeralInboundTexts`).
2. `processSingleWebhookEvent()` updates `whatsapp_contacts.last_inbound_at` and calls `handleInboundWhatsAppAi()`.
3. `handleInboundWhatsAppAi()` verifies:
   - Platform & agency AI enabled (`realty_ai_enabled`)
   - Contact has not opted out (`opted_out = false`)
   - Contact is not paused (`ai_paused = false`, `handoff_status` is not `needs_human` or `assigned`)
   - Inbound text does not contain human-handoff requests (`human`, `agent`, `representative`, `manager`, `call me`, etc.) — if matched, it pauses AI (`ai_paused = true`), marks `needs_human`, pauses `ai_conversations`, and logs an audit event.
4. Invokes the agency's active default WhatsApp AI agent (`runAgentConversationTurn`) using agency knowledge + customer memory + granted skills.
5. `validateAiWhatsAppReplyText()` strips internal prompt delimiters and rejects any suspected secret leak before `evaluateWhatsAppOutboundPolicy()` verifies the 24-hour window (`last_inbound_at`).
6. Enqueues `send_ai_reply` onto `whatsapp_job_queue` (with `idempotency_key: ai_reply:<metaMessageId>`).
7. When drained by `processWhatsAppWebhookQueue()` / `POST /api/internal/ai/worker`, `executeQueuedWhatsAppAiReplyJob()` re-verifies outbound policy, decrypts the agency's WhatsApp access token (`decryptWhatsAppToken`), calls Meta Graph API (`sendWhatsAppTextMessage` or `sendWhatsAppTemplateMessage`), and logs metadata-only records (`ai_generated: true`, `char_count`) to `whatsapp_messages`.
8. Staff can click **Pause AI Replies** or **Resume AI Replies** at any time in **WhatsApp Inbox**.

---

## 4. Security, Privacy & Governance Controls

| Security Requirement | Implementation |
| :--- | :--- |
| **Strict Tenant Isolation** | Server-side `currentUser()` / `requireUser()` + Supabase RLS across every `ai_*` table + `realty_guard_ai_agency_ownership()` database trigger rejecting cross-agency FK references |
| **Prompt Injection Defense** | `buildAgentSystemPrompt()` places customer messages, agency knowledge, and customer memory inside `<untrusted_*>` tags with non-overridable boundary rules; `executeToolCall()` rejects any model-supplied `agency_id` / `agencyId` argument |
| **No Unrestricted Agent Tools** | `FORBIDDEN_TOOL_NAMES` hard-blocks `shell`, `bash`, `sh`, `exec`, `sql`, `raw_sql`, `query_db`, `filesystem`, `read_file`, `write_file`, `browser`, `puppeteer`, `playwright`, and `http_fetch` |
| **Credential Protection** | AES-256-GCM encryption (`lib/crypto/secrets.ts`), column-level `REVOKE SELECT` on `encrypted_api_key`, and sanitized error messages (`sanitizeProviderError`) |
| **CSRF & Cron Protection** | State-changing AI & Admin routes verify same-origin headers (`verifySameOriginRequest` → HTTP `403` on mismatch); `POST /api/internal/ai/worker` uses `crypto.timingSafeEqual` against `CRON_SECRET` |
| **Atomic Metering & Queue Locking** | `realty_deduct_ai_credits()` locks rows with `FOR UPDATE` + deduplicates via `reference_key`; `realty_claim_ai_jobs()` & `realty_claim_whatsapp_jobs()` use `FOR UPDATE SKIP LOCKED` with 5-minute stale-lock recovery |
| **Demo Mode Safeguard** | `NEXT_PUBLIC_DEMO_MODE=true` forces `isGlobalAiEnabled() = false` and rejects AI Studio & Admin APIs (`403`) |

---

## 5. Key Files, Migrations & Cron Quick Reference

### SQL Migrations (`sql/migrations/`)
1. `20270106_ai_platform_foundation.sql` — Feature flag, kill switch, encrypted providers, models, agents, conversations, messages
2. `20270107_ai_skills_gateway_audit.sql` — 10 seeded skills, per-agent grants, idempotent tool execution ledger, audit events
3. `20270108_ai_memory_rag.sql` — Agency & customer memory tables + FTS GIN indexes
4. `20270108b_ai_memory_pgvector.sql` — Optional production `pgvector` embeddings + `realty_match_ai_memory()` RPC
5. `20270109_whatsapp_ai_integration.sql` — `whatsapp_contacts.last_inbound_at`, `ai_paused`, and `'send_ai_reply'` queue job type
6. `20270110_ai_routines_approvals.sql` — `ai_routines`, `ai_routine_runs`, `ai_approval_requests`, `ai_job_queue`, `realty_claim_ai_jobs()`
7. `20270111_ai_metering_credits.sql` — `ai_agency_entitlements`, `ai_credit_ledger`, `ai_usage_events`, `realty_deduct_ai_credits()`, `realty_grant_ai_credits()`
8. `20270112_ai_openrouter_provider.sql` — Adds `'openrouter'` to `ai_providers.provider_key`

### Background Worker Invocation (Schedule Every 1 Minute)
```bash
curl -X POST "https://YOUR_DOMAIN/api/internal/ai/worker" \
  -H "Authorization: Bearer $CRON_SECRET"
```

### API Routes Summary
- **Agency Studio APIs:** `/api/ai/agents`, `/api/ai/agents/[id]`, `/api/ai/agents/[id]/skills`, `/api/ai/skills`, `/api/ai/conversations`, `/api/ai/conversations/[id]`, `/api/ai/memory/agency`, `/api/ai/memory/agency/[id]`, `/api/ai/memory/customer`, `/api/ai/memory/customer/[id]`, `/api/ai/routines`, `/api/ai/routines/[id]`, `/api/ai/approvals`, `/api/ai/approvals/[id]`, `/api/ai/usage`, `/api/ai/audit`
- **Super Admin APIs:** `/api/admin/ai/providers` (providers, live model catalog fetch, models), `/api/admin/ai/metering` (entitlements, credits, global skills, reports)
- **Internal Worker:** `/api/internal/ai/worker`
