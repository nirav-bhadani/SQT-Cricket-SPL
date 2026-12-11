"use client";
// Scorer page. Every tap adds an event to match.events and saves the whole match.
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  availableBatters,
  bowlerOptions,
  compute,
  describe,
  HOW_LABEL,
  nameOf,
  usedIds,
  type Extra,
  type Gender,
  type Innings,
  type How,
  type Match,
  type MatchEvent,
  type Player,
  type Role,
  type State,
  type TeamKey,
} from "@/lib/engine";
import {
  deviceId,
  isLocal,
  login,
  logout,
  onSaveState,
  resend,
  savedBackup,
  saveMatch,
  watchAuth,
  watchMatch,
  type SaveState,
  type WatchInfo,
} from "@/lib/store";
import { cn } from "@/lib/utils";
import { DEFAULT_OVERS, seedMatch, START_TIME, STARTS_AT } from "@/lib/seed";
import { Avatar, Chip, kitOf, Mark } from "@/components/score/bits";
import { pickAvatar, ROLE_LABEL, SQUAD_ID } from "@/lib/players";
import { Board, Chase, ThisOver } from "@/components/score/views";

type Sheet =
  | {
      type:
        | "wd"
        | "nb"
        | "b"
        | "lb"
        | "more"
        | "retire"
        | "menu"
        | "change-bowler"
        | "overs"
        | "reset"
        | "end";
    }
  | { type: "squads"; t: TeamKey }
  | {
      type: "wicket";
      d: "normal" | "wd" | "nb";
      how: How | null;
      out: string | null;
      f: string;
      runs: number;
    };

const RUN_SHEETS: Record<
  string,
  { title: string; hint: string; opts: number[]; label: (n: number) => string; x: Extra | null }
> = {
  wd: {
    title: "Wide",
    hint: "1 wide plus any runs the batters ran. All of it counts as extras.",
    opts: [0, 1, 2, 3, 4],
    label: (n) => (n ? `Wd+${n}` : "Wd"),
    x: "wd",
  },
  nb: {
    title: "No ball",
    hint: "1 no-ball run plus the runs off the bat, which go to the batter. The next ball is a free hit.",
    opts: [0, 1, 2, 3, 4, 6],
    label: (n) => (n ? `Nb+${n}` : "Nb"),
    x: "nb",
  },
  b: {
    title: "Byes",
    hint: "Runs taken when the ball missed the bat and the body.",
    opts: [1, 2, 3, 4],
    label: (n) => `${n}`,
    x: "b",
  },
  lb: {
    title: "Leg byes",
    hint: "Runs taken off the batter’s body.",
    opts: [1, 2, 3, 4],
    label: (n) => `${n}`,
    x: "lb",
  },
  more: {
    title: "More runs",
    hint: "Overthrows count as normal runs. Tap the total.",
    opts: [5, 7, 8],
    label: (n) => `${n}`,
    x: null,
  },
};

function allowedHows(d: string, freeHit: boolean): How[] {
  if (freeHit || d === "nb") return ["runout"];
  if (d === "wd") return ["stumped", "runout", "hitwicket"];
  return ["bowled", "caught", "runout", "stumped", "hitwicket"];
}

const Icon = {
  undo: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  ),
  swap: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 3 4 7l4 4" />
      <path d="M4 7h16" />
      <path d="m16 21 4-4-4-4" />
      <path d="M20 17H4" />
    </svg>
  ),
  more: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="19" cy="12" r="1.4" />
    </svg>
  ),
  x: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  ),
  up: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 15 6-6 6 6" />
    </svg>
  ),
  down: (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  ),
};

// "Keeper" here so it fits a phone-width select; the live page says "Wicket-keeper"
const roleOptions = Object.entries(ROLE_LABEL).map(([v, label]) => (
  <option key={v} value={v}>
    {v === "wk" ? "Keeper" : label}
  </option>
));

/** The gender a squad player starts with (their own cartoon matches it) */
const seedGender = (id: string) =>
  [...seedMatch().teams.A.players, ...seedMatch().teams.B.players].find((p) => p.id === id)?.g;

/** Ball-tap guard, outside React (it never affects what is drawn): false within 350 ms of the last tap. */
let lastTapAt = 0;
function tapAllowed() {
  const now = performance.now();
  if (now - lastTapAt < 350) return false;
  lastTapAt = now;
  return true;
}

