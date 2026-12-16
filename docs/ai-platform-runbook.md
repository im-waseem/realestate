# NammaBhoomi Native AI Agent Platform — Operational Runbook

## 1. Migration Deployment Order (Supabase PostgreSQL)

Apply additive SQL migrations sequentially after existing CRM & WhatsApp schemas:
1. `sql/migrations/20270106_ai_platform_foundation.sql`
2. `sql/migrations/20270107_ai_skills_gateway_audit.sql`
3. `sql/migrations/20270108_ai_memory_rag.sql`
4. `sql/migrations/20270108b_ai_memory_pgvector.sql` *(production Supabase vector index)*
5. `sql/migrations/20270109_whatsapp_ai_integration.sql`
6. `sql/migrations/20270110_ai_routines_approvals.sql`
7. `sql/migrations/20270111_ai_metering_credits.sql`

All migrations are idempotent and reload PostgREST schema caches (`NOTIFY pgrst, 'reload schema'`).

---

## 2. Required Environment Variables

| Variable | Purpose |
| :--- | :--- |
| `WHATSAPP_TOKEN_ENCRYPTION_KEY` | Primary 32-byte AES-256-GCM key for Meta WhatsApp tokens (and fallback for AI keys) |
| `AI_TOKEN_ENCRYPTION_KEY` | Optional dedicated 32-byte AES-256-GCM key for `ai_providers.encrypted_api_key` |
| `AI_TOKEN_ENCRYPTION_KEYS_JSON` / `AI_TOKEN_ENCRYPTION_ACTIVE_VERSION` | Optional key ring for zero-downtime key rotation |
| `CRON_SECRET` | Minimum 16-char shared Bearer token authenticating `POST /api/internal/ai/worker` |

---

## 3. Background Worker Scheduling

Configure Vercel Cron / external scheduler to invoke every 1 minute:

```bash
curl -X POST "https://YOUR_DOMAIN/api/internal/ai/worker" \
  -H "Authorization: Bearer $CRON_SECRET"
```

This single endpoint:
1. Enqueues due `scheduled` and `recurring` routines (`enqueueDueScheduledRoutines()`).
2. Claims and runs `ai_job_queue` tasks via `realty_claim_ai_jobs()` (exponential backoff + dead-lettering + 5m stale lock reclaim).
3. Drains `whatsapp_job_queue` (`processWhatsAppWebhookQueue()`), including `send_ai_reply` outbound deliveries.

---

## 4. Platform Governance & Emergency Procedures

- **Global Emergency Pause:** Navigate to `/dashboard/admin/ai` as `super_admin` and click **Pause Platform AI** (`platform_settings.ai_platform_enabled = { enabled: false }`). Immediately halts Studio turns, Tool Gateway calls, WhatsApp AI replies, and routine runs platform-wide while preserving existing CRM & manual WhatsApp functionality.
- **Per-Agency Enablement:** Enable or revoke the `ai_agents` feature flag on any approved agency at `/dashboard/admin/agencies`.
- **Agency WhatsApp Human Handoff:** In `/dashboard/marketing/whatsapp/inbox`, click **Pause AI Replies** or **Resume AI Replies** on any thread, or assign the contact to human staff (`handoff_status = 'needs_human'` / `'assigned'`). Customers sending human escalation keywords (`"human"`, `"agent"`, `"call me"`, etc.) automatically trigger `ai_paused = true`.
- **Credit Allocation:** Use `/dashboard/admin/ai` (**Manage Agency AI Credits & Tiers**) to grant monthly allowances, top-ups, or suspend an agency's entitlement cleanly.
