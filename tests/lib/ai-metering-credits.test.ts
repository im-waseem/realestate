import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as adminMeteringGet, POST as adminMeteringPost } from "@/app/api/admin/ai/metering/route";
import { GET as agencyUsageGet } from "@/app/api/ai/usage/route";
import {
  calculateUsageMetrics,
  checkAgencyCreditPreflight,
  recordUsageAndDeductCredits,
} from "@/lib/ai/metering";
import { currentUser } from "@/lib/auth";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

vi.mock("server-only", () => ({}));

vi.mock("@/lib/auth", () => ({
  currentUser: vi.fn(),
  requireUser: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

const mockCurrentUser = vi.mocked(currentUser);
const mockAdminClient = vi.mocked(createSupabaseAdminClient);

const SUPER_ADMIN_ID = "00000000-0000-0000-0000-000000000001";
const AGENCY_A_ADMIN_ID = "00000000-0000-0000-0000-000000000002";
const AGENCY_B_ADMIN_ID = "00000000-0000-0000-0000-000000000003";

async function setupMeteringDb() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE SCHEMA storage;
    CREATE TABLE auth.users(id uuid primary key, email text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
    CREATE TABLE storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE storage.objects(id uuid primary key, bucket_id text, name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  `);

  const readSql = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8").replace(/^\uFEFF/, "");

  await db.exec(readSql("sql/schema/postgres.sql"));
  await db.exec(readSql("sql/migrations/20261210_real_estate_guide_feature.sql"));
  await db.exec(readSql("sql/migrations/20270103_whatsapp_multi_tenant.sql"));
  await db.exec(readSql("sql/migrations/20270104_whatsapp_inbox_handoff.sql"));
  await db.exec(readSql("sql/migrations/20270105_whatsapp_hardening.sql"));
  await db.exec(readSql("sql/migrations/20270106_ai_platform_foundation.sql"));
  await db.exec(readSql("sql/migrations/20270107_ai_skills_gateway_audit.sql"));
  await db.exec(readSql("sql/migrations/20270108_ai_memory_rag.sql"));
  await db.exec(readSql("sql/migrations/20270109_whatsapp_ai_integration.sql"));
  await db.exec(readSql("sql/migrations/20270110_ai_routines_approvals.sql"));

  const migration = readSql("sql/migrations/20270111_ai_metering_credits.sql");
  await db.exec(migration);
  await db.exec(migration);

  await db.exec(`
    INSERT INTO auth.users (id, email) VALUES
      ('${SUPER_ADMIN_ID}', 'demo.admin@example.com'),
      ('${AGENCY_A_ADMIN_ID}', 'agency1@example.com'),
      ('${AGENCY_B_ADMIN_ID}', 'agency2@example.com');
  `);

  await db.exec(readSql("sql/seeds/demo-data.postgres.sql"));

  await db.exec(`
    SET request.jwt.claim.sub = '${SUPER_ADMIN_ID}';
    SET ROLE authenticated;
    UPDATE public.agencies SET status = 'approved', is_active = TRUE WHERE id IN ('demo-agency-1', 'demo-agency-2');
    UPDATE public.agencies
    SET features = jsonb_set(features, '{ai_agents}', 'true'::jsonb, TRUE)
    WHERE id IN ('demo-agency-1', 'demo-agency-2');
    RESET ROLE;
  `);

  return db;
}

describe("Phase 7 — Usage Metering, Atomic Credits & Control Plane", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("enforces atomic credit deduction without overdrafts, idempotent replays, and RLS isolation in PostgreSQL", async () => {
    const db = await setupMeteringDb();

    // Super admin grants 10 credits to demo-agency-1
    await db.exec(`RESET ROLE; SET request.jwt.claim.sub = '${SUPER_ADMIN_ID}'; SET ROLE authenticated;`);
    const grantRes = await db.query<{ credit_balance: string }>(
      `SELECT * FROM public.realty_grant_ai_credits('demo-agency-1', 10, 'monthly_grant', 'grant:jan-2027', 'Initial monthly grant', '${SUPER_ADMIN_ID}', 1000, 'growth')`,
    );
    expect(Number(grantRes.rows[0]?.credit_balance)).toBe(10);

    // Non-super-admin (agency admin) cannot grant themselves credits
    await db.exec(`RESET ROLE; SET request.jwt.claim.sub = '${AGENCY_A_ADMIN_ID}'; SET ROLE authenticated;`);
    await expect(
      db.query(
        `SELECT * FROM public.realty_grant_ai_credits('demo-agency-1', 500, 'admin_topup', 'hack:1')`,
      ),
    ).rejects.toThrow(/Only platform super admins/);

    // Agency B cannot see Agency A's entitlements or ledger
    await db.exec(`RESET ROLE; SET request.jwt.claim.sub = '${AGENCY_B_ADMIN_ID}'; SET ROLE authenticated;`);
    const bEnt = await db.query("SELECT * FROM public.ai_agency_entitlements");
    expect(bEnt.rows).toHaveLength(0);
    const bLedger = await db.query("SELECT * FROM public.ai_credit_ledger");
    expect(bLedger.rows).toHaveLength(0);

    // Concurrent 6-credit deductions against 10-credit balance as service_role -> exactly 1 allowed, 2 denied
    await db.exec(`RESET ROLE; SET ROLE service_role;`);
    const concurrentResults = await Promise.all([
      db.query<{ allowed: boolean; deducted: boolean; balance_after: string; reason: string; idempotent_replay: boolean }>(
        `SELECT * FROM public.realty_deduct_ai_credits('demo-agency-1', 6, 'turn:1', 'Turn 1')`,
      ),
      db.query<{ allowed: boolean; deducted: boolean; balance_after: string; reason: string; idempotent_replay: boolean }>(
        `SELECT * FROM public.realty_deduct_ai_credits('demo-agency-1', 6, 'turn:2', 'Turn 2')`,
      ),
      db.query<{ allowed: boolean; deducted: boolean; balance_after: string; reason: string; idempotent_replay: boolean }>(
        `SELECT * FROM public.realty_deduct_ai_credits('demo-agency-1', 6, 'turn:3', 'Turn 3')`,
      ),
    ]);

    const rows = concurrentResults.map((r) => r.rows[0]!);
    expect(rows.filter((r) => r.allowed)).toHaveLength(1);
    expect(rows.filter((r) => !r.allowed && r.reason === "insufficient_credits")).toHaveLength(2);

    // Replaying identical reference_key `'turn:1'` does not double charge
    const replayRes = await db.query<{ allowed: boolean; deducted: boolean; balance_after: string; idempotent_replay: boolean }>(
      `SELECT * FROM public.realty_deduct_ai_credits('demo-agency-1', 6, 'turn:1', 'Turn 1')`,
    );
    expect(replayRes.rows[0]?.allowed).toBe(true);
    expect(replayRes.rows[0]?.deducted).toBe(false);
    expect(replayRes.rows[0]?.idempotent_replay).toBe(true);
    expect(Number(replayRes.rows[0]?.balance_after)).toBe(4);
  }, 90_000);

  it("computes usage costs, enforces credit preflight, and logs usage events accurately", async () => {
    const metrics = calculateUsageMetrics({
      usage: { prompt_tokens: 1500, completion_tokens: 500, total_tokens: 2000 },
      creditsPer1kTokens: 1.5,
      inputCostPer1m: 0.15,
      outputCostPer1m: 0.6,
    });
    expect(metrics.totalTokens).toBe(2000);
    expect(metrics.creditsCharged).toBe(3);
    expect(metrics.estimatedCostUsd).toBe(0.000525);

    const usageRows: Array<Record<string, unknown>> = [];
    const auditRows: Array<Record<string, unknown>> = [];
    let balance = 10;

    mockAdminClient.mockReturnValue({
      from: (table: string) => {
        const q: Record<string, unknown> = {
          select: () => q,
          eq: () => q,
          insert: (payload: Record<string, unknown>) => {
            if (table === "ai_usage_events") usageRows.push(payload);
            if (table === "ai_audit_events") auditRows.push(payload);
            return q;
          },
          maybeSingle: async () => {
            if (table === "ai_agency_entitlements") {
              return {
                data: {
                  agency_id: "ag-1",
                  is_active: true,
                  enforce_credit_limit: true,
                  credit_balance: balance,
                },
                error: null,
              };
            }
            return { data: null, error: null };
          },
          then: (resolve: (v: unknown) => void) => Promise.resolve({ data: [], error: null }).then(resolve),
        };
        return q;
      },
      rpc: async (fn: string, args: { credits_amount: number }) => {
        if (fn === "realty_deduct_ai_credits") {
          if (balance < args.credits_amount) {
            return {
              data: [{ allowed: false, deducted: false, balance_after: balance, reason: "insufficient_credits" }],
              error: null,
            };
          }
          balance -= args.credits_amount;
          return {
            data: [{ allowed: true, deducted: true, balance_after: balance, reason: "ok" }],
            error: null,
          };
        }
        return { data: null, error: null };
      },
    } as unknown as ReturnType<typeof createSupabaseAdminClient>);

    await expect(checkAgencyCreditPreflight({ agencyId: "ag-1" })).resolves.toMatchObject({
      credit_balance: 10,
    });

    const recorded = await recordUsageAndDeductCredits({
      agencyId: "ag-1",
      channel: "studio",
      modelKey: "gpt-4o-mini",
      usage: { prompt_tokens: 1500, completion_tokens: 500, total_tokens: 2000 },
      creditsPer1kTokens: 1.5,
      inputCostPer1m: 0.15,
      outputCostPer1m: 0.6,
      referenceKey: "msg:1",
    });
    expect(recorded.creditsCharged).toBe(3);
    expect(recorded.balanceAfter).toBe(7);
    expect(usageRows).toHaveLength(1);

    // Exceeding remaining balance (7) blocks & writes audit event
    await expect(
      recordUsageAndDeductCredits({
        agencyId: "ag-1",
        channel: "whatsapp",
        modelKey: "gpt-4o-mini",
        usage: { prompt_tokens: 8000, completion_tokens: 2000, total_tokens: 10000 },
        creditsPer1kTokens: 1,
        referenceKey: "msg:2",
      }),
    ).rejects.toThrow(/Insufficient AI credits/);
    expect(auditRows.some((a) => a.event_type === "usage.denied.insufficient_credits")).toBe(true);

    balance = 0;
    await expect(checkAgencyCreditPreflight({ agencyId: "ag-1" })).rejects.toThrow(
      /credit balance is exhausted/,
    );
  });

  it("restricts /api/admin/ai/metering strictly to super_admin and allows authorized /api/ai/usage access", async () => {
    const agencyAdmin: User = {
      id: AGENCY_A_ADMIN_ID,
      name: "Aditi Admin",
      email: "aditi@agency.in",
      role: "agency_admin",
      agency_id: "ag-1",
      agency_status: "approved",
      agency_is_active: true,
      features: {
        home_loans: false,
        loans: false,
        tools: false,
        real_estate_guide: false,
        whatsapp: false,
        ai_agents: true,
      },
    };

    mockCurrentUser.mockResolvedValue(agencyAdmin);
    const deniedGet = await adminMeteringGet();
    expect(deniedGet.status).toBe(403);

    const deniedPost = await adminMeteringPost(
      new Request("https://nammabhoomi.in/api/admin/ai/metering", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://nammabhoomi.in",
          host: "nammabhoomi.in",
        },
        body: JSON.stringify({
          action: "allocate_credits",
          agencyId: "ag-1",
          creditsAmount: 5000,
        }),
      }),
    );
    expect(deniedPost.status).toBe(403);

    // Agency admin can read their own usage overview
    mockAdminClient.mockReturnValue({
      from: (table: string) => {
        const q: Record<string, unknown> = {
          select: () => q,
          eq: () => q,
          order: () => q,
          limit: () => q,
          maybeSingle: async () =>
            table === "platform_settings"
              ? { data: { value: { enabled: true } }, error: null }
              : { data: null, error: null },
          then: (resolve: (v: unknown) => void) => Promise.resolve({ data: [], error: null }).then(resolve),
        };
        return q;
      },
    } as unknown as ReturnType<typeof createSupabaseAdminClient>);

    const usageRes = await agencyUsageGet();
    expect(usageRes.status).toBe(200);
  });
});
