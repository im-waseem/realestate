# WhatsApp Privacy-Aware Conversation Storage & Agency Inbox Model

## 1. Existing Privacy Boundary (Phase D)
Phase D intentionally avoids storing customer chat bodies or private media binary/URLs in `whatsapp_webhook_events.event_payload` and `whatsapp_messages.content_metadata`:
- `whatsapp_webhook_events` stores only `{ meta_message_id, sender_raw, sender_profile_name, message_type, timestamp, opt_out_detected, opt_out_detector, opt_out_reason, content_metadata }`.
- `whatsapp_messages.content_metadata` stores only non-sensitive metadata `{ has_text, char_count, has_media, media_mime_type, has_interactive_reply, opt_out_detected }`.
- Inbound opt-out phrases (`STOP`, `UNSUBSCRIBE`, configured agency phrases, etc.) are classified in memory during webhook intake before discarding the raw text body.

## 2. Explicit Phase E Conversation Display Strategy
NammaBhoomi Phase E preserves this minimal-storage architecture and does **not** silently begin persisting customer free-form text messages:
- The Agency Inbox (`/dashboard/marketing/whatsapp/inbox`) surfaces:
  - Contact identification (`whatsapp_contacts`: display name, E.164 phone number, customer category, opt-out badge).
  - Connected agency WhatsApp number (`whatsapp_connections`: `display_phone_number`, `verified_name`).
  - Structured metadata timeline (`whatsapp_messages`): direction (`inbound` / `outbound`), message type (`text`, `image`, `document`, `template`, `interactive`), text character count indicator (`e.g. Inbound text · 42 chars`), media MIME badge (`e.g. image/jpeg`), opt-out trigger badge, template name, delivery status (`sent` / `delivered` / `read` / `failed`), and timestamps.
  - Linked CRM enquiry context (`leads`: status, requirements, assigned agent) when a contact shares a normalized phone number with an agency lead.
  - Human handoff workflow (`handoff_status`: `none` → `needs_human` → `assigned` → `resolved`) and agency teammate assignment (`assigned_to`) enforced via tenant isolation.

## 3. Future Opt-In Body Retention (Out of Scope for Phase E)
If agencies later require encrypted conversational transcript storage for live support chat, it will be introduced as an explicit per-agency opt-in setting with encrypted retention windows rather than silent plaintext logging.