export function ScorerApp() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [loaded, setLoaded] = useState(false);
  // True only when the server answered "there is no match": never offer "Create match" otherwise
  const [noMatch, setNoMatch] = useState(false);
  // Another phone (or tab) saved the score while this page is open
  const [otherScorer, setOtherScorer] = useState(false);
  const [info, setInfo] = useState<WatchInfo>({});
  const [saveState, setSaveState] = useState<SaveState>({ pending: false });
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [openPick, setOpenPick] = useState<string[]>([]);
  const [toss, setToss] = useState<{ w: TeamKey | null; d: "bat" | "bowl" | null }>({
    w: null,
    d: null,
  });
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  // Latest match for the server-sync callback (read only there, never during render)
  const matchRef = useRef<Match | null>(null);
  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  const say = (text: string) => setToast((t) => ({ text, n: (t?.n ?? 0) + 1 }));
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  // Paper page for the scorer: easiest to read in sunlight. The board wears the batting kit.
  useEffect(() => {
    document.documentElement.dataset.kit = "light";
  }, []);

  useEffect(() => watchAuth((ok) => setAuthed((a) => (a === ok ? a : ok))), []);

  useEffect(() => {
    onSaveState(setSaveState);
    let firstLoad = true;
    return watchMatch((m, i) => {
      setInfo(i || {});
      setLoaded(true);
      const cur = matchRef.current;
      if (m === undefined) {
        // Server unreachable. If this phone has unsent taps from before, carry on from those.
        if (!cur) {
          const b = savedBackup();
          if (b) {
            matchRef.current = b;
            setMatch(b);
            resend(b);
          }
        }
        return;
      }
      if (firstLoad) {
        firstLoad = false;
        const b = savedBackup();
        if (b && (!m || (b.rev ?? 0) > (m.rev ?? 0))) {
          matchRef.current = b;
          setMatch(b);
          resend(b);
          return;
        }
      }
      setNoMatch(m === null);
      if (cur && m && m.by && m.by !== deviceId()) setOtherScorer(true);
      // Our own save coming back, or an older copy arriving late: never overwrite newer taps
      if (cur && m && (m.rev ?? 0) <= (cur.rev ?? 0)) return;
      if (m === null && cur) return;
      matchRef.current = m;
      setMatch(m);
    });
  }, []);

  // A tap still on its way to the server: ask before the page is closed (it's also backed up on the phone)
  useEffect(() => {
    const f = (e: BeforeUnloadEvent) => {
      if (!isLocal && saveState.pending) e.preventDefault();
    };
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [saveState.pending]);

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(null);
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);

  const st = useMemo(() => (match ? compute(match) : null), [match]);

  /** Change the match (on a copy), save it, redraw. */
  const update = (fn: (m: Match) => void, { close = true } = {}) => {
    const cur = match;
    if (!cur) return;
    const next: Match = structuredClone(cur);
    fn(next);
    saveMatch(next);
    setMatch(next);
    if (close) setSheet(null);
  };
  /**
   * Every scoring action ignores a second tap within 350 ms. After a tap the screen changes, so a
   * nervous double tap would otherwise land on whatever button is now under the finger (e.g. pick a
   * bowler, then score a ball nobody saw).
   */
  const push = (e: MatchEvent) => {
    if (!tapAllowed()) return false;
    update((m) => m.events.push(e));
    return true;
  };
  const pushBall = push;

  const undo = () => {
    const cur = match;
    if (!cur?.events.length || !tapAllowed()) return;
    const last = cur.events[cur.events.length - 1];
    update((m) => {
      m.events.pop();
    });
    say(`Undone: ${describe(cur, last)}`);
  };

  // ---------- screens ----------

  function saveText() {
    if (isLocal) return "Test mode: saved in this browser only";
    if (saveState.error) return `Not saved: ${saveState.error}`;
    if (saveState.offline)
      return "No signal. Taps are kept on this phone and sent when the signal is back.";
    if (saveState.pending) return "Saving…";
    if (info.error) return `Problem: ${info.error}`;
    return "Saved. Everyone sees this live.";
  }

  function renderStep(st: State, match: Match): ReactNode {
    switch (st.needs) {
      case "toss":
        return setupView(match);
      case "open":
        return (
          <>
            {openView(st, match)}
            {tools()}
          </>
        );
      case "batter":
        return (
          <>
            {batterView(match, st.cur!)}
            {tools()}
          </>
        );
      case "bowler":
        return (
          <>
            <section className="step">
              <h1 className="step-h">
                Over {Math.floor(st.cur!.balls / 6) + 1}: choose the bowler
              </h1>
              <p className="hint">
                Each bowler can bowl {st.cur!.maxBowlerOvers} over
                {st.cur!.maxBowlerOvers === 1 ? "" : "s"}, and nobody bowls two overs in a row.
              </p>
              {bowlerList(match, st.cur!)}
            </section>
            {tools()}
          </>
        );
      case "ball":
        return padView(st, match);
      case "finished":
        return (
          <>
            <p className="hint" style={{ textAlign: "center", marginTop: 20 }}>
              Match over. The final scorecard is on the live page.
            </p>
            {tools()}
          </>
        );
      default:
        return tools();
    }
  }

  // ---------- components (closures over state) ----------

  function oversSelect(m: Match) {
    // An innings being played can be shortened (rain) but never below the overs already started.
    const cur = compute(m).cur;
    const live = cur && !cur.done && !cur.superOver ? cur : null;
    const min = live ? Math.max(1, Math.ceil(live.balls / 6)) : 1;
    const value = live ? live.maxBalls / 6 : m.overs;
    const opts = [];
    for (let o = min; o <= 20; o++)
      opts.push(
        <option key={o} value={o}>
          {o} overs
        </option>,
      );
    return (
      <select
        className="input"
        name="overs"
        value={value}
        onChange={(e) => {
          const v = Number(e.target.value);
          update(
            (mm) => {
              mm.overs = v;
              // The innings being played takes the new length too; finished innings keep theirs.
              if (live) {
                for (let i = mm.events.length - 1; i >= 0; i--) {
                  const ev = mm.events[i];
                  if (ev.t === "open") {
                    mm.events[i] = { ...ev, overs: v };
                    break;
                  }
                }
              }
            },
            { close: false },
          );
        }}
      >
        {opts}
      </select>
    );
  }

  function squadEditor(m: Match, t: TeamKey) {
    const used = usedIds(m);
    const tm = m.teams[t];
    const n = tm.players.length;
    return (
      <div className="squad-edit">
        <header className="se-head">
          <Chip match={m} t={t} />
          <h3>
            {tm.name}
            <small>
              {n} players · all out at {Math.max(1, n - 1)} wickets
            </small>
          </h3>
        </header>
        {tm.players.map((p, i) => {
          const edit = (fn: (q: Player, list: Player[], mm: Match) => void) =>
            update(
              (m) => {
                const list = m.teams[t].players;
                const q = list.find((x) => x.id === p.id);
                if (q) fn(q, list, m);
              },
              { close: false },
            );
          const move = (by: -1 | 1) =>
            edit((q, list) => {
              const from = list.indexOf(q);
              const to = from + by;
              if (to < 0 || to >= list.length) return;
              [list[from], list[to]] = [list[to], list[from]];
            });
          return (
            <div className="squad-row" key={p.id}>
              <Avatar match={m} id={p.id} name={p.name} size={40} />
              <input
                className="input"
                defaultValue={p.name}
                aria-label="Player name"
                autoComplete="off"
                spellCheck={false}
                onBlur={(e) => {
                  const name = e.target.value.trim();
                  if (!name) {
                    e.target.value = p.name;
                    return;
                  }
                  if (name !== p.name) edit((q) => (q.name = name));
                }}
              />
              <button
                type="button"
                className="btn btn-icon btn-mv"
                disabled={i === 0}
                aria-label={`Move ${p.name} up`}
                onClick={() => move(-1)}
              >
                {Icon.up}
              </button>
              <button
                type="button"
                className="btn btn-icon btn-mv"
                disabled={i === n - 1}
                aria-label={`Move ${p.name} down`}
                onClick={() => move(1)}
              >
                {Icon.down}
              </button>
              <div className="sr-meta">
                <select
                  className="input"
                  value={p.g || ""}
                  aria-label={`Male or female: ${p.name}`}
                  onChange={(e) => {
                    const g = e.target.value as Gender;
                    edit((q, _list, mm) => {
                      q.g = g;
                      // A squad player back to their own gender gets their own cartoon again
                      const own = SQUAD_ID.test(q.id) && seedGender(q.id) === g;
                      if (own) delete q.ava;
                      else q.ava = pickAvatar(mm, g, q.id) || undefined;
                    });
                  }}
                >
                  {!p.g && (
                    <option value="" disabled>
                      Gender
                    </option>
                  )}
                  <option value="m">Male</option>
                  <option value="f">Female</option>
                </select>
                <select
                  className="input"
                  value={p.role || ""}
                  aria-label={`Role: ${p.name}`}
                  onChange={(e) => edit((q) => (q.role = e.target.value as Role))}
                >
                  <option value="">Role</option>
                  {roleOptions}
                </select>
                <select
                  className="input sr-tag"
                  value={p.tag || ""}
                  aria-label={`Captain or vice captain for ${p.name}`}
                  onChange={(e) => edit((q) => (q.tag = e.target.value as "" | "C" | "VC"))}
                >
                  <option value="">Not captain</option>
                  <option value="C">Captain</option>
                  <option value="VC">Vice captain</option>
                </select>
                <button
                  type="button"
                  className="btn btn-rm"
                  disabled={used.has(p.id)}
                  title={used.has(p.id) ? "Already played, can’t remove" : undefined}
                  aria-label={`Remove ${p.name}`}
                  onClick={() => {
                    if (!confirm(`Remove ${p.name} from ${tm.name}?`)) return;
                    update(
                      (m) => (m.teams[t].players = m.teams[t].players.filter((x) => x.id !== p.id)),
                      { close: false },
                    );
                  }}
                >
                  {Icon.x}
                  Remove
                </button>
              </div>
            </div>
          );
        })}
        <form
          className="add-row"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const field = (k: string) => form.elements.namedItem(k) as HTMLInputElement;
            const name = field("name").value.trim();
            const g = field("g").value as Gender;
            if (!name || !g) return;
            const role = field("role").value as Role;
            update(
              (m) =>
                m.teams[t].players.push({
                  id: `${t.toLowerCase()}${Date.now().toString(36)}`,
                  name,
                  tag: "",
                  g,
                  role,
                  ava: pickAvatar(m, g) || undefined,
                }),
              { close: false },
            );
            // Clear the whole form, so the next player's gender is always chosen on purpose
            form.reset();
            field("name").focus();
          }}
        >
          <input
            className="input add-name"
            name="name"
            placeholder="Add a player…"
            autoComplete="off"
            spellCheck={false}
            aria-label={`New player for ${tm.name}`}
            required
          />
          <select className="input" name="g" aria-label="Male or female" required defaultValue="">
            <option value="" disabled>
              Gender
            </option>
            <option value="m">Male</option>
            <option value="f">Female</option>
          </select>
          <select className="input" name="role" aria-label="Role" defaultValue="">
            <option value="">Role</option>
            {roleOptions}
          </select>
          <button className="btn">Add</button>
        </form>
      </div>
    );
  }

  function setupView(m: Match) {
    const bats = toss.w && toss.d ? (toss.d === "bat" ? toss.w : toss.w === "A" ? "B" : "A") : null;
    return (
      <section className="step" aria-labelledby="setup-h">
        <h1 className="step-h" id="setup-h">
          Match setup
        </h1>
        <p className="hint">Check the overs and both squads, then enter the toss.</p>
        <div className="panel">
          <label className="field" style={{ margin: 0 }}>
            <span className="label">Overs per innings</span>
            {oversSelect(m)}
          </label>
          <p className="hint" style={{ margin: "10px 0 0", fontSize: 14 }}>
            Powerplay: first {m.ppOvers} overs. Each bowler can bowl {m.maxBowlerOvers} overs.
          </p>
        </div>
        <div className="panel">{squadEditor(m, "A")}</div>
        <div className="panel">{squadEditor(m, "B")}</div>
        <div className="panel">
          <div role="group" aria-labelledby="toss-w">
            <p className="label" id="toss-w">
              Toss won by
            </p>
            <div className="seg">
              {(["A", "B"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={cn("btn", toss.w === t && "sel")}
                  aria-pressed={toss.w === t}
                  onClick={() => setToss({ ...toss, w: t })}
                >
                  {m.teams[t].name}
                </button>
              ))}
            </div>
          </div>
          <div role="group" aria-labelledby="toss-d" style={{ marginTop: 16 }}>
            <p className="label" id="toss-d">
              Chose to
            </p>
            <div className="seg">
              {(["bat", "bowl"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  className={cn("btn", toss.d === d && "sel")}
                  aria-pressed={toss.d === d}
                  onClick={() => setToss({ ...toss, d })}
                >
                  {d === "bat" ? "Bat" : "Bowl"}
                </button>
              ))}
            </div>
          </div>
          <p className="hint" style={{ margin: "16px 0" }}>
            {bats ? (
              <>
                <b>{m.teams[bats].name}</b> bat first.
              </>
            ) : (
              "Pick who won the toss and what they chose."
            )}
          </p>
          <button
            type="button"
            className="btn btn-solid btn-block"
            disabled={!bats}
            onClick={() => toss.w && toss.d && push({ t: "toss", w: toss.w, d: toss.d })}
          >
            Start match
          </button>
        </div>
      </section>
    );
  }

  function openView(s: State, m: Match) {
    const t = s.nextBat!;
    const no = s.innings.length + 1;
    const so = no > 2;
    const prev = s.innings[no - 2];
    const title = so
      ? no > 4
        ? `Super over ${Math.floor((no - 1) / 2)}`
        : "Super over"
      : no === 1
        ? "1st innings"
        : "2nd innings";
    // Only picks from the team batting now (an undone toss or a squad edit can leave stale ones)
    const sel = openPick.filter((id) => m.teams[t].players.some((p) => p.id === id));
    return (
      <section className="step" aria-labelledby="open-h">
        <h1 className="step-h" id="open-h">
          {title}: {m.teams[t].name} bat
        </h1>
        <p className="hint">
          {so ? (
            "1 over, 2 wickets. "
          ) : no === 2 ? (
            <>
              Target <b>{prev.runs + 1}</b> in {m.overs} overs.{" "}
            </>
          ) : null}
          Tap the <b>striker</b> first, then the <b>non-striker</b>.
        </p>
        <div className="pick-list">
          {m.teams[t].players.map((p) => {
            const i = sel.indexOf(p.id);
            return (
              <button
                key={p.id}
                type="button"
                className={cn("pick", i >= 0 && "sel")}
                aria-pressed={i >= 0}
                onClick={() => {
                  const j = sel.indexOf(p.id);
                  if (j >= 0) setOpenPick(sel.filter((x) => x !== p.id));
                  else if (sel.length < 2) setOpenPick([...sel, p.id]);
                  else setOpenPick([sel[0], p.id]);
                }}
              >
                {p.name}
                <span className="sub">{i === 0 ? "Striker" : i === 1 ? "Non-striker" : ""}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="btn btn-solid btn-block"
          style={{ marginTop: 16 }}
          disabled={sel.length !== 2}
          onClick={() => {
            const [s1, ns] = sel;
            if (push({ t: "open", s: s1, ns, overs: Number(m.overs) || DEFAULT_OVERS }))
              setOpenPick([]);
          }}
        >
          Start innings
        </button>
      </section>
    );
  }

  function batterView(m: Match, inn: Innings) {
    const list = availableBatters(m, inn);
    const partner = inn.striker || inn.nonStriker;
    return (
      <section className="step" aria-labelledby="bat-h">
        <h1 className="step-h" id="bat-h">
          New batter
        </h1>
        <p className="hint">{partner ? `Joining ${nameOf(m, partner)}. ` : ""}Who’s coming in?</p>
        <div className="pick-list">
          {list.length ? (
            list.map((p) => {
              const b = inn.batters[p.id];
              const ret = b?.status === "retired";
              return (
                <button
                  key={p.id}
                  type="button"
                  className="pick"
                  onClick={() => push({ t: "newbat", id: p.id })}
                >
                  {p.name}
                  <span className="sub">
                    {ret ? `Retired hurt on ${b.runs} (${b.balls}), can return` : ""}
                  </span>
                </button>
              );
            })
          ) : (
            <p className="hint">
              Nobody is left to bat. Add a player under More → Edit squads, or end the innings from
              More.
            </p>
          )}
        </div>
      </section>
    );
  }

  function bowlerList(m: Match, inn: Innings) {
    return (
      <div className="pick-list">
        {bowlerOptions(m, inn).map((o) => (
          <button
            key={o.id}
            type="button"
            className="pick"
            disabled={!!o.block}
            onClick={() => push({ t: "bowler", id: o.id })}
          >
            {o.name}
            <span className="sub">
              {o.block ? o.block : o.figures ? `${o.overs} ov · ${o.figures}` : ""}
            </span>
          </button>
        ))}
      </div>
    );
  }

  function tools() {
    return (
      <div className="tools tools-2">
        <button type="button" className="btn" disabled={!match?.events.length} onClick={undo}>
          {Icon.undo}Undo
        </button>
        <button type="button" className="btn" onClick={() => setSheet({ type: "menu" })}>
          {Icon.more}More
        </button>
      </div>
    );
  }

  function padView(st: State, match: Match) {
    const inn = st.cur!;
    return (
      <>
        {inn.freeHit && <p className="fh-bar">Free hit · only a run out counts</p>}
        <p className="on-now">
          <span>
            Bowling <b>{nameOf(match, inn.bowler)}</b>
          </span>
          <span>
            On strike <b>{nameOf(match, inn.striker)}</b>
          </span>
        </p>
        <div className="mini-over">
          <ThisOver inn={inn} />
        </div>
        <div className="pad" role="group" aria-label="Score this ball">
          {[0, 1, 2, 3].map((r) => (
            <button
              key={r}
              type="button"
              className="btn key"
              aria-label={`${r} run${r === 1 ? "" : "s"}`}
              onClick={() => pushBall({ t: "ball", runs: r })}
            >
              {r}
            </button>
          ))}
          <button
            type="button"
            className="btn key key-4"
            aria-label="Four"
            onClick={() => pushBall({ t: "ball", runs: 4 })}
          >
            4
          </button>
          <button
            type="button"
            className="btn key key-6"
            aria-label="Six"
            onClick={() => pushBall({ t: "ball", runs: 6 })}
          >
            6
          </button>
          <button type="button" className="btn key key-x" onClick={() => setSheet({ type: "wd" })}>
            Wide
          </button>
          <button type="button" className="btn key key-x" onClick={() => setSheet({ type: "nb" })}>
            No ball
          </button>
          <button type="button" className="btn key key-x" onClick={() => setSheet({ type: "b" })}>
            Bye
          </button>
          <button type="button" className="btn key key-x" onClick={() => setSheet({ type: "lb" })}>
            Leg bye
          </button>
          <button
            type="button"
            className="btn key key-x"
            aria-label="5 or more runs"
            onClick={() => setSheet({ type: "more" })}
          >
            5+
          </button>
          <button
            type="button"
            className="btn key key-undo"
            disabled={!match.events.length}
            onClick={undo}
          >
            {Icon.undo}Undo
          </button>
          <button
            type="button"
            className="btn key key-w"
            onClick={() =>
              setSheet({ type: "wicket", d: "normal", how: null, out: null, f: "", runs: 0 })
            }
          >
            Wicket
          </button>
        </div>
        <div className="tools">
          <button
            type="button"
            className="btn"
            onClick={() => {
              push({ t: "swap" });
              say(`On strike: ${nameOf(match, inn.nonStriker)}`);
            }}
          >
            {Icon.swap}Swap strike
          </button>
          <button type="button" className="btn" onClick={() => setSheet({ type: "retire" })}>
            Retired hurt
          </button>
          <button type="button" className="btn" onClick={() => setSheet({ type: "menu" })}>
            {Icon.more}More
          </button>
        </div>
      </>
    );
  }

  // ---------- sheets ----------

  function sheetView(s: Sheet, m: Match) {
    const inn = st?.cur ?? null;
    const close = (label = "Cancel", solid = false) => (
      <div className="actions one">
        <button
          type="button"
          className={cn("btn", solid && "btn-solid")}
          onClick={() => setSheet(null)}
        >
          {label}
        </button>
      </div>
    );
    let html: ReactNode = null;
    const rs = RUN_SHEETS[s.type];
    if (rs) {
      html = (
        <>
          <h2 id="sheet-title">{rs.title}</h2>
          <p className="hint">{rs.hint}</p>
          <div className="grid-btns">
            {rs.opts.map((n) => (
              <button
                key={n}
                type="button"
                className="btn key"
                onClick={() => pushBall({ t: "ball", runs: n, x: rs.x })}
              >
                {rs.label(n)}
              </button>
            ))}
          </div>
          {close()}
        </>
      );
    } else if (s.type === "wicket" && inn) {
      const hows = allowedHows(s.d, inn.freeHit);
      const how = s.how && hows.includes(s.how) ? s.how : hows.length === 1 ? hows[0] : null;
      const needFielder = how === "caught" || how === "runout" || how === "stumped";
      const ok = how && (how !== "runout" || s.out);
      const set = (patch: Partial<Extract<Sheet, { type: "wicket" }>>) =>
        setSheet({ ...s, ...patch });
      html = (
        <>
          <h2 id="sheet-title">Wicket</h2>
          <p className="hint">
            {inn.freeHit && (
              <>
                <b>Free hit:</b> only a run out counts.{" "}
              </>
            )}
            Bowler: {nameOf(m, inn.bowler)}
          </p>
          <div className="group" role="group" aria-labelledby="w-del">
            <p className="label" id="w-del">
              Delivery
            </p>
            <div className="seg">
              {(
                [
                  ["normal", "Normal"],
                  ["wd", "Wide"],
                  ["nb", "No ball"],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  className={cn("btn", s.d === v && "sel")}
                  aria-pressed={s.d === v}
                  onClick={() => set({ d: v })}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="group" role="group" aria-labelledby="w-how">
            <p className="label" id="w-how">
              How out
            </p>
            <div className="grid-btns how-btns">
              {hows.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={cn("btn", how === h && "sel")}
                  aria-pressed={how === h}
                  onClick={() => set({ how: h })}
                >
                  {HOW_LABEL[h]}
                </button>
              ))}
            </div>
          </div>
          {how === "runout" ? (
            <>
              <div className="group" role="group" aria-labelledby="w-who">
                <p className="label" id="w-who">
                  Who is out?
                </p>
                <div className="seg">
                  {[inn.striker, inn.nonStriker].map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={cn("btn", s.out === id && "sel")}
                      aria-pressed={s.out === id}
                      onClick={() => set({ out: id })}
                    >
                      {nameOf(m, id)}
                      {id === inn.striker ? " (striker)" : ""}
                    </button>
                  ))}
                </div>
              </div>
              <div className="group" role="group" aria-labelledby="w-runs">
                <p className="label" id="w-runs">
                  Runs completed before the run out
                </p>
                <div className="seg">
                  {[0, 1, 2, 3].map((r) => (
                    <button
                      key={r}
                      type="button"
                      className={cn("btn", s.runs === r && "sel")}
                      aria-pressed={s.runs === r}
                      onClick={() => set({ runs: r })}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="hint">
              Out: <b>{nameOf(m, inn.striker)}</b>, the striker
            </p>
          )}
          {needFielder && (
            <div className="group">
              <label className="field" style={{ margin: 0 }}>
                <span className="label">
                  {how === "stumped" ? "Wicket keeper" : "Fielder"} (optional)
                </span>
                <select className="input" value={s.f} onChange={(e) => set({ f: e.target.value })}>
                  <option value="">Not recorded</option>
                  {m.teams[inn.bowl].players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="actions">
            <button type="button" className="btn" onClick={() => setSheet(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-solid"
              disabled={!ok}
              onClick={() => {
                if (!how || (how === "runout" && !s.out)) return;
                const w: { how: How; out?: string; f?: string } = { how };
                if (how === "runout" && s.out) w.out = s.out;
                if (s.f) w.f = s.f;
                const out = how === "runout" ? s.out : inn.striker;
                push({
                  t: "ball",
                  runs: how === "runout" ? s.runs : 0,
                  x: s.d === "normal" ? null : s.d,
                  w,
                });
                say(`${nameOf(m, out)} is out`);
              }}
            >
              Record wicket
            </button>
          </div>
        </>
      );
    } else if (s.type === "retire" && inn) {
      html = (
        <>
          <h2 id="sheet-title">Retired hurt</h2>
          <p className="hint">Not a wicket. They can come back to bat later.</p>
          <div className="pick-list">
            {([inn.striker, inn.nonStriker].filter(Boolean) as string[]).map((id) => (
              <button
                key={id}
                type="button"
                className="pick"
                onClick={() => push({ t: "retire", id })}
              >
                {nameOf(m, id)}
                <span className="sub">
                  {inn.batters[id].runs} ({inn.batters[id].balls})
                </span>
              </button>
            ))}
          </div>
          {close()}
        </>
      );
    } else if (s.type === "menu") {
      const live = inn && !inn.done;
      html = (
        <>
          <h2 id="sheet-title">More</h2>
          <div className="pick-list" style={{ marginTop: 12 }}>
            {st?.needs === "ball" && (
              <button
                type="button"
                className="pick"
                onClick={() => setSheet({ type: "change-bowler" })}
              >
                Change bowler mid-over<span className="sub">for an injury</span>
              </button>
            )}
            <button
              type="button"
              className="pick"
              onClick={() => setSheet({ type: "squads", t: "A" })}
            >
              Edit squads<span className="sub">add or remove players</span>
            </button>
            <button type="button" className="pick" onClick={() => setSheet({ type: "overs" })}>
              Overs per innings<span className="sub">{m.overs}</span>
            </button>
            {live && (
              <button type="button" className="pick" onClick={() => setSheet({ type: "end" })}>
                End this innings now
              </button>
            )}
            {m.events.length > 0 && (
              <button type="button" className="pick" onClick={() => setSheet({ type: "reset" })}>
                Reset scores<span className="sub">clear test data</span>
              </button>
            )}
            <a className="pick" href="/" target="_blank" rel="noopener">
              Open the live page<span className="sub">new tab</span>
            </a>
            <button
              type="button"
              className="pick"
              onClick={() => {
                setSheet(null);
                logout();
              }}
            >
              Sign out
            </button>
          </div>
          {close("Close")}
        </>
      );
    } else if (s.type === "change-bowler") {
      html = (
        <>
          <h2 id="sheet-title">Change bowler</h2>
          <p className="hint">Only if the bowler can’t finish the over.</p>
          {inn && bowlerList(m, inn)}
          {close()}
        </>
      );
    } else if (s.type === "squads") {
      html = (
        <>
          <h2 id="sheet-title">Squads</h2>
          <p className="hint">
            Changes show on the live page straight away. Players who have batted or bowled can’t be
            removed.
          </p>
          <div className="seg" style={{ marginBottom: 14 }}>
            {(["A", "B"] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={cn("btn", s.t === k && "sel")}
                aria-pressed={s.t === k}
                onClick={() => setSheet({ type: "squads", t: k })}
              >
                {m.teams[k].name}
              </button>
            ))}
          </div>
          {squadEditor(m, s.t)}
          {close("Done", true)}
        </>
      );
    } else if (s.type === "overs") {
      html = (
        <>
          <h2 id="sheet-title">Overs per innings</h2>
          <p className="hint">
            Changes this innings and the ones after it. A finished innings keeps its overs. You
            can’t go below the overs already bowled.
          </p>
          <label className="field">
            <span className="sr-only">Overs per innings</span>
            {oversSelect(m)}
          </label>
          {close("Done", true)}
        </>
      );
    } else if (s.type === "reset") {
      html = (
        <>
          <h2 id="sheet-title">Reset all scores?</h2>
          <p className="hint">
            This clears the toss and every ball, sets overs back to {DEFAULT_OVERS} and goes back to
            match setup. Squads stay as they are. Use it to clear test data before the real match.{" "}
            <b>It can’t be undone.</b>
          </p>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setSheet(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-solid"
              onClick={() => {
                setOpenPick([]);
                setToss({ w: null, d: null });
                update((mm) => {
                  mm.events = [];
                  mm.overs = DEFAULT_OVERS;
                  mm.time = START_TIME;
                  mm.startsAt = STARTS_AT;
                });
                say("Scores cleared");
              }}
            >
              Reset scores
            </button>
          </div>
        </>
      );
    } else if (s.type === "end") {
      html = (
        <>
          <h2 id="sheet-title">End this innings?</h2>
          <p className="hint">Only do this if the innings has to stop early. You can undo it.</p>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setSheet(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-solid" onClick={() => push({ t: "end" })}>
              End innings
            </button>
          </div>
        </>
      );
    }
    return (
      <div
        className="sheet-bg"
        onClick={(e) => {
          if (e.target === e.currentTarget) setSheet(null);
        }}
      >
        <SheetFrame focusKey={s.type}>{html}</SheetFrame>
      </div>
    );
  }

  // Decide the screen last: the helpers above must exist before they are called.
  let body: ReactNode;
  if (!loaded || authed === null) {
    body = <p className="empty">Loading…</p>;
  } else if (!authed) {
    body = <Login />;
  } else if (!match && info.error) {
    body = (
      <section className="step">
        <h1 className="step-h">Can’t reach the score server</h1>
        <p className="hint">{info.error}. Check the phone’s internet connection, then try again.</p>
        <button type="button" className="btn btn-solid btn-block" onClick={() => location.reload()}>
          Try again
        </button>
      </section>
    );
  } else if ((!match || !st) && !noMatch) {
    body = (
      <section className="step">
        <h1 className="step-h">Connecting…</h1>
        <p className="hint">
          Waiting for the score server. If this phone has no signal, it will load as soon as the
          signal is back.
        </p>
        <button type="button" className="btn btn-block" onClick={() => location.reload()}>
          Try again
        </button>
      </section>
    );
  } else if (!match || !st) {
    body = (
      <section className="step">
        <h1 className="step-h">No match yet</h1>
        <p className="hint">
          Create the match with the teams and rules from the WhatsApp announcement. You can edit
          squads and overs next.
        </p>
        <button
          type="button"
          className="btn btn-solid btn-block"
          onClick={() => {
            const m = seedMatch();
            saveMatch(m);
            setMatch(m);
          }}
        >
          Create match
        </button>
      </section>
    );
  } else {
    body = (
      <>
        {st.needs !== "toss" && st.cur && (
          <div className={`mini kit-${kitOf(match, st.cur.bat)}`}>
            {st.result && st.needs === "finished" && (
              <p className="ribbon ribbon-solid">{st.result.text}</p>
            )}
            <Board match={match} st={st} compact />
            <Chase inn={st.cur} />
          </div>
        )}
        {renderStep(st, match)}
        <p
          className={cn(
            "save-state",
            !isLocal && (saveState.error || saveState.offline || info.error) && "warn",
          )}
          aria-live="polite"
        >
          {saveText()}
        </p>
      </>
    );
  }

  return (
    <>
      <a className="skip" href="#app">
        Skip to scoring
      </a>
      {isLocal && (
        <div className="banner">Test mode: no database connected, any password works</div>
      )}
      {otherScorer && (
        <div className="banner banner-warn" role="alert">
          Another phone or tab is also scoring. Use one phone only: close the other one, then{" "}
          <button type="button" className="banner-btn" onClick={() => location.reload()}>
            reload here
          </button>
        </div>
      )}
      <header className="hdr">
        <div className="shell hdr-row scorer-row">
          <span className="brand">
            <Mark className="brand-mark" />
            <span className="brand-word" translate="no">
              <b>SPL Scorer</b>
              <small>Softqube Premier League</small>
            </span>
          </span>
          <div className="hdr-end">
            <a className="icon-btn" href="/" target="_blank" rel="noopener">
              Live page
            </a>
          </div>
        </div>
      </header>
      <main className="shell scorer" id="app" tabIndex={-1}>
        {body}
      </main>
      {sheet && match && sheetView(sheet, match)}
      <div className="toasts" role="status" aria-live="polite">
        {toast && (
          <div className="toast" key={toast.n}>
            {toast.text}
          </div>
        )}
      </div>
    </>
  );
}

/** Moves focus into a bottom sheet when it opens (not on every redraw inside it). */
function SheetFrame({ focusKey, children }: { focusKey: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, [focusKey]);
  return (
    <div
      className="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
      tabIndex={-1}
      ref={ref}
    >
      {children}
    </div>
  );
}

function Login() {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const pw = String(new FormData(e.currentTarget).get("pw") || "");
    setBusy(true);
    setErr("");
    try {
      await login(pw);
    } catch (error) {
      const er = error as { message?: string; status?: number };
      const msg = String(er.message || er).toLowerCase();
      setErr(
        er.status === 429 || msg.includes("rate")
          ? "Too many tries. Wait a minute, then try again."
          : msg.includes("fetch") || msg.includes("network")
            ? "No internet connection. Check the phone’s data or Wi-Fi, then try again."
            : msg.includes("invalid")
              ? "Wrong password. Check it and try again."
              : er.message || "Sign in failed. Try again.",
      );
      setBusy(false);
    }
  };
  return (
    <section className="login" aria-labelledby="login-h">
      <Mark className="login-mark" />
      <h1 className="step-h" id="login-h">
        Scorer sign in
      </h1>
      <p className="hint">
        Only the scorer can change the score. Everyone else follows it on the live page.
      </p>
      <form onSubmit={onSubmit} className="panel">
        <label className="field">
          <span className="label">Scorer password</span>
          <input
            className="input"
            type="password"
            name="pw"
            autoComplete="current-password"
            required
          />
        </label>
        <button className="btn btn-solid btn-block" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <p className="err" role="alert">
          {err}
        </p>
      </form>
    </section>
  );
}
