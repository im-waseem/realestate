# NammaBhoomi — WhatsApp Production Operations & Security Runbook

## 1. Environment Variables Reference

| Variable | Required | Exposure | Description |
| :--- | :--- | :--- | :--- |
| `META_APP_ID` | Yes | Server (`FB.init` passes to client) | Meta Developer App ID. |
| `META_APP_SECRET` | Yes | **Server-only** | Meta App Secret used for OAuth `/oauth/access_token` code exchange. |
| `META_CONFIG_ID` | Yes | Server (passed non-secret in `/connect`) | Facebook Login for Business Embedded Signup v4 Configuration ID. |
| `META_GRAPH_API_VERSION` | Yes (`v21.0` default) | Server | Meta Graph API version (`^v\d+\.\d+$`, e.g. `v21.0` / `v22.0`). |
| `META_WEBHOOK_VERIFY_TOKEN` | Yes (>= 8 chars) | **Server-only** | Shared secret for `GET /api/webhooks/whatsapp` challenge handshake. |
| `META_WEBHOOK_APP_SECRET` | Recommended | **Server-only** | HMAC secret for `X-Hub-Signature-256`; falls back to `META_APP_SECRET`. |
| `WHATSAPP_TOKEN_ENCRYPTION_KEY` | Yes (32 bytes) | **Server-only** | AES-256-GCM primary `v1` key (64 hex chars or 44-char base64). Generate via `openssl rand -hex 32`. |
| `WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON` | During rotation | **Server-only** | JSON map of versioned keys, e.g. `{"v1":"...","v2":"..."}`. |
| `WHATSAPP_TOKEN_ENCRYPTION_ACTIVE_VERSION` | Optional | **Server-only** | Explicit active encryption version (defaults to highest numeric `vN`). |
| `APP_BASE_URL` | Yes | Server | Canonical public HTTPS origin (`https://nammabhoomi.in`). |

Never expose any `META_*_SECRET`, `WHATSAPP_TOKEN_ENCRYPTION_*`, or `SUPABASE_SERVICE_ROLE_KEY` via `NEXT_PUBLIC_*`.

---

## 2. Meta Developer Console & Approval Prerequisites

1. **Meta Business Portfolio**: Complete Meta Business Verification under Business Settings.
2. **Tech Provider Onboarding**: Enroll the NammaBhoomi Meta Business App as a WhatsApp Business Tech Provider.
3. **Embedded Signup v4 Configuration (`META_CONFIG_ID`)**:
   - Navigate to **Facebook Login for Business → Configurations**.
   - Create a configuration selecting WhatsApp Embedded Signup permissions **only**:
     - `whatsapp_business_management`
     - `whatsapp_business_messaging`
4. **Client OAuth Settings**:
   - Enable **Client OAuth Login**, **Web OAuth Login**, **Enforce HTTPS**, **Use Strict Mode for Redirect URIs**, and **Login with the JavaScript SDK**.
   - Add `https://nammabhoomi.in` to **Allowed Domains for the JavaScript SDK** and **Valid OAuth Redirect URIs**.
5. **App Review**: Obtain **Advanced Access** for `whatsapp_business_management` and `whatsapp_business_messaging` before onboarding external agencies in Live Mode.
6. **Webhook Configuration**:
   - Set **Callback URL** to `https://nammabhoomi.in/api/webhooks/whatsapp` and **Verify Token** to match `META_WEBHOOK_VERIFY_TOKEN`.
   - Subscribe to fields: `messages`, `message_template_status_update`, `phone_number_quality_update`, `phone_number_name_update`, `account_update`, `account_alerts`.

---

## 3. Staging-to-Production Rollout Procedure

1. **Pre-migration**: Verify `NEXT_PUBLIC_DEMO_MODE=false` and back up Supabase PostgreSQL.
2. **Apply SQL Migrations in Strict Order** (Supabase SQL Editor as `postgres`):
   1. `sql/migrations/20270103_whatsapp_multi_tenant.sql`
   2. `sql/migrations/20270104_whatsapp_inbox_handoff.sql`
   3. `sql/migrations/20270105_whatsapp_hardening.sql`
3. **Validate Database State**:
   - Verify RLS is enabled on all `whatsapp_*` and `platform_settings` tables.
   - Confirm `whatsapp_enabled` exists in `public.platform_settings` (`{"enabled": true}`).
   - Verify `whatsapp_connections` grants `SELECT` without `encrypted_access_token` to `authenticated`.
