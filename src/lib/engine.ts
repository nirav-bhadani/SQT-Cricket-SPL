// Scoring engine. Pure functions: no DOM, no database.
// A match keeps a list of events (toss, open, bowler, ball, newbat, retire, swap, end).
// compute() replays every event from the start, so "undo" is just removing the last event.

export type TeamKey = "A" | "B";
export type How = "bowled" | "caught" | "runout" | "stumped" | "hitwicket";
export type Extra = "wd" | "nb" | "b" | "lb";

export type Gender = "m" | "f";
export type Role = "" | "bat" | "bowl" | "ar" | "wk";
export type Player = {
  id: string;
  name: string;
  tag?: "" | "C" | "VC";
  /** Male or female: picks a boy or girl cartoon for players added in the app */
  g?: Gender;
  role?: Role;
  /** Cartoon from public/avatars (e.g. "m3"). Unset: squad players use their own, a1–b13 */
  ava?: string;
};
export type Team = { name: string; short: string; dress: string; players: Player[] };

export type Wicket = { how: How; out?: string; f?: string };
export type MatchEvent =
  | { t: "toss"; w: TeamKey; d: "bat" | "bowl" }
  /** overs: the length of this innings, fixed when it starts (the scorer can shorten it for rain). */
  | { t: "open"; s: string; ns: string; overs?: number }
  | { t: "bowler"; id: string }
  | { t: "ball"; runs: number; x?: Extra | null; w?: Wicket | null }
  | { t: "newbat"; id: string }
  | { t: "retire"; id: string }
  | { t: "swap" }
  | { t: "end" };

export type Match = {
  title: string;
  date: string;
  time: string;
  /** ISO start time, used by the countdown. */
  startsAt?: string;
  venue: string;
  map: string;
  umpire: string;
  overs: number;
  ppOvers: number;
  maxBowlerOvers: number;
  teams: Record<TeamKey, Team>;
  rules: string[];
  events: MatchEvent[];
  rev: number;
  updatedAt: number;
  /** Which default settings the match has been brought up to (see upgradeMatch in seed.ts). */
  settingsVersion?: number;
  /** The scorer page (phone + tab) that saved this copy, to spot two phones scoring at once. */
  by?: string;
};

export type BallKind = "dot" | "run" | "four" | "six" | "x" | "w";
export type BallMark = { t: string; k: BallKind };

export type Batter = {
  id: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  status: "batting" | "out" | "retired";
  how: How | null;
  bowler: string | null;
  fielder: string | null;
};
export type Bowler = {
  id: string;
  balls: number;
  runs: number;
  wkts: number;
  maidens: number;
  wd: number;
  nb: number;
};

/** One delivery, for the ball-by-ball feed. */
export type LogEntry = {
  n: string; // "14.3"
  over: number; // 0-based over index
  bowler: string | null;
  striker: string | null;
  mark: BallMark;
  total: number;
  runs: number;
  x: Extra | null;
  out: string | null;
  how: How | null;
  score: string; // team score after this ball, "142/3"
};

export type Innings = {
  no: number;
  bat: TeamKey;
  bowl: TeamKey;
  superOver: boolean;
  maxBalls: number;
  maxWkts: number;
  maxBowlerOvers: number;
  ppBalls: number;
  target: number | null;
  runs: number;
  wkts: number;
  balls: number;
  extras: Record<Extra, number>;
  batters: Record<string, Batter>;
  order: string[];
  bowlers: Record<string, Bowler>;
  bowlOrder: string[];
  striker: string | null;
  nonStriker: string | null;
  bowler: string | null;
  lastOverBowler: string | null;
  /** Everyone who bowled in the last complete over (more than one after a mid-over change). */
  lastOverBowlers: string[];
  /** Everyone who has bowled in the over being bowled now. */
  overBowlers: string[];
  overs: BallMark[][];
  overRuns: number[];
  overWkts: number[];
  overConceded: number;
  overSplit: boolean;
  fow: { n: number; runs: number; id: string; balls: number }[];
  partnership: { runs: number; balls: number };
  lastWkt: string | null;
  freeHit: boolean;
  done: boolean;
  endReason: string | null;
  log: LogEntry[];
};

export type Result = { winner?: TeamKey; tie?: boolean; text: string };
export type Needs = "toss" | "open" | "batter" | "bowler" | "ball" | "finished";
export type State = {
  toss: { w: TeamKey; d: "bat" | "bowl" } | null;
  innings: Innings[];
  cur: Innings | null;
  result: Result | null;
  needs: Needs;
  nextBat?: TeamKey;
};

