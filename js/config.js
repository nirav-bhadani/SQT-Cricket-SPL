// Supabase project details: Project URL and the publishable (or legacy "anon public") key.
// Both are safe to be public; the database rules in supabase-setup.sql stop anyone but the scorer writing.
// While these are empty the app runs in LOCAL TEST MODE: data stays in this browser only.
export const SUPABASE_URL = 'https://odgxcivtnrpcwxcoxzit.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_qLv7N2IEH6ABhZoTlJONtA_x2v0WcvU';

// The scorer signs in with this email and the password set in Supabase > Authentication > Users.
export const SCORER_EMAIL = 'scorer@spl-live.app';

// One match, one row in the "matches" table.
export const MATCH_ID = 'spl-2026';
