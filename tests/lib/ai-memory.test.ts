import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createAgencyMemory,
  deleteAgencyMemory,
  retrieveAgencyKnowledge,
  syncAgencyKnowledgeFromCrm,
  updateAgencyMemory,
} from "@/lib/ai/memory/agency";
import {
  extractAndPersistCustomerMemory,
  retrieveCustomerMemoryContext,
  updateCustomerMemory,
} from "@/lib/ai/memory/customer";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { User } from "@/lib/db";

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

const mockAdminClient = vi.mocked(createSupabaseAdminClient);

const agencyAdmin: User = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Aditi Admin",
  email: "aditi@agencya.in",
  role: "agency_admin",
  agency_id: "ag-a",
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

function setupMemoryStore() {
  const tables = new Map<string, Array<Record<string, unknown>>>([
    [
      "agencies",
      [
        {
          id: "ag-a",
          name: "Kaveri Estates",
          city: "Bengaluru",
          state: "Karnataka",
          service_areas: "Indiranagar, Koramangala",
          working_hours: "9am - 7pm",
          description: "RERA registered advisory",
          rera_agent_number: "PRM/KA/RERA/1251/446/AG/123",
        },
      ],
    ],
    [
      "properties",
      [
        {
          id: "prop-a-1",
          agency_id: "ag-a",
          title: "Indiranagar Garden 3BHK",
          intent: "sale",
          type: "Apartment",
          price: 16500000,
          beds: 3,
          baths: 3,
          area: 1850,
          locality: "Indiranagar",
          city: "Bengaluru",
          description: "Corner apartment near metro",
          amenities: "Lift, Gym",
          furnishing: "semi_furnished",
          negotiable: true,
          status: "published",
        },
      ],
    ],
    ["ai_agency_memory", []],
    ["ai_customer_memory", []],
  ]);

  function makeQuery(tableName: string) {
    const rows = tables.get(tableName) || [];
    const filters: Array<[string, unknown]> = [];
    let pendingInsert: Record<string, unknown> | null = null;
    let deleteRequested = false;

    const apply = () => rows.filter((r) => filters.every(([k, v]) => r[k] === v));

    const builder = {
      select: () => builder,
      eq: (k: string, v: unknown) => {
        filters.push([k, v]);
        return builder;
      },
      order: () => builder,
      limit: () => builder,
      insert: (val: Record<string, unknown>) => {
        pendingInsert = {
          id: val.id || `${tableName}-${rows.length + 1}`,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...val,
        };
        rows.push(pendingInsert);
        return builder;
      },
      upsert: (val: Record<string, unknown>, opts?: { onConflict?: string }) => {
        const conflictCols = (opts?.onConflict || "").split(",").map((c) => c.trim()).filter(Boolean);
        const existing = conflictCols.length
          ? rows.find((r) => conflictCols.every((c) => r[c] === val[c]))
          : undefined;
        if (existing) {
          Object.assign(existing, val, { updated_at: new Date().toISOString() });
          pendingInsert = existing;
        } else {
          pendingInsert = {
            id: `${tableName}-${rows.length + 1}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...val,
          };
          rows.push(pendingInsert);
        }
        return builder;
      },
      update: (patch: Record<string, unknown>) => {
        const matched = apply();
        for (const r of matched) Object.assign(r, patch, { updated_at: new Date().toISOString() });
        pendingInsert = matched[0] ?? null;
        return builder;
      },
      delete: () => {
        deleteRequested = true;
        return builder;
      },
      maybeSingle: async () => {
        const matched = apply();
        if (deleteRequested && matched[0]) {
          const idx = rows.indexOf(matched[0]);
          if (idx >= 0) rows.splice(idx, 1);
          return { data: matched[0], error: null };
        }
        return { data: pendingInsert ?? matched[0] ?? null, error: null };
      },
      single: async () => ({ data: pendingInsert ?? apply()[0] ?? null, error: null }),
      then: (onFulfilled: (v: { data: unknown[]; error: null }) => unknown) =>
        Promise.resolve({ data: apply(), error: null }).then(onFulfilled),
    };
    return builder;
  }

  mockAdminClient.mockReturnValue({
    from: (table: string) => makeQuery(table),
  } as never);

  return tables;
}

describe("Phase 4 — Agency Knowledge RAG & Per-Customer Memory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates, retrieves, updates, syncs, and deletes agency memory scoped to agencyId", async () => {
    const tables = setupMemoryStore();

    const created = await createAgencyMemory({
      user: agencyAdmin,
      agencyId: "ag-a",
      rawBody: {
        memoryType: "approved_policy",
        title: "Zero Brokerage Discount Policy",
        content: "Never offer brokerage discounts without admin approval.",
        tags: ["policy", "brokerage"],
      },
    });
    expect(created.provenance).toBe("manual");

    const syncRes = await syncAgencyKnowledgeFromCrm({ user: agencyAdmin, agencyId: "ag-a" });
    expect(syncRes.syncedCount).toBe(2);

    const rag = await retrieveAgencyKnowledge({
      agencyId: "ag-a",
      query: "What is your brokerage discount policy?",
      limit: 3,
    });
    expect(rag.items.length).toBeGreaterThanOrEqual(2);
    expect(rag.formattedContext).toContain("Zero Brokerage Discount Policy");

    const updated = await updateAgencyMemory({
      user: agencyAdmin,
      agencyId: "ag-a",
      memoryId: created.id,
      rawBody: { title: "Strict Brokerage Policy" },
    });
    expect(updated.title).toBe("Strict Brokerage Policy");

    await deleteAgencyMemory({ user: agencyAdmin, agencyId: "ag-a", memoryId: created.id });
    expect(tables.get("ai_agency_memory")?.some((r) => r.id === created.id)).toBe(false);
  });

  it("extracts customer preferences and strictly isolates memories between Customer A and Customer B", async () => {
    setupMemoryStore();

    await extractAndPersistCustomerMemory({
      agencyId: "ag-a",
      conversationId: "conv-1",
      customerKey: "contact:cust-a",
      userMessage: "Looking for 3 BHK Apartment in Indiranagar under 1.8 Cr",
      assistantReply: "We have great 3 BHK options in Indiranagar.",
    });

    await extractAndPersistCustomerMemory({
      agencyId: "ag-a",
      conversationId: "conv-2",
      customerKey: "contact:cust-b",
      userMessage: "ಹಲೋ, ನನಗೆ ಮೈಸೂರಿನಲ್ಲಿ 2 BHK ಬೇಕು, ಬಜೆಟ್ 45 lakh",
      assistantReply: "ಖಂಡಿತ, ನಾನು ನಿಮಗೆ ಸಹಾಯ ಮಾಡುತ್ತೇನೆ.",
    });

    const custAContext = await retrieveCustomerMemoryContext({
      agencyId: "ag-a",
      customerKey: "contact:cust-a",
    });
    expect(custAContext.formattedContext).toContain("Indiranagar");
    expect(custAContext.formattedContext).not.toContain("45,00,000");
    expect(custAContext.formattedContext).not.toContain('language code "kn"');

    const custBContext = await retrieveCustomerMemoryContext({
      agencyId: "ag-a",
      customerKey: "contact:cust-b",
    });
    expect(custBContext.formattedContext).toContain('language code "kn"');
    expect(custBContext.formattedContext).not.toContain("Indiranagar");

    const corrected = await updateCustomerMemory({
      user: agencyAdmin,
      agencyId: "ag-a",
      memoryId: custAContext.items[0]!.id,
      rawBody: { summary: "Corrected budget ceiling: INR 1.75 Cr" },
    });
    expect(corrected.summary).toContain("1.75 Cr");
  });
});
