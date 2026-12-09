// Data layer. Supabase (Postgres + Realtime + Auth) when config.js is filled in,
// otherwise LOCAL TEST MODE: the match lives in this browser's localStorage and
// other tabs on the same browser update live (good for testing scorer + viewer side by side).

import { SUPABASE_URL, SUPABASE_KEY, SCORER_EMAIL, MATCH_ID } from './config.js';

const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';
export const isLocal = !SUPABASE_URL || !SUPABASE_KEY;

const LOCAL_KEY = 'spl-local-match';
const LOCAL_AUTH = 'spl-local-scorer';
const BACKUP_KEY = 'spl-scorer-backup'; // scorer's latest state, kept until the server has it

let sb;
let authCb = () => {};
let saveCb = () => {};

async function client() {
  if (!sb) {
    const { createClient } = await import(LIB);
    sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
  }
  return sb;
}

// ---------- reading ----------

// cb(match | null, info) on every change. info = { offline, error }
export async function watchMatch(cb) {
  if (isLocal) {
    const read = () => {
      let m = null;
      try {
        m = JSON.parse(localStorage.getItem(LOCAL_KEY));
      } catch {
        m = null;
      }
      cb(m, {});
    };
    window.addEventListener('storage', (e) => {
      if (e.key === LOCAL_KEY) read();
    });
    read();
    return;
  }

  let c;
  try {
    c = await client();
  } catch (err) {
    cb(undefined, { error: `Could not load Supabase: ${err.message}` });
    return;
  }

  let lastRev = -1;
  let subscribed = false;
  let lastSeen = 0;
  const info = () => ({ offline: !subscribed || !navigator.onLine });

  const deliver = (m) => {
    lastSeen = Date.now();
    if (m && (m.rev ?? 0) < lastRev) return; // an older copy arrived late; ignore it
    if (m) lastRev = m.rev ?? 0;
    cb(m, info());
  };

  const fetchNow = async () => {
    const { data, error } = await c.from('matches').select('data').eq('id', MATCH_ID).maybeSingle();
    if (error) {
      cb(undefined, { ...info(), error: error.message });
      return;
    }
    deliver(data ? data.data : null);
  };

  c.channel(`match-${MATCH_ID}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: `id=eq.${MATCH_ID}` }, (p) => {
      // Use the row from the message; if it was too big to include, fetch it.
      if (p.new && p.new.data && p.new.data.events) deliver(p.new.data);
      else fetchNow();
    })
    .subscribe((status) => {
      subscribed = status === 'SUBSCRIBED';
      if (subscribed) fetchNow(); // catch anything missed while disconnected
    });

  fetchNow();
  // Phones pause pages in the background: refresh when the page comes back or the signal returns.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) fetchNow();
  });
  window.addEventListener('online', fetchNow);
  // Safety net: poll if live updates are down, or nothing has arrived for 2 minutes.
  setInterval(() => {
    if (!document.hidden && (!subscribed || Date.now() - lastSeen > 120000)) fetchNow();
  }, 20000);
}

// ---------- writing (scorer) ----------

let queued = null; // latest match waiting to be sent
let sending = false;
let retryTimer = null;

// cb({ pending, offline, error }) whenever the save state changes
export function onSaveState(cb) {
  saveCb = cb;
}

// Save the whole match. The screen updates straight away; the server gets it as soon as possible.
export function saveMatch(match) {
  match.rev = (match.rev || 0) + 1;
  match.updatedAt = Date.now();
  if (isLocal) {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(match));
    return;
  }
  queue(match);
}

// Send a copy as it is (no new rev), e.g. a backup left over from an offline spell.
export function resend(match) {
  if (!isLocal) queue(match);
}

function queue(match) {
  const copy = JSON.parse(JSON.stringify(match));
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
  let error = null;
  try {
    const c = await client();
    ({ error } = await c.from('matches').upsert({ id: MATCH_ID, data: m, updated_at: new Date().toISOString() }));
  } catch (err) {
    error = err;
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
window.addEventListener('online', () => flush());

// The scorer's unsent state from a previous visit (e.g. phone died while offline), if any.
export function savedBackup() {
  if (isLocal) return null;
  try {
    return JSON.parse(localStorage.getItem(BACKUP_KEY));
  } catch {
    return null;
  }
}

// ---------- scorer sign-in ----------

const isScorer = (session) => !!session && session.user?.email === SCORER_EMAIL;

// cb(true | false): is the scorer signed in on this phone?
export async function watchAuth(cb) {
  authCb = cb;
  if (isLocal) {
    cb(sessionStorage.getItem(LOCAL_AUTH) === '1');
    return;
  }
  const c = await client();
  const { data } = await c.auth.getSession();
  cb(isScorer(data.session));
  c.auth.onAuthStateChange((_event, session) => cb(isScorer(session)));
}

export async function login(password) {
  if (isLocal) {
    sessionStorage.setItem(LOCAL_AUTH, '1');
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
