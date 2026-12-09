// Data layer (browser only). Supabase (Postgres + Realtime + Auth), or LOCAL TEST MODE where the
// match lives in this browser's localStorage and other tabs update live.
// Only ever imported from client components; nothing here runs during server rendering.
import type { SupabaseClient, Session } from "@supabase/supabase-js";
import type { Match } from "./engine";
import { LOCAL_MODE, MATCH_ID, SCORER_EMAIL, SUPABASE_KEY, SUPABASE_URL } from "./config";
import { upgradeMatch } from "./seed";

export const isLocal = LOCAL_MODE || !SUPABASE_URL || !SUPABASE_KEY;

const LOCAL_KEY = `spl-local-match:${MATCH_ID}`;
const LOCAL_AUTH = "spl-local-scorer";
const BACKUP_KEY = `spl-scorer-backup:${MATCH_ID}`; // scorer's latest state, kept until the server has it

let sb: SupabaseClient | null = null;
let sbLoading: Promise<SupabaseClient> | null = null;

/** Supabase is code-split: it loads after the page has painted. */
function client(): Promise<SupabaseClient> {
  if (sb) return Promise.resolve(sb);
  if (!sbLoading) {
    sbLoading = import("@supabase/supabase-js").then(({ createClient }) => {
      sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true },
      });
      return sb;
    });
  }
  return sbLoading;
}

export type WatchInfo = { offline?: boolean; error?: string };

// ---------- reading ----------

