export type WhatsAppConnectionStatus =
  | "pending"
  | "connected"
  | "permission_revoked"
  | "token_expired"
  | "disconnected"
  | "error";

export type WhatsAppTemplateCategory = "MARKETING" | "UTILITY" | "AUTHENTICATION";

export type WhatsAppTemplateApprovalStatus =
  | "APPROVED"
  | "PENDING"
  | "REJECTED"
  | "PAUSED"
  | "DISABLED"
  | "IN_APPEAL"
  | "LIMIT_EXCEEDED"
  | "DELETED";

export type WhatsAppConsentPurpose =
  | "property_marketing"
  | "new_property_alerts"
  | "appointment_notifications"
  | "service_updates";

export type WhatsAppConsentStatus = "granted" | "denied" | "revoked" | "pending";

export type WhatsAppCampaignStatus =
  | "draft"
  | "scheduled"
  | "queued"
  | "processing"
  | "paused"
  | "completed"
  | "cancelled"
  | "failed";

export type WhatsAppRecipientStatus =
  | "pending"
  | "queued"
  | "sending"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "skipped"
  | "cancelled";

export type WhatsAppMessageDirection = "outbound" | "inbound";

export type WhatsAppMessageType =
  | "template"
  | "text"
  | "image"
  | "document"
  | "interactive"
  | "button"
  | "reaction"
  | "unknown";

export type WhatsAppDeliveryStatus =
  | "queued"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "received";

export type WhatsAppAutomationTriggerType =
  | "new_enquiry_received"
  | "new_property_published"
  | "new_matching_property"
  | "site_visit_scheduled"
  | "site_visit_completed"
  | "customer_opt_out"
  | "customer_reply"
  | "campaign_status_update";

export type WhatsAppAutomationActionType =
  | "send_approved_template"
  | "create_campaign_draft"
  | "create_follow_up_task"
  | "suppress_contact"
  | "assign_inbox_reply"
  | "notify_agency_admin";

export type WhatsAppJobType =
  | "send_campaign_message"
  | "process_webhook_event"
  | "sync_templates"
  | "send_ai_reply";

export type WhatsAppJobStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "dead_letter"
  | "cancelled";

export type WhatsAppProviderId =
  | "meta_cloud"
  | "interakt"
  | "aisensy"
  | "wati"
  | "gupshup"
  | "msg91"
  | "gallabox";

export type WhatsAppConnectionSafe = {
  id: string;
  agency_id: string;
  provider: WhatsAppProviderId;
  connection_label?: string;
  provider_account_id?: string;
  webhook_secret_key_version?: string;
  webhook_path_token?: string | null;
  provider_config?: Record<string, unknown>;
  is_primary: boolean;
  meta_business_id: string;
  waba_id: string;
  phone_number_id: string;
  display_phone_number: string;
  verified_name: string;
  token_key_version: string;
  token_expires_at: string | null;
  connection_status: WhatsAppConnectionStatus;
  phone_number_status: string;
  quality_rating: string;
  messaging_limit_tier: string;
  webhook_subscribed: boolean;
  last_sync_at: string | null;
  last_error: string;
  connected_by: string | null;
  disconnected_by: string | null;
  created_at: string;
  updated_at: string;
  disconnected_at: string | null;
};

export type WhatsAppConnection = WhatsAppConnectionSafe & {
  encrypted_access_token: string;
  encrypted_webhook_secret?: string;
};

export type WhatsAppTemplate = {
  id: string;
  agency_id: string;
  connection_id: string;
  meta_template_id: string;
  template_name: string;
  category: WhatsAppTemplateCategory;
  language: string;
  components: Record<string, unknown>[];
  approval_status: WhatsAppTemplateApprovalStatus;
  rejection_reason: string;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
};

export type WhatsAppContact = {
  id: string;
  agency_id: string;
  phone_number: string;
  name: string;
  source: "manual" | "csv_import" | "enquiry" | "inbound_whatsapp" | "qr_catalog" | "other";
  tags: string[];
  customer_type: "buyer" | "tenant" | "seller" | "landlord" | "investor" | "other";
  preferred_locations: string[];
  budget_min: number | null;
  budget_max: number | null;
  property_preferences: Record<string, unknown>;
  opted_out: boolean;
  opted_out_at: string | null;
  linked_lead_id: string | null;
  assigned_to: string | null;
  handoff_status: "none" | "needs_human" | "assigned" | "resolved";
  handoff_requested_at: string | null;
  handoff_resolved_at: string | null;
  last_inbound_at?: string | null;
  ai_paused?: boolean;
  created_at: string;
  updated_at: string;
};

