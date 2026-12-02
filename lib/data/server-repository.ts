import "server-only";

import { DEMO_MODE } from "@/lib/demo/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSqlAdapter } from "./sql-adapter";

export async function createServerRepository(agencyId: string) {
  if (DEMO_MODE) throw new Error("Demo mode uses the browser repository and never creates a SQL adapter.");
  return createSqlAdapter(await createSupabaseServerClient(), agencyId);
}
