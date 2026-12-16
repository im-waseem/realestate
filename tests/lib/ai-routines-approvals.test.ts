import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApprovalRequest, reviewApprovalRequest } from "@/lib/ai/approvals";
import { executeToolCall } from "@/lib/ai/gateway";
import { drainAiJobQueue, enqueueDueScheduledRoutines, triggerRoutinesForEvent } from "@/lib/ai/routines";
import { computeNextCronRun, isWithinQuietHours, parseCronExpression } from "@/lib/ai/routines/cron";
import { runAgentConversationTurn } from "@/lib/ai/runtime/engine";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { POST as workerPostRoute } from "@/app/api/internal/ai/worker/route";
import { processWhatsAppWebhookQueue } from "@/lib/whatsapp/webhook-processor";
import type { User } from "@/lib/db";

vi.mock("server-only", () => ({}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

vi.mock("@/lib/ai/gateway", () => ({
  executeToolCall: vi.fn(),
}));

vi.mock("@/lib/ai/runtime/engine", () => ({
  runAgentConversationTurn: vi.fn(),
}));

vi.mock("@/lib/whatsapp/webhook-processor", () => ({
  processWhatsAppWebhookQueue: vi.fn(),
}));

const mockAdminClient = vi.mocked(createSupabaseAdminClient);
const mockExecuteTool = vi.mocked(executeToolCall);
const mockRunTurn = vi.mocked(runAgentConversationTurn);
const mockDrainWaQueue = vi.mocked(processWhatsAppWebhookQueue);

const agencyAdmin: User = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Aditi Admin",
  email: "aditi@agencya.in",
  role: "agency_admin",
  agency_id: "ag-1",
  agency_status: "approved",
  agency_is_active: true,
  features: {
    home_loans: false,
    loans: false,
    tools: false,
    real_estate_guide: false,
    whatsapp: true,
    ai_agents: true,
  },
};

const regularAgent: User = {
  ...agencyAdmin,
  id: "22222222-2222-4222-8222-222222222222",
  role: "agent",
  name: "Rohan Agent",
};

type Row = Record<string, unknown>;

function setupMockStore(initial: Partial<Record<string, Row[]>> = {}) {
  const tables = new Map<string, Row[]>([
    ["ai_routines", []],
    ["ai_routine_runs", []],
    ["ai_approval_requests", []],
    ["ai_job_queue", []],
    ["ai_audit_events", []],
    ["activity", []],
    ["whatsapp_connections", []],
    ["whatsapp_contacts", []],
    ["whatsapp_templates", []],
    ["whatsapp_contact_consents", []],
    ["whatsapp_job_queue", []],
  ]);

  for (const [k, v] of Object.entries(initial)) {
    tables.set(
      k,
      (v || []).map((r) => ({ ...r })),
    );
  }

  let failRoutineExecution = false;

  function makeQuery(tableName: string) {
    if (!tables.has(tableName)) tables.set(tableName, []);
    const rows = tables.get(tableName)!;
    const predicates: Array<(row: Row) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let limitNum: number | null = null;
    let pendingInsert: Row[] | null = null;
    let pendingUpdate: Row | null = null;

    function filtered() {
      let out = rows.filter((r) => predicates.every((fn) => fn(r)));
      if (orders.length > 0) {
        out = [...out].sort((a, b) => {
          for (const ord of orders) {
            const av = a[ord.col];
            const bv = b[ord.col];
            if (av === bv) continue;
            if (av === undefined || av === null) return 1;
            if (bv === undefined || bv === null) return -1;
            const cmp = av > bv ? 1 : -1;
            return ord.ascending ? cmp : -cmp;
          }
          return 0;
        });
      }
      if (limitNum !== null) out = out.slice(0, limitNum);
      return out;
    }

    function commit(): { data: Row[]; error: { message: string } | null } {
      if (pendingInsert) {
        const inserted: Row[] = [];
        for (const item of pendingInsert) {
          if (
            (tableName === "ai_routine_runs" || tableName === "ai_job_queue") &&
            item.idempotency_key
          ) {
            if (rows.some((r) => r.agency_id === item.agency_id && r.idempotency_key === item.idempotency_key)) {
              return { data: [], error: { message: "duplicate key value violates unique constraint (23505)" } };
            }
          }
          const copy: Row = {
            id: item.id ?? crypto.randomUUID(),
            created_at: item.created_at ?? new Date().toISOString(),
            updated_at: item.updated_at ?? new Date().toISOString(),
            ...item,
          };
          rows.push(copy);
          inserted.push({ ...copy });
        }
        return { data: inserted, error: null };
      }

      if (pendingUpdate) {
        const matched = rows.filter((r) => predicates.every((fn) => fn(r)));
        for (const row of matched) Object.assign(row, pendingUpdate);
        return { data: matched.map((r) => ({ ...r })), error: null };
      }

      return { data: filtered().map((r) => ({ ...r })), error: null };
    }

    const q: Record<string, unknown> = {
      select: () => q,
      insert: (payload: Row | Row[]) => {
        pendingInsert = Array.isArray(payload) ? payload : [payload];
        return q;
      },
      update: (payload: Row) => {
        pendingUpdate = payload;
        return q;
      },
      delete: () => q,
      eq: (col: string, val: unknown) => {
        predicates.push((r) => r[col] === val);
        return q;
      },
      in: (col: string, vals: unknown[]) => {
        predicates.push((r) => vals.includes(r[col]));
        return q;
      },
      lte: (col: string, val: unknown) => {
        predicates.push((r) => {
          const cell = r[col];
          return cell !== null && cell !== undefined && String(cell) <= String(val);
        });
        return q;
      },
      order: (col: string, opts?: { ascending?: boolean }) => {
        orders.push({ col, ascending: opts?.ascending ?? true });
        return q;
      },
      limit: (count: number) => {
        limitNum = count;
        return q;
      },
      maybeSingle: async () => {
        const res = commit();
        return { data: res.data[0] ?? null, error: res.error };
      },
      single: async () => {
        const res = commit();
        if (res.error) return { data: null, error: res.error };
        if (!res.data[0]) return { data: null, error: { message: "Row not found" } };
        return { data: res.data[0], error: null };
      },
      then: (resolve: (val: unknown) => void, reject?: (err: unknown) => void) => {
        Promise.resolve(commit()).then(resolve, reject);
      },
    };
    return q;
  }

  mockAdminClient.mockReturnValue({
    from: (table: string) => makeQuery(table),
    rpc: async (fnName: string, args?: { worker_id?: string }) => {
      if (fnName === "realty_ai_enabled" || fnName === "realty_whatsapp_enabled") {
        return { data: true, error: null };
      }
      if (fnName === "realty_claim_ai_jobs") {
        const queue = tables.get("ai_job_queue") || [];
        const claimed: Row[] = [];
        for (const job of queue) {
          if (job.status === "queued" && Number(job.attempts || 0) < Number(job.max_attempts || 5)) {
            if (failRoutineExecution && job.payload) {
              throw new Error("Simulated transient queue outage");
            }
            job.status = "processing";
            job.attempts = Number(job.attempts || 0) + 1;
            job.locked_by = args?.worker_id || "worker";
            claimed.push({ ...job });
          }
        }
        return { data: claimed, error: null };
      }
      return { data: null, error: { message: `Unexpected rpc ${fnName}` } };
    },
  } as unknown as ReturnType<typeof createSupabaseAdminClient>);

  return {
    tables,
    setFailRoutineExecution(v: boolean) {
      failRoutineExecution = v;
    },
  };
}

describe("Phase 6 — Routines Engine, Human Approvals & Worker Auth", () => {
  const origCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env.CRON_SECRET = origCronSecret;
  });

  it("parses cron expressions, computes timezone-aware next run in Asia/Kolkata, and checks quiet hours", () => {
    expect(() => parseCronExpression("0 10 * * *")).not.toThrow();
    expect(() => parseCronExpression("invalid cron")).toThrow();

    // 2027-01-10T04:00:00Z is 09:30 IST (+05:30). Next `0 10 * * *` Asia/Kolkata is 04:30 UTC!
    const nextRun = computeNextCronRun({
      cronExpression: "0 10 * * *",
      timeZone: "Asia/Kolkata",
      afterDate: new Date("2027-01-10T04:00:00.000Z"),
    });
    expect(nextRun).toBe("2027-01-10T04:30:00.000Z");

    // 22:30 IST = 17:00 UTC -> within quiet hours (20..9 IST)
    expect(
      isWithinQuietHours({
        now: new Date("2027-01-10T17:00:00.000Z"),
        timeZone: "Asia/Kolkata",
        quietStartHour: 20,
        quietEndHour: 9,
      }),
    ).toBe(true);
    // 14:00 IST = 08:30 UTC -> business hours
    expect(
      isWithinQuietHours({
        now: new Date("2027-01-10T08:30:00.000Z"),
        timeZone: "Asia/Kolkata",
        quietStartHour: 20,
        quietEndHour: 9,
      }),
    ).toBe(false);
  });

  it("enforces admin-only review, modify-and-approve execution, rejection, and concurrency guard on approval requests", async () => {
    const store = setupMockStore();
    const created = await createApprovalRequest({
      agencyId: "ag-1",
      agentId: "agent-1",
      skillKey: "site_visit_requests",
      title: "Site visit for Prestige Shantiniketan",
      proposedPayload: { leadId: "lead-1", preferredSlot: "Saturday 11am" },
      rationale: "Customer asked for weekend tour",
    });

    // Regular agent cannot approve/reject
    await expect(
      reviewApprovalRequest({
        agencyId: "ag-1",
        approvalId: created.id,
        reviewerUser: regularAgent,
        decision: "approve",
      }),
    ).rejects.toThrow(/Only agency admins/);

    // Modify & approve forwards edited payload and approvedExecutionToken: true
    mockExecuteTool.mockResolvedValueOnce({
      ok: true,
      status: "executed",
      executionId: "exec-101",
      skillKey: "site_visit_requests",
      data: { scheduled: true },
    });

    const approved = await reviewApprovalRequest({
      agencyId: "ag-1",
      approvalId: created.id,
      reviewerUser: agencyAdmin,
      decision: "modify_approve",
      modifiedPayload: { leadId: "lead-1", preferredSlot: "Sunday 10am" },
      reviewNotes: "Moved to Sunday per advisor calendar",
    });

    expect(approved.status).toBe("executed");
    expect(mockExecuteTool).toHaveBeenCalledWith(
      expect.objectContaining({
        agencyId: "ag-1",
        agentId: "agent-1",
        skillKey: "site_visit_requests",
        arguments: { leadId: "lead-1", preferredSlot: "Sunday 10am" },
        idempotencyKey: `approval:${created.id}`,
        approvedExecutionToken: true,
      }),
    );

    // Duplicate review fails with 409
    await expect(
      reviewApprovalRequest({
        agencyId: "ag-1",
        approvalId: created.id,
        reviewerUser: agencyAdmin,
        decision: "reject",
      }),
    ).rejects.toThrow(/already been processed/);

    const audits = store.tables.get("ai_audit_events")!;
    expect(audits.some((a) => a.event_type === "approval.modified_and_approved")).toBe(true);
    expect(audits.some((a) => a.event_type === "approval.executed")).toBe(true);
  });

  it("enqueues due scheduled routines, enforces WhatsApp template+consent outside 24h, and retries failed jobs", async () => {
    const dueTime = "2027-01-10T04:30:00.000Z";
    const store = setupMockStore({
      ai_routines: [
        {
          id: "rtn-sched-1",
          agency_id: "ag-1",
          agent_id: "agent-1",
          routine_key: "site_visit_reminder",
          name: "Morning Site Visit Reminder",
          description: "",
          trigger_type: "recurring",
          event_name: "site_visit.upcoming",
          cron_expression: "0 10 * * *",
          timezone: "Asia/Kolkata",
          status: "active",
          max_retries: 3,
          config: {
            templateName: "site_visit_reminder",
            templateLanguage: "en",
            consentPurpose: "appointment_notifications",
          },
          next_run_at: dueTime,
        },
        {
          id: "rtn-evt-notify",
          agency_id: "ag-1",
          agent_id: "agent-1",
          routine_key: "agent_notification",
          name: "Advisor Escalation Alert",
          description: "",
          trigger_type: "event",
          event_name: "agent.notify",
          timezone: "Asia/Kolkata",
          status: "active",
          max_retries: 3,
          config: {},
          next_run_at: null,
        },
      ],
      whatsapp_connections: [
        { id: "conn-1", agency_id: "ag-1", connection_status: "connected" },
      ],
      whatsapp_contacts: [
        {
          id: "ct-outside-24h",
          agency_id: "ag-1",
          opted_out: false,
          ai_paused: false,
          last_inbound_at: "2027-01-01T00:00:00.000Z", // expired 24h -> must use template
          linked_lead_id: null,
        },
      ],
      whatsapp_templates: [
        {
          id: "tpl-1",
          agency_id: "ag-1",
          template_name: "site_visit_reminder",
          language: "en",
          approval_status: "APPROVED",
        },
      ],
      whatsapp_contact_consents: [
        {
          id: "con-1",
          agency_id: "ag-1",
          contact_id: "ct-outside-24h",
          purpose: "appointment_notifications",
          consent_status: "granted",
          consent_source: "web_form",
          consent_text_version: "v1",
          consent_timestamp: "2027-01-01T00:00:00.000Z",
          revoked_at: null,
          evidence_reference: "ev-1",
        },
      ],
    });

    // Event trigger queues agent notification
    const evtRes = await triggerRoutinesForEvent({
      agencyId: "ag-1",
      eventName: "agent.notify",
      targetEntityType: "lead",
      targetEntityId: "lead-9",
      idempotencySeed: "seed-1",
      payload: { leadId: "lead-9", message: "High-intent buyer requested Indiranagar tour." },
    });
    expect(evtRes.triggeredCount).toBe(1);

    // Worker drains due recurring + event routines
    const drain = await drainAiJobQueue({
      workerId: "test-worker",
      now: new Date("2027-01-10T04:31:00.000Z"),
    });
    expect(drain.enqueuedScheduled).toBe(1);
    expect(drain.claimed).toBe(2);
    expect(drain.completed).toBe(2);

    // Template queued onto whatsapp_job_queue (did NOT send illegal free-form text outside 24h)
    const waJobs = store.tables.get("whatsapp_job_queue")!;
    expect(waJobs).toHaveLength(1);
    expect(waJobs[0]?.job_type).toBe("send_ai_reply");
    expect(waJobs[0]?.payload).toMatchObject({
      contactId: "ct-outside-24h",
      messageKind: "template",
      templateName: "site_visit_reminder",
      consentPurpose: "appointment_notifications",
    });

    // Agent notification wrote to CRM activity table
    const activities = store.tables.get("activity")!;
    expect(activities).toHaveLength(1);
    expect(String(activities[0]?.actor)).toContain("Advisor Escalation Alert");
    expect(String(activities[0]?.action)).toContain("Indiranagar tour");

    // Recurring routine advanced next_run_at to next day 04:30Z
    const updatedRoutine = store.tables.get("ai_routines")!.find((r) => r.id === "rtn-sched-1");
    expect(updatedRoutine?.next_run_at).toBe("2027-01-11T04:30:00.000Z");

    // Enqueue same minute again does NOT duplicate (scheduled already moved forward)
    const dupCheck = await enqueueDueScheduledRoutines({
      now: new Date("2027-01-10T04:32:00.000Z"),
    });
    expect(dupCheck.enqueued).toBe(0);

    // Failing job execution retries cleanly with exponential backoff -> dead_letter after max_attempts
    store.tables.get("ai_routines")!.push({
      id: "rtn-fail",
      agency_id: "ag-1",
      agent_id: "agent-1",
      routine_key: "followup_reminder",
      name: "Failing Routine",
      trigger_type: "event",
      event_name: "followup.due",
      timezone: "Asia/Kolkata",
      status: "active",
      max_retries: 1,
      config: {},
      failure_count: 0,
    });
    mockRunTurn.mockRejectedValue(new Error("Simulated failure"));
    store.tables.get("ai_job_queue")!.push({
      id: "job-retry-1",
      agency_id: "ag-1",
      routine_id: "rtn-fail",
      routine_run_id: null,
      job_type: "run_routine",
      idempotency_key: "fail:1",
      payload: { routineId: "rtn-fail", contactId: "ct-outside-24h" },
      status: "queued",
      attempts: 1, // will increment to 2 -> hits max_attempts=2 -> dead_letter!
      max_attempts: 2,
    });
    // Force contact within 24h so executeRoutineJob hits mockRunTurn -> throws
    store.tables.get("whatsapp_contacts")![0]!.last_inbound_at = new Date().toISOString();
    const failDrain = await drainAiJobQueue({ now: new Date("2027-01-10T04:32:00.000Z") });
    expect(failDrain.deadLettered).toBe(1);
  });

  it("protects POST /api/internal/ai/worker with timingSafeEqual CRON_SECRET verification", async () => {
    delete process.env.CRON_SECRET;
    const unconfigured = await workerPostRoute(
      new Request("https://nammabhoomi.in/api/internal/ai/worker", { method: "POST" }),
    );
    expect(unconfigured.status).toBe(503);

    process.env.CRON_SECRET = "cron_secret_super_strong_0123456789";
    const badAuth = await workerPostRoute(
      new Request("https://nammabhoomi.in/api/internal/ai/worker", {
        method: "POST",
        headers: { authorization: "Bearer wrong_secret" },
      }),
    );
    expect(badAuth.status).toBe(401);

    setupMockStore();
    mockDrainWaQueue.mockResolvedValueOnce({ claimed: 0, completed: 0, retried: 0, deadLettered: 0 });
    const okRes = await workerPostRoute(
      new Request("https://nammabhoomi.in/api/internal/ai/worker", {
        method: "POST",
        headers: { authorization: "Bearer cron_secret_super_strong_0123456789" },
      }),
    );
    expect(okRes.status).toBe(200);
    const json = (await okRes.json()) as { ok: boolean };
    expect(json.ok).toBe(true);
  });
});