export type WhatsAppContactConsent = {
  id: string;
  agency_id: string;
  contact_id: string;
  channel: "whatsapp";
  purpose: WhatsAppConsentPurpose;
  consent_status: WhatsAppConsentStatus;
  consent_source:
    | "web_form"
    | "qr_intake"
    | "written_form"
    | "whatsapp_opt_in"
    | "whatsapp_stop"
    | "admin_recorded"
    | "other";
  consent_text_version: string;
  consent_timestamp: string;
  revoked_at: string | null;
  evidence_reference: string;
  recorded_by: string | null;
  created_at: string;
};

export type WhatsAppCampaign = {
  id: string;
  agency_id: string;
  connection_id: string;
  name: string;
  campaign_type: "property_promotion" | "new_listing_alert" | "follow_up" | "announcement";
  selected_template_id: string | null;
  property_id: string | null;
  audience_configuration: Record<string, unknown>;
  variable_mapping: Record<string, unknown>;
  compliance_confirmed: boolean;
  compliance_confirmed_at: string | null;
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  campaign_status: WhatsAppCampaignStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type WhatsAppCampaignRecipient = {
  id: string;
  agency_id: string;
  campaign_id: string;
  contact_id: string;
  phone_number_snapshot: string;
  recipient_status: WhatsAppRecipientStatus;
  idempotency_key: string;
  meta_message_id: string | null;
  error_code: string;
  error_message: string;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  failed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type WhatsAppMessage = {
  id: string;
  agency_id: string;
  connection_id: string;
  contact_id: string | null;
  campaign_id: string | null;
  direction: WhatsAppMessageDirection;
  meta_message_id: string | null;
  message_type: WhatsAppMessageType;
  template_name: string;
  content_metadata: Record<string, unknown>;
  delivery_status: WhatsAppDeliveryStatus;
  error_code: string;
  error_message: string;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  failed_at: string | null;
  received_at: string | null;
  created_at: string;
};

export type WhatsAppWebhookEvent = {
  id: string;
  dedup_key: string;
  agency_id: string | null;
  connection_id: string | null;
  phone_number_id: string;
  waba_id: string;
  event_type: string;
  event_payload: Record<string, unknown>;
  processing_status: "pending" | "processing" | "processed" | "failed" | "ignored";
  retry_count: number;
  error_message: string;
  received_at: string;
  processed_at: string | null;
};

export type WhatsAppAutomationRule = {
  id: string;
  agency_id: string;
  connection_id: string | null;
  rule_name: string;
  trigger_type: WhatsAppAutomationTriggerType;
  rule_configuration: Record<string, unknown>;
  action_type: WhatsAppAutomationActionType;
  action_configuration: Record<string, unknown>;
  enabled: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type WhatsAppAuditLog = {
  id: string;
  agency_id: string | null;
  actor_id: string | null;
  actor_role: string;
  event_type: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type WhatsAppJobQueueItem = {
  id: string;
  agency_id: string;
  connection_id: string;
  campaign_id: string | null;
  recipient_id: string | null;
  job_type: WhatsAppJobType;
  idempotency_key: string;
  payload: Record<string, unknown>;
  status: WhatsAppJobStatus;
  attempts: number;
  max_attempts: number;
  run_after: string;
  locked_at: string | null;
  locked_by: string;
  last_error: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export const CUSTOMER_TYPES = ["buyer", "tenant", "seller", "landlord", "investor", "other"] as const;

export const CONSENT_PURPOSES = [
  "property_marketing",
  "new_property_alerts",
  "appointment_notifications",
  "service_updates",
] as const;

export const CONSENT_SOURCES = [
  "web_form",
  "qr_intake",
  "written_form",
  "whatsapp_opt_in",
  "admin_recorded",
  "other",
] as const;

export type ContactLatestConsentMap = Record<
  WhatsAppConsentPurpose,
  {
    consent_status: WhatsAppConsentStatus | "none";
    consent_source: string;
    consent_text_version: string;
    consent_timestamp: string | null;
    revoked_at: string | null;
    evidence_reference: string;
  }
>;

export type EnrichedWhatsAppContact = WhatsAppContact & {
  consents: ContactLatestConsentMap;
  consentHistory: WhatsAppContactConsent[];
  linkedLead: {
    id: string;
    name: string;
    status: string;
    assigned_to: string | null;
  } | null;
  assigneeName: string | null;
  latestMessage: {
    direction: "inbound" | "outbound";
    message_type: string;
    delivery_status: string;
    timestamp: string;
    opt_out_detected: boolean;
  } | null;
};

export type CsvImportPreviewRow = {
  rowNumber: number;
  name: string;
  rawPhone: string;
  e164Phone: string;
  customerType: (typeof CUSTOMER_TYPES)[number];
  tags: string[];
  preferredLocations: string[];
  budgetMin: number | null;
  budgetMax: number | null;
  propertyType: string;
  bedrooms: number | null;
  linkedLeadId: string | null;
  status: "valid" | "duplicate_existing" | "duplicate_in_csv" | "invalid";
  reason?: string;
};