export const HOW_LABEL: Record<How, string> = {
  bowled: "Bowled",
  caught: "Caught",
  runout: "Run out",
  stumped: "Stumped",
  hitwicket: "Hit wicket",
};
const BOWLER_CREDIT = new Set<How>(["bowled", "caught", "stumped", "hitwicket"]);

export const other = (t: TeamKey): TeamKey => (t === "A" ? "B" : "A");

export function oversText(balls: number) {
  const o = Math.floor(balls / 6);
  const b = balls % 6;
  return b ? `${o}.${b}` : `${o}`;
}

export function findPlayer(match: Match, id: string | null | undefined) {
  if (!id) return null;
  for (const k of ["A", "B"] as const) {
    const p = (match.teams[k].players || []).find((pl) => pl.id === id);
    if (p) return p;
  }
  return null;
}
export const nameOf = (match: Match, id: string | null | undefined) =>
  id ? (findPlayer(match, id)?.name ?? "Unknown") : "";

/** Every player id an event mentions. A player in this set can't be removed from a squad. */
export function usedIds(match: Match) {
  const used = new Set<string>();
  for (const e of match.events || []) {
    if (e.t === "open") {
      used.add(e.s);
      used.add(e.ns);
    } else if (e.t === "bowler" || e.t === "newbat" || e.t === "retire") {
      used.add(e.id);
    } else if (e.t === "ball" && e.w) {
      if (e.w.out) used.add(e.w.out);
      if (e.w.f) used.add(e.w.f);
    }
  }
  return used;
}

function makeInnings(
  no: number,
  bat: TeamKey,
  match: Match,
  prev: Innings | undefined,
  overs: number,
): Innings {
  const so = no > 2;
  return {
    no,
    bat,
    bowl: other(bat),
    superOver: so,
    maxBalls: (so ? 1 : overs) * 6,
    // All out when only one batter is left. Super over: 2 wickets.
    maxWkts: so ? 2 : Math.max(1, (match.teams[bat].players || []).length - 1),
    maxBowlerOvers: so ? 1 : Number(match.maxBowlerOvers) || 4,
    ppBalls: so ? 0 : (match.ppOvers ?? 4) * 6,
    target: no % 2 === 0 && prev ? prev.runs + 1 : null,
    runs: 0,
    wkts: 0,
    balls: 0,
    extras: { wd: 0, nb: 0, b: 0, lb: 0 },
    batters: {},
    order: [],
    bowlers: {},
    bowlOrder: [],
    striker: null,
    nonStriker: null,
    bowler: null,
    lastOverBowler: null,
    lastOverBowlers: [],
    overBowlers: [],
    overs: [[]],
    overRuns: [0],
    overWkts: [0],
    overConceded: 0,
    overSplit: false,
    fow: [],
    partnership: { runs: 0, balls: 0 },
    lastWkt: null,
    freeHit: false,
    done: false,
    endReason: null,
    log: [],
  };
}

function addBatter(inn: Innings, id: string | null) {
  if (!id) return;
  if (!inn.batters[id]) {
    inn.batters[id] = {
      id,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      status: "batting",
      how: null,
      bowler: null,
      fielder: null,
    };
    inn.order.push(id);
  } else {
    inn.batters[id].status = "batting"; // retired hurt batter coming back
  }
}

function addBowler(inn: Innings, id: string | null) {
  if (id && !inn.bowlers[id]) {
    inn.bowlers[id] = { id, balls: 0, runs: 0, wkts: 0, maidens: 0, wd: 0, nb: 0 };
    inn.bowlOrder.push(id);
  }
}