4. **Deploy Application & Verify Webhook Handshake**:
   - Deploy Next.js app.
   - Trigger Meta Webhook **"Verify and Save"** in App Dashboard (`GET /api/webhooks/whatsapp` must return HTTP `200` + challenge).
5. **Pilot Agency Canary**:
   - Enable `WhatsApp Business integration` for one approved pilot agency in Super Admin → Agencies → Feature access.
   - Connect a Meta test number at `/dashboard/settings/integrations/whatsapp`, run **Refresh readiness**, verify **Webhook: Subscribed**, sync templates at `/dashboard/marketing/whatsapp/templates`, and send a test `STOP` message to the test number to verify instant opt-out suppression at `/dashboard/marketing/whatsapp/contacts` and `/dashboard/marketing/whatsapp/inbox`.

---

## 4. Health Checks & Monitoring Queries

Run these read-only diagnostics in Supabase SQL Editor (`postgres`) to monitor queue health and integration state:

```sql
-- 1. Unhealthy or disconnected agency connections
SELECT id, agency_id, waba_id, phone_number_id, connection_status, webhook_subscribed, quality_rating, last_sync_at, last_error
FROM public.whatsapp_connections
WHERE connection_status IN ('token_expired', 'permission_revoked', 'error')
   OR (connection_status = 'connected' AND webhook_subscribed = FALSE);

-- 2. Stale or dead-lettered durable queue jobs
SELECT status, count(*) AS job_count, min(created_at) AS oldest_job
FROM public.whatsapp_job_queue
WHERE status IN ('queued', 'processing', 'failed', 'dead_letter')
GROUP BY status;

-- 3. Failed or quarantined webhook events in last 24 hours
SELECT processing_status, event_type, count(*) AS events
FROM public.whatsapp_webhook_events
WHERE received_at >= NOW() - INTERVAL '24 hours'
GROUP BY processing_status, event_type
ORDER BY events DESC;
```

**Alert Thresholds:**
- Any row entering `whatsapp_job_queue.status = 'dead_letter'`.
- `whatsapp_job_queue` jobs remaining `'queued'` > 5 minutes.
- Spike in `processing_status = 'ignored'` (potential misconfigured WABA or unverified foreign traffic).
- Any connection transitioning to `token_expired` or `permission_revoked` (instruct owning `agency_admin` to click **Reconnect**).

---

## 5. Key Rotation Procedure (`WHATSAPP_TOKEN_ENCRYPTION_KEY`)

1. Generate a new 32-byte key: `openssl rand -hex 32`.
2. Deploy with both keys configured so existing `v1` ciphertext remains decryptable while new encryptions use `v2`:
   ```env
   WHATSAPP_TOKEN_ENCRYPTION_KEY=<existing_v1_hex_key>
   WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON={"v1":"<existing_v1_hex_key>","v2":"<new_v2_hex_key>"}
   WHATSAPP_TOKEN_ENCRYPTION_ACTIVE_VERSION=v2
   ```
3. Run an offline re-encryption maintenance job (server-side `service_role`) iterating `whatsapp_connections WHERE token_key_version = 'v1' AND connection_status <> 'disconnected'`, decrypting with `{ aad: "${agency_id}:${id}" }`, re-encrypting under `v2` with the same AAD, and updating `encrypted_access_token` and `token_key_version = 'v2'`.
4. Once zero active rows reference `v1`, retire `v1` from `WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON` and set `WHATSAPP_TOKEN_ENCRYPTION_KEY` to the active key (updating JSON map to `{"v2":"..."}`).

---

## 6. Incident Response Playbook

- **Global Emergency Kill Switch** (halts all WhatsApp APIs, dashboard pages, and queue claiming immediately without touching agency data):
  ```sql
  UPDATE public.platform_settings
  SET value = '{"enabled": false}'::jsonb, updated_at = NOW()
  WHERE key = 'whatsapp_enabled';
  ```
- **Single-Agency Isolation**: Disable `whatsapp` in Super Admin → Agencies → Feature access (`features.whatsapp = false`), or suspend/deactivate the agency (`agencies.status = 'suspended'` or `is_active = false`).
- **Compromised Meta App Secret / Webhook Secret**:
  1. Rotate App Secret in Meta App Dashboard immediately.
  2. Update `META_APP_SECRET` and `META_WEBHOOK_APP_SECRET` in hosting environment and redeploy.
  3. Trigger `disconnect` or force `connection_status = 'token_expired'` on affected connections so agencies re-authorize fresh tokens via Embedded Signup v4.
