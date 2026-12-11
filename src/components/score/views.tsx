"use client";
import { useEffect, useState } from "react";
import {
  availableBatters,
  dismissal,
  feedWords,
  findPlayer,
  inningsTitle,
  nameOf,
  oversText,
  runRate,
  strikeRate,
  type Innings,
  type LogEntry,
  type Match,
  type State,
  type TeamKey,
} from "@/lib/engine";
import { START_TIME, STARTS_AT, WHEN_TIME } from "@/lib/seed";
import { roleLabel } from "@/lib/players";
import {
  Avatar,
  Ball,
  BallLegend,
  Chip,
  kitOf,
  Odometer,
  OverStrip,
  plural,
  PosterBall,
} from "./bits";
import { Manhattan, Worm } from "./charts";

const maxOv = (inn: Innings) => inn.maxBalls / 6;

/** One sentence a screen reader announces when the score changes. */
export function summaryText(match: Match, st: State) {
  const inn = st.cur;
  if (!inn) return "";
  if (st.needs === "finished" && st.result) return `${st.result.text}.`;
  let s = `${match.teams[inn.bat].name} ${inn.runs} for ${inn.wkts} after ${oversText(inn.balls)} of ${maxOv(inn)} overs.`;
  if (inn.freeHit && !inn.done) s += " Free hit.";
  if (inn.target != null && !inn.done)
    s += ` Need ${inn.target - inn.runs} from ${inn.maxBalls - inn.balls} balls.`;
  return s;
}

/** The kit the page wears right now: batting side, or the winner once it's over. */
export function pageKit(match: Match, st: State) {
  if (st.needs === "finished" && st.result?.winner) return kitOf(match, st.result.winner);
  if (st.cur) return kitOf(match, st.cur.bat);
  return "light" as const;
}

// ---------- scoreboard ----------

export function Board({
  match,
  st,
  compact = false,
}: {
  match: Match;
  st: State;
  compact?: boolean;
}) {
  const inn = st.cur!;
  const ov = Math.floor(inn.balls / 6);
  const tags = [];
  if (inn.superOver)
    tags.push(
      <span key="so" className="tag tag-solid">
        Super over
      </span>,
    );
  if (!inn.done && inn.balls < inn.ppBalls)
    tags.push(
      <span key="pp" className="tag">
        Powerplay
      </span>,
    );
  if (!inn.done && inn.freeHit)
    tags.push(
      <span key="fh" className="tag tag-solid tag-flash">
        Free hit
      </span>,
    );
  return (
    <section className="board" aria-labelledby="board-team">
      <header className="board-top">
        <Chip match={match} t={inn.bat} />
        <h2 className="board-team" id="board-team">
          {match.teams[inn.bat].name}
        </h2>
        <span className="board-inns eyebrow">{inningsTitle(inn)}</span>
      </header>
      <p
        className="score"
        aria-hidden="true"
        style={compact ? { fontSize: "clamp(84px, 22vw, 132px)" } : undefined}
      >
        <Odometer value={inn.runs} />
        <span className="score-slash">/</span>
        <span className="score-wk">
          <Odometer value={inn.wkts} />
        </span>
      </p>
      <p className="sr-only">
        {inn.runs} for {inn.wkts} after {oversText(inn.balls)} of {maxOv(inn)} overs
      </p>
      <p className="board-meta">
        <span>
          <b>
            {ov}.{inn.balls % 6}
          </b>
          of {maxOv(inn)} overs
        </span>
        <span>
          <b>{runRate(inn.runs, inn.balls)}</b>run rate
        </span>
        {inn.target != null && (
          <span>
            <b>{inn.target}</b>target
          </span>
        )}
      </p>
      {tags.length > 0 && <div className="tags">{tags}</div>}
    </section>
  );
}