function swap(inn: Innings) {
  [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
}

function vacate(inn: Innings, id: string) {
  if (inn.striker === id) inn.striker = null;
  else if (inn.nonStriker === id) inn.nonStriker = null;
}

function checkDone(inn: Innings) {
  if (inn.done) return;
  if (inn.target != null && inn.runs >= inn.target) {
    inn.done = true;
    inn.endReason = "Target reached";
  } else if (inn.wkts >= inn.maxWkts) {
    inn.done = true;
    inn.endReason = "All out";
  } else if (inn.balls >= inn.maxBalls) {
    inn.done = true;
    inn.endReason = "Overs complete";
  }
}

function boundary(b: Batter, runs: number) {
  if (runs === 4) b.fours++;
  if (runs === 6) b.sixes++;
}

export function ballMark(runs: number, x: Extra | null, w: Wicket | null): BallMark {
  let t: string;
  let k: BallKind;
  if (x === "wd") {
    t = runs ? `Wd+${runs}` : "Wd";
    k = "x";
  } else if (x === "nb") {
    t = runs ? `Nb+${runs}` : "Nb";
    k = "x";
  } else if (x === "b") {
    t = `${runs}B`;
    k = "x";
  } else if (x === "lb") {
    t = `${runs}Lb`;
    k = "x";
  } else {
    t = String(runs);
    k = runs === 4 ? "four" : runs === 6 ? "six" : runs === 0 ? "dot" : "run";
  }
  if (w) {
    t = t === "0" ? "W" : `${t}+W`;
    k = "w";
  }
  return { t, k };
}

function applyBall(inn: Innings, e: Extract<MatchEvent, { t: "ball" }>) {
  const runs = Number(e.runs) || 0;
  const x = e.x || null;
  const w = e.w || null;
  const strikerId = inn.striker;
  addBatter(inn, strikerId);
  addBowler(inn, inn.bowler);
  const bat = strikerId ? inn.batters[strikerId] : null;
  const bw = inn.bowler ? inn.bowlers[inn.bowler] : null;
  if (!bat || !bw) return;
  const legal = x !== "wd" && x !== "nb";
  const overIdx = Math.floor(inn.balls / 6);
  const n = `${overIdx}.${(inn.balls % 6) + 1}`;

  let total = runs;
  if (x === "wd") {
    // 1 wide + any runs the batters ran: all extras, all against the bowler
    total = runs + 1;
    inn.extras.wd += total;
    bw.runs += total;
    bw.wd++;
    inn.overConceded += total;
  } else if (x === "nb") {
    // 1 no-ball extra; runs off the bat go to the batter
    total = runs + 1;
    inn.extras.nb += 1;
    bat.runs += runs;
    bat.balls++;
    boundary(bat, runs);
    bw.runs += total;
    bw.nb++;
    inn.overConceded += total;
  } else if (x === "b" || x === "lb") {
    inn.extras[x] += runs;
    bat.balls++;
  } else {
    bat.runs += runs;
    bat.balls++;
    boundary(bat, runs);
    bw.runs += runs;
    inn.overConceded += runs;
  }

  inn.runs += total;
  inn.partnership.runs += total;
  inn.overRuns[inn.overRuns.length - 1] += total;
  if (legal) {
    inn.balls++;
    bw.balls++;
    inn.partnership.balls++;
  }
  const mark = ballMark(runs, x, w);
  inn.overs[inn.overs.length - 1].push(mark);

  // Odd runs run = batters changed ends
  if (runs % 2 === 1) swap(inn);

  let outId: string | null = null;
  if (w) {
    outId = w.how === "runout" ? w.out || strikerId : strikerId;
    const b = outId ? inn.batters[outId] : null;
    if (b) {
      b.status = "out";
      b.how = w.how;
      b.fielder = w.f || null;
      b.bowler = BOWLER_CREDIT.has(w.how) ? inn.bowler : null;
    }
    if (BOWLER_CREDIT.has(w.how)) bw.wkts++;
    inn.wkts++;
    inn.overWkts[inn.overWkts.length - 1]++;
    if (outId) {
      inn.fow.push({ n: inn.wkts, runs: inn.runs, id: outId, balls: inn.balls });
      vacate(inn, outId);
    }
    inn.partnership = { runs: 0, balls: 0 };
    inn.lastWkt = outId;
  }

  inn.log.push({
    n,
    over: overIdx,
    bowler: inn.bowler,
    striker: strikerId,
    mark,
    total,
    runs,
    x,
    out: outId,
    how: w?.how ?? null,
    score: `${inn.runs}/${inn.wkts}`,
  });

  // Free hit after a no-ball. It carries over a wide or another no-ball, ends after a legal ball.
  if (x === "nb") inn.freeHit = true;
  else if (legal) inn.freeHit = false;

  if (legal && inn.balls % 6 === 0) {
    // A maiden only counts when one bowler bowled the whole over and gave nothing away
    if (inn.overConceded === 0 && !inn.overSplit) bw.maidens++;
    inn.overConceded = 0;
    inn.overSplit = false;
    swap(inn);
    inn.lastOverBowler = inn.bowler;
    inn.lastOverBowlers = inn.overBowlers.length ? inn.overBowlers : inn.bowler ? [inn.bowler] : [];
    inn.overBowlers = [];
    inn.bowler = null;
    inn.overs.push([]);
    inn.overRuns.push(0);
    inn.overWkts.push(0);
  }
  checkDone(inn);
}

function battingFirst(toss: NonNullable<State["toss"]>): TeamKey {
  return toss.d === "bat" ? toss.w : other(toss.w);
}

function nextBatting(st: State, no: number): TeamKey {
  const prev = st.innings[no - 2];
  if (no === 1) return battingFirst(st.toss!);
  if (no === 2) return other(prev.bat);
  if (no % 2 === 1) return prev.bat; // super over: the team that batted second bats first
  return other(prev.bat);
}

/**
 * Overs for the innings that an 'open' event starts. New events carry their own overs. For older
 * events without it, a finished innings keeps every ball it had even if the overs setting was
 * lowered later; only the innings being played follows the current setting.
 */
function inningsOvers(match: Match, events: MatchEvent[], i: number): number {
  const e = events[i];
  const setting = Number(match.overs) || 16;
  if (e.t === "open" && e.overs) return e.overs;
  let legal = 0;
  for (let j = i + 1; j < events.length; j++) {
    const n = events[j];
    if (n.t === "open") return Math.max(setting, Math.ceil(legal / 6));
    if (n.t === "ball" && n.x !== "wd" && n.x !== "nb") legal++;
  }
  return setting;
}

export function compute(match: Match): State {
  const st: State = { toss: null, innings: [], cur: null, result: null, needs: "toss" };
  const events = match.events || [];
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    const inn = st.innings[st.innings.length - 1];
    switch (e.t) {
      case "toss":
        st.toss = { w: e.w, d: e.d };
        break;
      case "open": {
        if (!st.toss) break;
        const no = st.innings.length + 1;
        const prev = st.innings[no - 2];
        // The previous innings was finished when this one started. Keep it finished even if a
        // squad edit later changes its wicket limit (e.g. a late player added to that team).
        if (prev && !prev.done) {
          prev.done = true;
          prev.endReason = prev.endReason || "Innings closed";
        }
        const n = makeInnings(no, nextBatting(st, no), match, prev, inningsOvers(match, events, i));
        addBatter(n, e.s);
        addBatter(n, e.ns);
        n.striker = e.s;
        n.nonStriker = e.ns;
        st.innings.push(n);
        break;
      }
      case "bowler":
        if (!inn) break;
        addBowler(inn, e.id);
        // A new bowler before the over is complete = a mid-over change (e.g. injury)
        if (inn.balls % 6 !== 0) inn.overSplit = true;
        inn.bowler = e.id;
        if (!inn.overBowlers.includes(e.id)) inn.overBowlers.push(e.id);
        break;
      case "ball":
        if (inn && !inn.done) applyBall(inn, e);
        break;
      case "newbat":
        if (!inn) break;
        addBatter(inn, e.id);
        if (!inn.striker) inn.striker = e.id;
        else if (!inn.nonStriker) inn.nonStriker = e.id;
        break;
      case "retire":
        if (!inn || !inn.batters[e.id]) break;
        inn.batters[e.id].status = "retired";
        vacate(inn, e.id);
        inn.partnership = { runs: 0, balls: 0 };
        break;
      case "swap":
        if (inn) swap(inn);
        break;
      case "end":
        if (inn && !inn.done) {
          inn.done = true;
          inn.endReason = "Innings closed";
        }
        break;
      default:
        break;
    }
  }
  finalize(st, match);
  return st;
}

