import type { AiRoutineEventName, AiRoutineKey, AiRoutineTriggerType } from "@/lib/ai/types";

export type RoutinePreset = {
  routineKey: Exclude<AiRoutineKey, "">;
  name: string;
  description: string;
  triggerType: AiRoutineTriggerType;
  eventName: AiRoutineEventName | null;
  cronExpression: string | null;
  defaultConfig: Record<string, unknown>;
};

export const INITIAL_REAL_ESTATE_ROUTINES: readonly RoutinePreset[] = [
  {
    routineKey: "new_enquiry_response",
    name: "New Enquiry Instant Response",
    description:
      "Qualifies incoming enquiries immediately and queues an approved WhatsApp welcome or text reply within the 24h window.",
    triggerType: "event",
    eventName: "lead.created",
    cronExpression: null,
    defaultConfig: {
      consentPurpose: "service_updates",
      templateName: "new_enquiry_welcome",
      templateLanguage: "en",
      instruction:
        "Welcome the prospect warmly, confirm their requirement, and share up to 2 relevant properties from agency inventory.",
    },
  },
  {
    routineKey: "after_hours_response",
    name: "After-Hours WhatsApp Auto-Responder",
    description:
      "Responds outside agency working hours in the configured timezone, captures requirements, and promises callback next morning.",
    triggerType: "event",
    eventName: "whatsapp.after_hours",
    cronExpression: null,
    defaultConfig: {
      quietStartHour: 20,
      quietEndHour: 9,
      consentPurpose: "service_updates",
      instruction:
        "Acknowledge the after-hours message politely, answer any straightforward property FAQ, and note an advisor will follow up during business hours.",
    },
  },
  {
    routineKey: "followup_reminder",
    name: "Daily Follow-Up Reminders",
    description:
      "Checks leads with pending follow-ups or high priority daily and sends approved WhatsApp reminders within consent & template policy.",
    triggerType: "recurring",
    eventName: "followup.due",
    cronExpression: "0 10 * * *",
    defaultConfig: {
      consentPurpose: "service_updates",
      templateName: "followup_checkin",
      templateLanguage: "en",
      maxLeadsPerRun: 10,
      instruction:
        "Draft a courteous follow-up checking if they would like updated availability or a site visit slot.",
    },
  },
  {
    routineKey: "inactive_lead_followup",
    name: "Inactive Lead Re-Engagement",
    description:
      "Identifies enquiries untouched for 7+ days and re-engages opted-in leads using an approved WhatsApp template.",
    triggerType: "recurring",
    eventName: "lead.inactive",
    cronExpression: "0 11 * * *",
    defaultConfig: {
      inactivityDays: 7,
      consentPurpose: "property_marketing",
      templateName: "inactive_lead_reconnect",
      templateLanguage: "en",
      maxLeadsPerRun: 10,
      instruction:
        "Re-engage gently based on saved customer memory preferences without pushy sales language.",
    },
  },
  {
    routineKey: "site_visit_reminder",
    name: "Site Visit Reminders",
    description:
      "Sends timely reminders to customers scheduled in visit_scheduled stage respecting appointment notification consent and Meta templates.",
    triggerType: "recurring",
    eventName: "site_visit.upcoming",
    cronExpression: "0 9 * * *",
    defaultConfig: {
      consentPurpose: "appointment_notifications",
      templateName: "site_visit_reminder",
      templateLanguage: "en",
      maxLeadsPerRun: 10,
      instruction:
        "Confirm date, location readiness, and offer human advisor contact if timings need adjustment.",
    },
  },
  {
    routineKey: "agent_notification",
    name: "Internal Agent Escalation Alerts",
    description:
      "Summarizes hot leads, site visit requests, or pending human handoffs and logs actionable staff notifications in CRM activity.",
    triggerType: "event",
    eventName: "agent.notify",
    cronExpression: null,
    defaultConfig: {
      notifyAdmins: true,
      instruction:
        "Create a concise summary of lead priority, budget, preferred locality, and next recommended action for the assigned advisor.",
    },
  },
] as const;