/** cb(match | null, info) on every change; match undefined = couldn't reach the server. Returns a stop function. */
export function watchMatch(cb: (m: Match | null | undefined, info: WatchInfo) => void): () => void {
  let stopped = false;
  const stops: (() => void)[] = [];
  const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void) => {
    window.addEventListener(t, f);
    stops.push(() => window.removeEventListener(t, f));
  };

  if (isLocal) {
    const read = () => {
      let m: Match | null = null;
      try {
        m = JSON.parse(localStorage.getItem(LOCAL_KEY) || "null");
      } catch {
        m = null;
      }
      if (!stopped) cb(m && upgradeMatch(m), {});
    };
    on("storage", (e) => {
      if (e.key === LOCAL_KEY) read();
    });
    on("spl-local" as keyof WindowEventMap, read);
    read();
    return () => {
      stopped = true;
      stops.forEach((f) => f());
    };
  }

  let lastRev = -1;
  let subscribed = false;
  let lastSeen = 0;
  const info = (): WatchInfo => ({ offline: !subscribed || !navigator.onLine });

  const deliver = (m: Match | null) => {
    if (stopped) return;
    lastSeen = Date.now();
    if (m && (m.rev ?? 0) < lastRev) return; // an older copy arrived late; ignore it
    if (m) lastRev = m.rev ?? 0;
    cb(m && upgradeMatch(m), info());
  };

  let c: SupabaseClient | null = null;
  const fetchNow = async () => {
    if (!c || stopped) return;
    const { data, error } = await c.from("matches").select("data").eq("id", MATCH_ID).maybeSingle();
    if (stopped) return;
    if (error) {
      cb(undefined, { ...info(), error: error.message });
      return;
    }
    deliver(data ? (data.data as Match) : null);
  };

  client()
    .then((cl) => {
      if (stopped) return;
      c = cl;
      const channel = cl
        .channel(`match-${MATCH_ID}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "matches", filter: `id=eq.${MATCH_ID}` },
          (p) => {
            // Use the row from the message; if it was too big to include, fetch it.
            const row = p.new as { data?: Match } | undefined;
            if (row?.data?.events) deliver(row.data);
            else fetchNow();
          },
        )
        .subscribe((status) => {
          subscribed = status === "SUBSCRIBED";
          if (subscribed) fetchNow(); // catch anything missed while disconnected
        });
      stops.push(() => {
        cl.removeChannel(channel);
      });
      fetchNow();
    })
    .catch((err: Error) => {
      if (!stopped) cb(undefined, { error: `Could not load the score service: ${err.message}` });
    });

  // Phones pause pages in the background: refresh when the page comes back or the signal returns.
  const onVisible = () => {
    if (!document.hidden) fetchNow();
  };
  document.addEventListener("visibilitychange", onVisible);
  stops.push(() => document.removeEventListener("visibilitychange", onVisible));
  on("online", fetchNow);
  on("offline", () => cb(undefined, { offline: true }));
  // Safety net: poll if live updates are down, or nothing has arrived for 2 minutes.
  const timer = setInterval(() => {
    if (!document.hidden && (!subscribed || Date.now() - lastSeen > 120000)) fetchNow();
  }, 20000);
  stops.push(() => clearInterval(timer));

  return () => {
    stopped = true;
    stops.forEach((f) => f());
  };
}

// ---------- writing (scorer) ----------

export type SaveState = { pending: boolean; offline?: boolean; error?: string | null };

let queued: Match | null = null; // latest match waiting to be sent
let sending = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let saveCb: (s: SaveState) => void = () => {};
let onlineHooked = false;

export function onSaveState(cb: (s: SaveState) => void) {
  saveCb = cb;
  if (!onlineHooked && typeof window !== "undefined") {
    onlineHooked = true;
    window.addEventListener("online", () => flush());
  }
}

/** Id of this scorer page (per phone and tab), stamped on every save. */
export function deviceId() {
  let id = sessionStorage.getItem("spl-device");
  if (!id) {
    id = Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem("spl-device", id);
  }
  return id;
}

/** Save the whole match. The screen updates straight away; the server gets it as soon as possible. */
export function saveMatch(match: Match) {
  match.rev = (match.rev || 0) + 1;
  match.updatedAt = Date.now();
  match.by = deviceId();
  if (isLocal) {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(match));
    window.dispatchEvent(new Event("spl-local"));
    return;
  }
  queue(match);
}

/** Send a copy as it is (no new rev), e.g. a backup left over from an offline spell. */
export function resend(match: Match) {
  if (isLocal) return;
  match.by = deviceId(); // it's this phone's own data, from an earlier visit
  queue(match);
}

function queue(match: Match) {
  const copy: Match = JSON.parse(JSON.stringify(match));
  localStorage.setItem(BACKUP_KEY, JSON.stringify(copy));
  queued = copy;
  flush();
}

async function flush() {
  if (sending || !queued) return;
  clearTimeout(retryTimer);
  sending = true;
  const m = queued;
  queued = null;
  saveCb({ pending: true });
  let error: { message?: string } | null = null;
  try {
    const c = await client();
    ({ error } = await c
      .from("matches")
      .upsert({ id: MATCH_ID, data: m, updated_at: new Date().toISOString() }));
  } catch (err) {
    error = err as Error;
  }
  sending = false;
  if (error) {
    if (!queued) queued = m; // keep it unless a newer one is already waiting
    const msg = error.message || String(error);
    const offline = !navigator.onLine || /fetch|network/i.test(msg);
    saveCb({ pending: true, offline, error: offline ? null : msg });
    retryTimer = setTimeout(flush, 3000);
    return;
  }
  if (queued) {
    flush();
  } else {
    localStorage.removeItem(BACKUP_KEY);
    saveCb({ pending: false });
  }
}

/** The scorer's unsent state from a previous visit (e.g. phone died while offline), if any. */
export function savedBackup(): Match | null {
  if (isLocal) return null;
  try {
    const b: Match | null = JSON.parse(localStorage.getItem(BACKUP_KEY) || "null");
    return b && upgradeMatch(b);
  } catch {
    return null;
  }
}

// ---------- scorer sign-in ----------

const isScorer = (session: Session | null) => !!session && session.user?.email === SCORER_EMAIL;
let authCb: (ok: boolean) => void = () => {};

/** cb(true | false): is the scorer signed in on this phone? Returns a stop function. */
export function watchAuth(cb: (ok: boolean) => void): () => void {
  authCb = cb;
  if (isLocal) {
    cb(sessionStorage.getItem(LOCAL_AUTH) === "1");
    return () => {};
  }
  let stop = () => {};
  let stopped = false;
  client().then(async (c) => {
    const { data } = await c.auth.getSession();
    if (stopped) return;
    cb(isScorer(data.session));
    const sub = c.auth.onAuthStateChange((_event, session) => cb(isScorer(session)));
    stop = () => sub.data.subscription.unsubscribe();
  });
  return () => {
    stopped = true;
    stop();
  };
}

export async function login(password: string) {
  if (isLocal) {
    sessionStorage.setItem(LOCAL_AUTH, "1");
    authCb(true);
    return;
  }
  const c = await client();
  const { error } = await c.auth.signInWithPassword({ email: SCORER_EMAIL, password });
  if (error) throw error;
}

export async function logout() {
  if (isLocal) {
    sessionStorage.removeItem(LOCAL_AUTH);
    authCb(false);
    return;
  }
  const c = await client();
  await c.auth.signOut();
}