export function Chase({ inn }: { inn: Innings }) {
  if (inn.target == null || inn.done) return null;
  const need = inn.target - inn.runs;
  const left = inn.maxBalls - inn.balls;
  if (need <= 0) return null;
  const rrr = left ? ((need * 6) / left).toFixed(2) : "–";
  const pct = Math.min(1, inn.runs / inn.target);
  return (
    <section className="chase" aria-label="The chase">
      <p className="chase-line">
        Need {need} <span>off {plural(left, "ball")}</span>
      </p>
      <div className="track" aria-hidden="true">
        <i style={{ transform: `scaleX(${pct})` }} />
      </div>
      <p className="chase-foot">
        <span>
          {inn.runs} of {inn.target}
        </span>
        <span>Required rate {rrr}</span>
      </p>
    </section>
  );
}

function Stats({ inn }: { inn: Innings }) {
  const ex = inn.extras.wd + inn.extras.nb + inn.extras.b + inn.extras.lb;
  const items: [string, React.ReactNode][] = [
    [
      "Partnership",
      inn.done ? (
        "–"
      ) : (
        <>
          {inn.partnership.runs}
          <small>({inn.partnership.balls})</small>
        </>
      ),
    ],
    ["Extras", ex],
    ["Fours", Object.values(inn.batters).reduce((s, b) => s + b.fours, 0)],
    ["Sixes", Object.values(inn.batters).reduce((s, b) => s + b.sixes, 0)],
  ];
  return (
    <dl className="stats">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Batters({ match, inn }: { match: Match; inn: Innings }) {
  const ids = [inn.striker, inn.nonStriker].filter(Boolean) as string[];
  if (!ids.length) return null;
  return (
    <section className="block">
      <h3 className="h-sec">Batting</h3>
      <ul className="people">
        {ids.map((id) => {
          const b = inn.batters[id];
          const strike = id === inn.striker;
          return (
            <li key={id} className="person">
              <span className="p-name">
                <i className={strike ? "on-strike" : "off-strike"} aria-hidden="true" />
                <Avatar match={match} id={id} name={nameOf(match, id)} size={44} />
                <span>
                  {strike && <span className="sr-only">On strike: </span>}
                  {nameOf(match, id)}
                </span>
              </span>
              <span className="p-fig">
                <b>{b.runs}</b>
                <small>({b.balls})</small>
              </span>
              <span className="p-meta">
                {plural(b.fours, "four")} · {b.sixes === 1 ? "1 six" : `${b.sixes} sixes`} · strike
                rate {strikeRate(b.runs, b.balls)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function BowlerNow({ match, inn }: { match: Match; inn: Innings }) {
  const id = inn.bowler || inn.lastOverBowler;
  const b = id ? inn.bowlers[id] : null;
  if (!b || !id) return null;
  return (
    <section className="block">
      <h3 className="h-sec">
        Bowling <small>{inn.bowler ? "this over" : "last over"}</small>
      </h3>
      <ul className="people">
        <li className="person">
          <span className="p-name">
            <Avatar match={match} id={id} name={nameOf(match, id)} size={44} />
            <span>{nameOf(match, id)}</span>
          </span>
          <span className="p-fig">
            <b>
              {b.wkts}-{b.runs}
            </b>
            <small>({oversText(b.balls)})</small>
          </span>
          <span className="p-meta">
            {plural(b.maidens, "maiden")} · economy {runRate(b.runs, b.balls)}
            {b.wd || b.nb
              ? ` · ${[b.wd ? plural(b.wd, "wide") : "", b.nb ? plural(b.nb, "no ball") : ""].filter(Boolean).join(", ")}`
              : ""}
          </span>
        </li>
      </ul>
    </section>
  );
}

export function ThisOver({ inn }: { inn: Innings }) {
  const last = inn.overs[inn.overs.length - 1];
  const showLast = !last.length && inn.overs.length > 1;
  const list = showLast ? inn.overs[inn.overs.length - 2] : last;
  const title = showLast ? "Last over" : "This over";
  const n = showLast ? inn.overs.length - 1 : inn.overs.length;
  const runs = inn.overRuns[n - 1] ?? 0;
  return (
    <section className="block" aria-label={title}>
      <h3 className="h-sec">
        {title}{" "}
        <small>
          over {n} · {plural(runs, "run")}
        </small>
      </h3>
      <OverStrip balls={list} label={title} />
    </section>
  );
}

function LastWicket({ match, inn }: { match: Match; inn: Innings }) {
  if (!inn.lastWkt) return null;
  const b = inn.batters[inn.lastWkt];
  const f = inn.fow.find((x) => x.id === inn.lastWkt);
  if (!b || b.status !== "out" || !f) return null;
  return (
    <p
      className="ribbon"
      style={{
        fontSize: 17,
        textTransform: "none",
        letterSpacing: 0,
        fontFamily: "var(--font-sans)",
        fontWeight: 500,
      }}
    >
      <span
        className="bl bl-w"
        style={{ "--s": "34px", fontSize: 15 } as React.CSSProperties}
        aria-hidden="true"
      >
        W
      </span>
      <span>
        <b>
          {nameOf(match, b.id)} {b.runs} ({b.balls})
        </b>{" "}
        {dismissal(match, b)}. {f.runs}/{f.n} in {oversText(f.balls)} overs.
      </span>
    </p>
  );
}

/** Ball-by-ball, newest first, grouped by over. */
export function Feed({ match, inn, limit = 24 }: { match: Match; inn: Innings; limit?: number }) {
  if (!inn.log.length)
    return <p className="muted">Ball-by-ball commentary starts with the first ball.</p>;
  const recent = inn.log.slice(-limit).reverse();
  const groups: { over: number; balls: LogEntry[] }[] = [];
  for (const e of recent) {
    const g = groups[groups.length - 1];
    if (g && g.over === e.over) g.balls.push(e);
    else groups.push({ over: e.over, balls: [e] });
  }
  return (
    <ol className="feed">
      {groups.map((g) => {
        const end = g.balls[0];
        return (
          <li key={g.over}>
            <p className="feed-over">
              Over {g.over + 1}
              <span>
                {plural(inn.overRuns[g.over] ?? 0, "run")} · {match.teams[inn.bat].short}{" "}
                {end.score}
              </span>
            </p>
            <ol className="feed" aria-label={`Over ${g.over + 1}`}>
              {g.balls.map((e, i) => (
                <li key={`${e.n}-${i}`} className="feed-ball">
                  <span className="feed-n">{e.n}</span>
                  <Ball b={e.mark} />
                  <span className="feed-txt">
                    <b>{feedWords(e)}</b>
                    <span>
                      {nameOf(match, e.bowler)} to {nameOf(match, e.striker)}
                      {e.out && e.out !== e.striker ? ` · ${nameOf(match, e.out)} run out` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </li>
        );
      })}
    </ol>
  );
}

function Earlier({ match, st }: { match: Match; st: State }) {
  const prev = st.innings.slice(0, -1);
  if (!prev.length) return null;
  return (
    <section className="block">
      <h3 className="h-sec">Earlier innings</h3>
      <ul className="others">
        {prev.map((i) => (
          <li key={i.no}>
            <Chip match={match} t={i.bat} />
            <span className="o-team">
              {match.teams[i.bat].name}
              <small>{inningsTitle(i)}</small>
            </span>
            <b>
              {i.runs}/{i.wkts}
            </b>
            <span className="o-ov">{oversText(i.balls)} ov</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatusRibbon({ match, st }: { match: Match; st: State }) {
  const inn = st.cur!;
  if (inn.done && st.result?.tie)
    return <p className="ribbon ribbon-solid">{st.result.text}. Super over next.</p>;
  if (inn.done && inn.no === 1)
    return (
      <p className="ribbon ribbon-solid">
        Innings break · {match.teams[inn.bowl].name} need {inn.runs + 1} to win
      </p>
    );
  if (inn.done && inn.no % 2 === 1)
    return (
      <p className="ribbon ribbon-solid">
        {inn.endReason} · {match.teams[inn.bowl].name} need {inn.runs + 1}
      </p>
    );
  if (inn.done) return <p className="ribbon">{inn.endReason}</p>;
  return null;
}

/** Live tab while a match is on (or at a break). */
export function LiveTab({
  match,
  st,
  updated,
}: {
  match: Match;
  st: State;
  updated?: React.ReactNode;
}) {
  const inn = st.cur!;
  const pair = inn.no % 2 === 0 ? ([st.innings[inn.no - 2], inn] as const) : null;
  return (
    <div className="shell live-grid">
      <div className="col">
        <StatusRibbon match={match} st={st} />
        <Board match={match} st={st} />
        <Chase inn={inn} />
        <Stats inn={inn} />
        {!inn.done && (
          <div className="col card" style={{ gap: 22 }}>
            <Batters match={match} inn={inn} />
            <BowlerNow match={match} inn={inn} />
          </div>
        )}
        <ThisOver inn={inn} />
        <LastWicket match={match} inn={inn} />
        {updated}
      </div>
      <div className="col">
        {pair && pair[0] && (
          <section className="block">
            <h3 className="h-sec">
              Run race <small>runs after each over</small>
            </h3>
            <Worm a={pair[0]} b={pair[1]} match={match} />
          </section>
        )}
        <section className="block">
          <h3 className="h-sec">
            Runs per over <small>{match.teams[inn.bat].short}</small>
          </h3>
          <Manhattan inn={inn} match={match} />
        </section>
        <section className="block">
          <h3 className="h-sec">Ball by ball</h3>
          <Feed match={match} inn={inn} />
          <BallLegend />
        </section>
        <Earlier match={match} st={st} />
        {st.toss && <p className="muted">{tossLine(match, st)}</p>}
      </div>
    </div>
  );
}

export function tossLine(match: Match, st: State) {
  if (!st.toss) return "";
  return `${match.teams[st.toss.w].name} won the toss and chose to ${st.toss.d}.`;
}

// ---------- pre-match ----------

function useCountdown(iso: string) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  if (now == null) return null;
  const ms = Math.max(0, new Date(iso).getTime() - now);
  const s = Math.floor(ms / 1000);
  return {
    d: Math.floor(s / 86400),
    h: Math.floor((s % 86400) / 3600),
    m: Math.floor((s % 3600) / 60),
    s: s % 60,
    done: ms === 0,
  };
}

export function PreMatch({ match, st }: { match: Match; st: State }) {
  const cd = useCountdown(STARTS_AT);
  const pad = (n: number) => String(n).padStart(2, "0");
  const side = (t: TeamKey) => (
    <div className={`poster-side kit-${kitOf(match, t)}`}>
      <Chip match={match} t={t} />
      <h2 className="poster-name">{match.teams[t].name}</h2>
      <span className="poster-kit">
        {match.teams[t].dress} kit · {match.teams[t].players.length} players
      </span>
    </div>
  );
  return (
    <>
      <section className="poster" aria-label="Match">
        {side("A")}
        {side("B")}
        <div className="poster-ball">
          <PosterBall />
        </div>
        <div className="poster-head" aria-hidden="true">
          <span className="vs">VS</span>
        </div>
      </section>
      <div className="shell">
        <section className="countdown" aria-label="Starts in">
          <p className="eyebrow">
            {st.toss ? tossLine(match, st) : cd?.done ? "Starting soon" : "First ball in"}
          </p>
          {!st.toss && !cd?.done && (
            <div className="cd-row" aria-live="off" role="timer">
              {(
                [
                  [cd ? cd.d : "–", "days"],
                  [cd ? pad(cd.h) : "––", "hours"],
                  [cd ? pad(cd.m) : "––", "min"],
                  [cd ? pad(cd.s) : "––", "sec"],
                ] as const
              ).map(([v, l], i) => (
                <div key={l} style={{ display: "flex", gap: "clamp(10px, 3vw, 40px)" }}>
                  {i > 0 && (
                    <span className="cd-sep" aria-hidden="true">
                      :
                    </span>
                  )}
                  <div className="cd-cell">
                    <b>{v}</b>
                    <span className="eyebrow">{l}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        <dl className="facts">
          <div>
            <dt>When</dt>
            <dd>
              {match.date.replace(/^\w+, /, "")} · {WHEN_TIME}
            </dd>
          </div>
          <div>
            <dt>Where</dt>
            <dd>
              {match.venue}
              <MapButton href={match.map} />
            </dd>
          </div>
          <div>
            <dt>Format</dt>
            <dd>
              {match.overs} overs · {match.ppOvers} powerplay
            </dd>
          </div>
          <div>
            <dt>Umpire</dt>
            <dd>{match.umpire}</dd>
          </div>
        </dl>
      </div>
    </>
  );
}

// ---------- result ----------

function topPerformers(match: Match, st: State) {
  let bat: { id: string; runs: number; balls: number; t: TeamKey } | null = null;
  let bowl: { id: string; wkts: number; runs: number; balls: number; t: TeamKey } | null = null;
  for (const inn of st.innings) {
    for (const b of Object.values(inn.batters)) {
      if (!bat || b.runs > bat.runs || (b.runs === bat.runs && b.balls < bat.balls))
        bat = { id: b.id, runs: b.runs, balls: b.balls, t: inn.bat };
    }
    for (const b of Object.values(inn.bowlers)) {
      if (!b.balls) continue;
      if (!bowl || b.wkts > bowl.wkts || (b.wkts === bowl.wkts && b.runs < bowl.runs))
        bowl = { id: b.id, wkts: b.wkts, runs: b.runs, balls: b.balls, t: inn.bowl };
    }
  }
  return { bat, bowl };
}

export function ResultView({ match, st }: { match: Match; st: State }) {
  const { bat, bowl } = topPerformers(match, st);
  const first = st.innings.slice(0, 2);
  return (
    <div className="shell result">
      <div className="result-kicker">
        <span className="tag tag-solid">Final</span>
        <span className="eyebrow">{match.title}</span>
      </div>
      <h2 className="result-title">{st.result?.text}</h2>
      <div className="result-scores">
        {st.innings.map((i) => (
          <div key={i.no} className={`rs kit-${kitOf(match, i.bat)}`}>
            <span className="rs-team">
              <Chip match={match} t={i.bat} />
              {match.teams[i.bat].name}
            </span>
            <span className="rs-score">
              {i.runs}/{i.wkts}
              <small>
                {oversText(i.balls)} ov · {inningsTitle(i)}
              </small>
            </span>
          </div>
        ))}
      </div>
      <div className="stars" style={{ marginTop: 32 }}>
        {bat && (
          <div className="star">
            <span className="eyebrow">Top scorer</span>
            <b>
              {bat.runs} <small style={{ fontSize: 20 }}>({bat.balls})</small>
            </b>
            <strong className="star-who">
              <Avatar match={match} id={bat.id} name={nameOf(match, bat.id)} size={44} />
              {nameOf(match, bat.id)} · {match.teams[bat.t].short}
            </strong>
          </div>
        )}
        {bowl && (
          <div className="star">
            <span className="eyebrow">Best bowling</span>
            <b>
              {bowl.wkts}-{bowl.runs}{" "}
              <small style={{ fontSize: 20 }}>({oversText(bowl.balls)})</small>
            </b>
            <strong className="star-who">
              <Avatar match={match} id={bowl.id} name={nameOf(match, bowl.id)} size={44} />
              {nameOf(match, bowl.id)} · {match.teams[bowl.t].short}
            </strong>
          </div>
        )}
      </div>
      {first.length === 2 && (
        <section className="race block" style={{ marginTop: 32 }}>
          <h3 className="h-sec">Run race</h3>
          <Worm a={first[0]} b={first[1]} match={match} />
        </section>
      )}
      {st.toss && (
        <p className="muted" style={{ marginTop: 24 }}>
          {tossLine(match, st)} Umpire: {match.umpire}.
        </p>
      )}
    </div>
  );
}

// ---------- scorecard ----------

export function Scorecard({ match, st }: { match: Match; st: State }) {
  if (!st.innings.length)
    return <p className="shell empty">The scorecard fills in from the first ball.</p>;
  return (
    <div className="shell sc">
      {st.innings.map((inn) => {
        const yet = availableBatters(match, inn).filter((p) => !inn.batters[p.id]);
        const ex = inn.extras;
        const exTotal = ex.wd + ex.nb + ex.b + ex.lb;
        const bowl = inn.bowlOrder.filter(
          (id) => inn.bowlers[id].balls || inn.bowlers[id].runs || (id === inn.bowler && !inn.done),
        );
        return (
          <section key={inn.no} className="sc-inn" aria-labelledby={`sc-${inn.no}`}>
            <header className="sc-head">
              <Chip match={match} t={inn.bat} />
              <h2 id={`sc-${inn.no}`}>
                {match.teams[inn.bat].name}
                <small>
                  {inningsTitle(inn)}
                  {inn.done && inn.endReason ? ` · ${inn.endReason}` : ""}
                </small>
              </h2>
              <b className="sc-total">
                {inn.runs}/{inn.wkts}
                <small>
                  {oversText(inn.balls)} ov · RR {runRate(inn.runs, inn.balls)}
                </small>
              </b>
            </header>
            <div className="sc-cols">
              <div className="col" style={{ gap: 18 }}>
                <table className="tbl">
                  <caption className="sr-only">Batting, {match.teams[inn.bat].name}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Batter</th>
                      <th scope="col">
                        <abbr title="Runs">R</abbr>
                      </th>
                      <th scope="col">
                        <abbr title="Balls">B</abbr>
                      </th>
                      <th scope="col">4s</th>
                      <th scope="col">6s</th>
                      <th scope="col">
                        <abbr title="Strike rate">SR</abbr>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {inn.order.map((id) => {
                      const b = inn.batters[id];
                      const p = findPlayer(match, id);
                      const live = b.status === "batting" && !inn.done;
                      return (
                        <tr key={id}>
                          <th scope="row" className="name">
                            {p?.name}
                            {p?.tag ? <span className="cap">{p.tag}</span> : null}
                            {live && id === inn.striker ? (
                              <span className="sr-only"> on strike</span>
                            ) : null}
                            <span className="how">
                              {live
                                ? id === inn.striker
                                  ? "batting ●"
                                  : "batting"
                                : dismissal(match, b)}
                            </span>
                          </th>
                          <td className="big">{b.runs}</td>
                          <td>{b.balls}</td>
                          <td>{b.fours}</td>
                          <td>{b.sixes}</td>
                          <td className="muted">{strikeRate(b.runs, b.balls)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <dl className="lines">
                  <div>
                    <dt>Extras</dt>
                    <dd>
                      <b>{exTotal}</b>
                      <small>
                        wides {ex.wd} · no balls {ex.nb} · byes {ex.b} · leg byes {ex.lb}
                      </small>
                    </dd>
                  </div>
                  {yet.length > 0 && (
                    <div>
                      <dt>{inn.done ? "Did not bat" : "Yet to bat"}</dt>
                      <dd>{yet.map((p) => p.name).join(", ")}</dd>
                    </div>
                  )}
                  {inn.fow.length > 0 && (
                    <div>
                      <dt>Fall of wickets</dt>
                      <dd>
                        {inn.fow
                          .map(
                            (f) =>
                              `${f.runs}/${f.n} (${nameOf(match, f.id)}, ${oversText(f.balls)})`,
                          )
                          .join(" · ")}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
              <div className="col" style={{ gap: 24 }}>
                {bowl.length > 0 && (
                  <table className="tbl">
                    <caption className="sr-only">Bowling, {match.teams[inn.bowl].name}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Bowler</th>
                        <th scope="col">
                          <abbr title="Overs">O</abbr>
                        </th>
                        <th scope="col">
                          <abbr title="Maidens">M</abbr>
                        </th>
                        <th scope="col">
                          <abbr title="Runs">R</abbr>
                        </th>
                        <th scope="col">
                          <abbr title="Wickets">W</abbr>
                        </th>
                        <th scope="col">
                          <abbr title="Economy">Econ</abbr>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {bowl.map((id) => {
                        const b = inn.bowlers[id];
                        const x = [
                          b.wd ? plural(b.wd, "wide") : "",
                          b.nb ? plural(b.nb, "no ball") : "",
                        ]
                          .filter(Boolean)
                          .join(", ");
                        return (
                          <tr key={id}>
                            <th scope="row" className="name">
                              {nameOf(match, id)}
                              {x && <span className="how">{x}</span>}
                            </th>
                            <td>{oversText(b.balls)}</td>
                            <td>{b.maidens}</td>
                            <td>{b.runs}</td>
                            <td className="big">{b.wkts}</td>
                            <td className="muted">{runRate(b.runs, b.balls)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                <div>
                  <h3 className="h-sec" style={{ fontSize: 20 }}>
                    Runs per over
                  </h3>
                  <Manhattan inn={inn} match={match} />
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

// ---------- teams ----------

export function Teams({ match }: { match: Match }) {
  const rules = [`${match.overs} overs per innings.`, ...(match.rules || [])];
  return (
    <div className="shell teams">
      {(["A", "B"] as const).map((t) => {
        const tm = match.teams[t];
        return (
          <section
            key={t}
            className={`team-card kit-${kitOf(match, t)}`}
            aria-labelledby={`team-${t}`}
          >
            <Chip match={match} t={t} />
            <h2 id={`team-${t}`}>{tm.name}</h2>
            <p className="eyebrow">
              {tm.dress} kit · {tm.players.length} players
            </p>
            <ul className="squad">
              {tm.players.map((p) => (
                <li key={p.id}>
                  <Avatar match={match} id={p.id} name={p.name} size={40} />
                  <span className="sq-name">
                    {p.name}
                    {p.role ? <small>{roleLabel(p.role)}</small> : null}
                  </span>
                  {p.tag ? (
                    <abbr className="cap" title={p.tag === "C" ? "Captain" : "Vice captain"}>
                      {p.tag}
                    </abbr>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <section className="info-wide card" aria-labelledby="rules-h">
        <h2 className="h-sec" id="rules-h">
          Match rules <small>Umpire: {match.umpire}</small>
        </h2>
        <p className="venue-line">
          <span>
            <b>{match.venue}</b> · {match.date.replace(/^\w+, /, "")}, first ball {START_TIME}
          </span>
          <MapButton href={match.map} />
        </p>
        <ol className="rules">
          {rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
      </section>
      <p className="credit info-wide">
        Player cartoons:{" "}
        <a
          href="https://www.dicebear.com/styles/croodles/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Croodles
        </a>{" "}
        by vijay verma, licensed{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noopener noreferrer"
        >
          CC BY 4.0
        </a>
      </p>
    </div>
  );
}

/** Opens the ground in Google Maps (new tab). */
function MapButton({ href }: { href: string }) {
  return (
    <a className="map-btn" href={href} target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21Z" />
        <circle cx="12" cy="9.5" r="2.5" />
      </svg>
      Open location
      <span className="sr-only"> in Google Maps (opens in a new tab)</span>
    </a>
  );
}
