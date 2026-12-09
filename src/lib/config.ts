// Supabase project details. The URL and the publishable key are public by design:
// the database rules in supabase-setup.sql stop anyone but the scorer account writing.
// Secret keys (service role, JWT secret, Postgres password) live only in .env / Vercel and
// must never be imported here or anywhere under src/.

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://odgxcivtnrpcwxcoxzit.supabase.co";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_qLv7N2IEH6ABhZoTlJONtA_x2v0WcvU";

/** NEXT_PUBLIC_LOCAL_MODE=1 → no database: the match lives in this browser only (for testing). */
export const LOCAL_MODE = process.env.NEXT_PUBLIC_LOCAL_MODE === "1";

/** The scorer signs in with this email and the password set in Supabase > Authentication > Users. */
export const SCORER_EMAIL = "scorer@spl-live.app";

/**
 * One match = one row in the "matches" table. Production uses "spl-2026"; Vercel preview
 * deployments default to "spl-test" (set in next.config.ts) so testing never touches the real match.
 */
export const MATCH_ID = process.env.NEXT_PUBLIC_MATCH_ID || "spl-2026";
