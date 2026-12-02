import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Database } from "./database.types";
import { DEMO_MODE } from "@/lib/demo/config";

export async function createSupabaseServerClient() {
  if (DEMO_MODE) redirect("/dashboard");
  // Establish request scope before checking runtime-only configuration.
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          try {
            cookieStore.set(name, value, options);
          } catch {
            // Server Components can read session cookies but cannot write them.
            // Middleware refreshes the session there; Actions and Route Handlers
            // can still persist refreshed cookies through this callback.
          }
        }
      },
    },
  });
}
