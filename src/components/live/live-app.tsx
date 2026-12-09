"use client";
// The public live page. Listens to the match and redraws on every change.
import { useEffect, useMemo, useRef, useState } from "react";
import { compute, oversText, type Match } from "@/lib/engine";
import { isLocal, watchMatch, type WatchInfo } from "@/lib/store";
import { seedMatch } from "@/lib/seed";
import { ago, Mark } from "@/components/score/bits";
import {
  LiveTab,
  pageKit,
  PreMatch,
  ResultView,
  Scorecard,
  summaryText,
  Teams,
} from "@/components/score/views";
import { useKit } from "@/components/live/use-kit";
import { InstallButton } from "@/components/pwa/install-button";

const TABS = [
  { id: "live", label: "Live" },
  { id: "card", label: "Scorecard" },
  { id: "teams", label: "Squads" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function useHashTab(): Tab {
  const [tab, setTab] = useState<Tab>("live");
  useEffect(() => {
    const read = () => {
      const h = location.hash.slice(1);
      setTab((TABS.some((t) => t.id === h) ? h : "live") as Tab);
    };
    read();
    const onHash = () => {
      read();
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return tab;
}

function useNow(every = 10000) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

export function LiveApp() {
  const [match, setMatch] = useState<Match | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [info, setInfo] = useState<WatchInfo>({});
  const tab = useHashTab();
  const now = useNow();
  const announceRef = useRef<HTMLParagraphElement>(null);
  const lastSummary = useRef<string | null>(null);

  useEffect(
    () =>
      watchMatch((m, i) => {
        setInfo(i || {});
        if (m !== undefined) setMatch(m);
        setLoaded(true);
      }),
    [],
  );

  const m = match ?? seedMatch();
  const st = useMemo(() => compute(m), [m]);
  const kit = loaded ? pageKit(m, st) : "light";
  const curtain = useKit(kit, loaded);

  // One spoken update per score change, with context (not a bare number)
  useEffect(() => {
    if (!loaded) return;
    const s = summaryText(m, st);
    if (lastSummary.current !== null && s !== lastSummary.current && announceRef.current)
      announceRef.current.textContent = s;
    lastSummary.current = s;
    const inn = st.cur;
    document.title = inn
      ? `${m.teams[inn.bat].short} ${inn.runs}/${inn.wkts} (${oversText(inn.balls)}) · SPL Live`
      : "SPL Live · Dashing Daxers v Mighty Rajus";
  }, [m, st, loaded]);

  let status: { cls: string; text: string };
  if (!loaded) status = { cls: "is-quiet", text: "Connecting" };
  else if (info.error) status = { cls: "is-quiet", text: "Offline" };
  else if (info.offline) status = { cls: "is-quiet", text: "Reconnecting" };
  else if (st.needs === "finished") status = { cls: "", text: "Final" };
  else if (!st.cur) status = { cls: "is-quiet", text: st.toss ? "Toss done" : "Upcoming" };
  else if (st.cur.done) status = { cls: "", text: "Break" };
  else status = { cls: "is-live", text: "Live" };

  let body: React.ReactNode;
  if (!loaded) {
    body = (
      <div className="shell skel" aria-busy="true">
        <p className="sr-only">Loading the score…</p>
        <i style={{ height: 34, width: "40%" }} />
        <i style={{ height: 180, width: "70%" }} />
        <i style={{ height: 22, width: "55%" }} />
        <i style={{ height: 120 }} />
      </div>
    );
  } else if (tab === "card") body = <Scorecard match={m} st={st} />;
  else if (tab === "teams") body = <Teams match={m} />;
  else if (!st.cur) body = <PreMatch match={m} st={st} />;
  else if (st.needs === "finished") body = <ResultView match={m} st={st} />;
  else
    body = (
      <LiveTab
        match={m}
        st={st}
        updated={
          <p className="updated" aria-live="off">
            Updated {now ? ago(m.updatedAt, now) : ""}
          </p>
        }
      />
    );

  return (
    <>
      <a className="skip" href="#view">
        Skip to the score
      </a>
      {isLocal && <div className="banner">Test mode: scores only update in this browser</div>}
      <header className="hdr">
        <div className="shell hdr-row">
          <a className="brand" href="#live" aria-label="SPL Live, Softqube Premier League">
            <Mark className="brand-mark" />
            <span className="brand-word" translate="no">
              <b>SPL Live</b>
              <small>Softqube Premier League</small>
            </span>
          </a>
          <nav className="tabs" aria-label="Sections">
            {TABS.map((t) => (
              <a key={t.id} href={`#${t.id}`} aria-current={tab === t.id ? "page" : undefined}>
                {t.label}
              </a>
            ))}
          </nav>
          <div className="hdr-end">
            <InstallButton />
            <span className={`pill ${status.cls}`} role="status">
              <i aria-hidden="true" />
              {status.text}
            </span>
          </div>
        </div>
      </header>
      {loaded && info.error && (
        <div className="banner" role="alert">
          Can’t reach the score server. Check your connection; the page retries by itself.
        </div>
      )}
      <main className="app-main" id="view" tabIndex={-1}>
        {body}
      </main>
      <p className="sr-only" ref={announceRef} role="status" aria-atomic="true" />
      {curtain}
    </>
  );
}