function finalize(st: State, match: Match) {
  const inns = st.innings;
  st.cur = inns[inns.length - 1] || null;
  const team = (t: TeamKey) => match.teams[t].name;

  for (let k = 2; k <= inns.length; k += 2) {
    const a = inns[k - 2];
    const b = inns[k - 1];
    if (!b.done || b.target == null) break;
    const so = k > 2;
    if (b.runs >= b.target) {
      const left = b.maxWkts - b.wkts;
      st.result = {
        winner: b.bat,
        text: so
          ? `${team(b.bat)} won the Super Over`
          : `${team(b.bat)} won by ${left} wicket${left === 1 ? "" : "s"}`,
      };
    } else if (b.runs === b.target - 1) {
      st.result = { tie: true, text: so ? "Super Over tied" : "Match tied" };
    } else {
      const by = b.target - 1 - b.runs;
      st.result = {
        winner: a.bat,
        text: so
          ? `${team(a.bat)} won the Super Over`
          : `${team(a.bat)} won by ${by} run${by === 1 ? "" : "s"}`,
      };
    }
  }

  const cur = st.cur;
  if (!st.toss) st.needs = "toss";
  else if (!cur) st.needs = "open";
  else if (cur.done) st.needs = st.result && !st.result.tie ? "finished" : "open";
  else if (!cur.striker || !cur.nonStriker) st.needs = "batter";
  else if (!cur.bowler) st.needs = "bowler";
  else st.needs = "ball";

  if (st.needs === "open") st.nextBat = nextBatting(st, inns.length + 1);
}

