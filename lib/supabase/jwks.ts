import type { JWK } from "@supabase/supabase-js";

const JWKS_CACHE_TTL_MS = 10 * 60 * 1000;

export type SupabaseJwkKey = JWK;

type JwksCacheEntry = {
  url: string;
  keys: SupabaseJwkKey[];
  expiresAt: number;
};

const globalCache = globalThis as typeof globalThis & {
  __nbSupabaseJwksCache?: JwksCacheEntry;
  __nbSupabaseJwksInflight?: Promise<SupabaseJwkKey[] | null>;
};

export async function getCachedSupabaseJwks(
  supabaseUrl: string | undefined,
): Promise<{ keys: SupabaseJwkKey[] } | undefined> {
  if (!supabaseUrl || process.env.VITEST) return undefined;

  const cleanUrl = supabaseUrl.replace(/\/+$/, "");
  const now = Date.now();
  const cached = globalCache.__nbSupabaseJwksCache;
  if (cached && cached.url === cleanUrl && cached.expiresAt > now && cached.keys.length > 0) {
    return { keys: cached.keys };
  }

  if (!globalCache.__nbSupabaseJwksInflight) {
    globalCache.__nbSupabaseJwksInflight = (async () => {
      try {
        const response = await fetch(`${cleanUrl}/auth/v1/.well-known/jwks.json`, {
          cache: "force-cache",
          next: { revalidate: 600 },
        } as RequestInit & { next?: { revalidate?: number } });
        if (!response.ok) return null;
        const payload = (await response.json()) as { keys?: SupabaseJwkKey[] };
        const keys = Array.isArray(payload?.keys) ? payload.keys : [];
        if (keys.length > 0) {
          globalCache.__nbSupabaseJwksCache = {
            url: cleanUrl,
            keys,
            expiresAt: Date.now() + JWKS_CACHE_TTL_MS,
          };
          return keys;
        }
        return null;
      } catch {
        return null;
      } finally {
        globalCache.__nbSupabaseJwksInflight = undefined;
      }
    })();
  }

  const keys = await globalCache.__nbSupabaseJwksInflight;
  return keys ? { keys } : undefined;
}

type SupabaseAuthLike = {
  getClaims?: (
    jwt?: string,
    options?: { jwks?: { keys: SupabaseJwkKey[] } },
  ) => Promise<{
    data: { claims?: { sub?: string; email?: string } | null } | null;
    error: { name?: string; message: string } | null;
  }>;
  getUser: () => Promise<{
    data: { user: { id: string; email?: string } | null };
    error: { name?: string; message: string } | null;
  }>;
};

export async function verifySupabaseSessionClaims(
  auth: SupabaseAuthLike,
  supabaseUrl?: string,
): Promise<{
  userId: string | null;
  email?: string;
  error: { name?: string; message: string } | null;
}> {
  if (typeof auth.getClaims === "function") {
    const jwks = await getCachedSupabaseJwks(supabaseUrl);
    const { data, error } = await auth.getClaims(undefined, jwks ? { jwks } : undefined);
    const claims = data?.claims;
    if (error || !claims?.sub) {
      return { userId: null, error: error ?? null };
    }
    return {
      userId: String(claims.sub),
      email: typeof claims.email === "string" ? claims.email : undefined,
      error: null,
    };
  }

  const { data, error } = await auth.getUser();
  if (error || !data.user?.id) {
    return { userId: null, error: error ?? null };
  }
  return {
    userId: data.user.id,
    email: data.user.email ?? undefined,
    error: null,
  };
}