/** Players who can walk in next: not batting now, not out. Retired hurt players can come back. */
export function availableBatters(match: Match, inn: Innings) {
  return (match.teams[inn.bat].players || []).filter((p) => {
    const b = inn.batters[p.id];
    return !b || b.status === "retired";
  });
}

/** Bowling team, with the reason a player can't bowl now (or null if they can). */
export function bowlerOptions(match: Match, inn: Innings) {
  return (match.teams[inn.bowl].players || []).map((p) => {
    const b = inn.bowlers[p.id];
    const balls = b ? b.balls : 0;
    const limit = inn.maxBowlerOvers * 6;
    let block: string | null = null;
    if (balls >= limit) block = `${inn.maxBowlerOvers} overs done`;
    // Part of an over left (after a mid-over change): a new over would go past the limit
    else if (balls > limit - 6) block = `${inn.maxBowlerOvers}-over limit`;
    else if (p.id === inn.lastOverBowler || inn.lastOverBowlers.includes(p.id))
      block = "Bowled last over";
    else if (p.id === inn.bowler) block = "Bowling now";
    return {
      ...p,
      overs: b ? oversText(b.balls) : "0",
      figures: b ? `${b.wkts}/${b.runs}` : "",
      block,
    };
  });
}

export function runRate(runs: number, balls: number) {
  return balls ? ((runs * 6) / balls).toFixed(2) : "0.00";
}

export function strikeRate(runs: number, balls: number) {
  return balls ? ((runs * 100) / balls).toFixed(1) : "–";
}

export function dismissal(match: Match, b: Batter | undefined | null) {
  if (!b) return "";
  if (b.status === "batting") return "not out";
  if (b.status === "retired") return "retired hurt";
  const bw = nameOf(match, b.bowler);
  const f = nameOf(match, b.fielder);
  switch (b.how) {
    case "bowled":
      return `b ${bw}`;
    case "caught":
      if (b.fielder && b.fielder === b.bowler) return `c & b ${bw}`;
      return f ? `c ${f} b ${bw}` : `caught b ${bw}`;
    case "runout":
      return f ? `run out (${f})` : "run out";
    case "stumped":
      return f ? `st ${f} b ${bw}` : `stumped b ${bw}`;
    case "hitwicket":
      return `hit wicket b ${bw}`;
    default:
      return "out";
  }
}

/** Short line describing an event, for the scorer's undo toast. */
export function describe(match: Match, e: MatchEvent) {
  switch (e.t) {
    case "toss":
      return "toss";
    case "open":
      return "innings start";
    case "bowler":
      return `bowler ${nameOf(match, e.id)}`;
    case "newbat":
      return `new batter ${nameOf(match, e.id)}`;
    case "retire":
      return `retired hurt ${nameOf(match, e.id)}`;
    case "swap":
      return "strike swap";
    case "end":
      return "end of innings";
    case "ball":
      return `ball “${ballMark(Number(e.runs) || 0, e.x || null, e.w || null).t}”`;
    default:
      return "last action";
  }
}

export function inningsTitle(inn: Innings) {
  if (!inn.superOver) return inn.no === 1 ? "1st innings" : "2nd innings";
  const n = Math.floor((inn.no - 1) / 2);
  return n > 1 ? `Super over ${n}` : "Super over";
}

/** Plain-words line for a delivery in the feed, e.g. "FOUR", "1 run", "OUT, caught". */
export function feedWords(e: LogEntry) {
  if (e.out)
    return `OUT · ${e.how ? HOW_LABEL[e.how] : "Wicket"}${e.total ? ` · ${e.total} run${e.total === 1 ? "" : "s"}` : ""}`;
  if (e.x === "wd") return e.total > 1 ? `Wide + ${e.total - 1}` : "Wide";
  if (e.x === "nb") return e.runs ? `No ball + ${e.runs}` : "No ball · free hit next";
  if (e.x === "b") return `${e.runs} bye${e.runs === 1 ? "" : "s"}`;
  if (e.x === "lb") return `${e.runs} leg bye${e.runs === 1 ? "" : "s"}`;
  if (e.runs === 6) return "SIX";
  if (e.runs === 4) return "FOUR";
  if (e.runs === 0) return "No run";
  return `${e.runs} run${e.runs === 1 ? "" : "s"}`;
}
