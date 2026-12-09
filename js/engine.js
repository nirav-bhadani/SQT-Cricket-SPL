// Scoring engine. Pure functions, no DOM, no database.
// The match keeps a list of events (toss, open, bowler, ball, newbat, retire, swap, end).
// compute() replays every event from the start, so "undo" is just removing the last event.

export const HOW_LABEL = {
  bowled: 'Bowled',
  caught: 'Caught',
  runout: 'Run out',
  stumped: 'Stumped',
  hitwicket: 'Hit wicket',
};
const BOWLER_CREDIT = new Set(['bowled', 'caught', 'stumped', 'hitwicket']);

export const other = (t) => (t === 'A' ? 'B' : 'A');

export function oversText(balls) {
  const o = Math.floor(balls / 6);
  const b = balls % 6;
  return b ? `${o}.${b}` : `${o}`;
}

export function findPlayer(match, id) {
  for (const k of ['A', 'B']) {
    const p = (match.teams[k].players || []).find((pl) => pl.id === id);
    if (p) return p;
  }
  return null;
}
export const nameOf = (match, id) => (id ? findPlayer(match, id)?.name ?? 'Unknown' : '');

// Every player id an event mentions. A player in this set can't be removed from a squad.
export function usedIds(match) {
  const used = new Set();
  for (const e of match.events || []) {
    for (const k of ['s', 'ns', 'id']) if (e[k]) used.add(e[k]);
    if (e.w) {
      if (e.w.out) used.add(e.w.out);
      if (e.w.f) used.add(e.w.f);
    }
  }
  return used;
}

function makeInnings(no, bat, match, prev) {
  const so = no > 2;
  return {
    no,
    bat,
    bowl: other(bat),
    superOver: so,
    maxBalls: (so ? 1 : Number(match.overs) || 16) * 6,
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
    overs: [[]],
    overConceded: 0,
    fow: [],
    partnership: { runs: 0, balls: 0 },
    lastWkt: null,
    freeHit: false,
    done: false,
    endReason: null,
  };
}

function addBatter(inn, id) {
  if (!id) return;
  if (!inn.batters[id]) {
    inn.batters[id] = { id, runs: 0, balls: 0, fours: 0, sixes: 0, status: 'batting', how: null, bowler: null, fielder: null };
    inn.order.push(id);
  } else {
    inn.batters[id].status = 'batting'; // retired hurt batter coming back
  }
}

function addBowler(inn, id) {
  if (id && !inn.bowlers[id]) {
    inn.bowlers[id] = { id, balls: 0, runs: 0, wkts: 0, maidens: 0, wd: 0, nb: 0 };
    inn.bowlOrder.push(id);
  }
}

function swap(inn) {
  [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
}

function vacate(inn, id) {
  if (inn.striker === id) inn.striker = null;
  else if (inn.nonStriker === id) inn.nonStriker = null;
}

function checkDone(inn) {
  if (inn.done) return;
  if (inn.target != null && inn.runs >= inn.target) {
    inn.done = true;
    inn.endReason = 'Target reached';
  } else if (inn.wkts >= inn.maxWkts) {
    inn.done = true;
    inn.endReason = 'All out';
  } else if (inn.balls >= inn.maxBalls) {
    inn.done = true;
    inn.endReason = 'Overs complete';
  }
}

function boundary(b, runs) {
  if (runs === 4) b.fours++;
  if (runs === 6) b.sixes++;
}

function ballLabel(runs, x, w) {
  let t;
  let k;
  if (x === 'wd') { t = runs ? `Wd+${runs}` : 'Wd'; k = 'x'; }
  else if (x === 'nb') { t = runs ? `Nb+${runs}` : 'Nb'; k = 'x'; }
  else if (x === 'b') { t = `${runs}B`; k = 'x'; }
  else if (x === 'lb') { t = `${runs}Lb`; k = 'x'; }
  else {
    t = String(runs);
    k = runs === 4 ? 'four' : runs === 6 ? 'six' : runs === 0 ? 'dot' : 'run';
  }
  if (w) {
    t = t === '0' ? 'W' : `${t}+W`;
    k = 'w';
  }
  return { t, k };
}

function applyBall(inn, e) {
  const runs = Number(e.runs) || 0;
  const x = e.x || null; // 'wd' | 'nb' | 'b' | 'lb' | null
  const w = e.w || null; // { how, out, f }
  const strikerId = inn.striker;
  addBatter(inn, strikerId);
  addBowler(inn, inn.bowler);
  const bat = inn.batters[strikerId];
  const bw = inn.bowlers[inn.bowler];
  const legal = x !== 'wd' && x !== 'nb';

  let total = runs;
  if (x === 'wd') {
    // 1 wide + any runs the batters ran, all extras, all against the bowler
    total = runs + 1;
    inn.extras.wd += total;
    bw.runs += total;
    bw.wd++;
    inn.overConceded += total;
  } else if (x === 'nb') {
    // 1 no-ball extra; runs off the bat go to the batter
    total = runs + 1;
    inn.extras.nb += 1;
    bat.runs += runs;
    bat.balls++;
    boundary(bat, runs);
    bw.runs += total;
    bw.nb++;
    inn.overConceded += total;
  } else if (x === 'b' || x === 'lb') {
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
  if (legal) {
    inn.balls++;
    bw.balls++;
    inn.partnership.balls++;
  }
  inn.overs[inn.overs.length - 1].push(ballLabel(runs, x, w));

  // Odd runs run = batters changed ends
  if (runs % 2 === 1) swap(inn);

  if (w) {
    const outId = w.how === 'runout' ? w.out || strikerId : strikerId;
    const b = inn.batters[outId];
    if (b) {
      b.status = 'out';
      b.how = w.how;
      b.fielder = w.f || null;
      b.bowler = BOWLER_CREDIT.has(w.how) ? inn.bowler : null;
    }
    if (BOWLER_CREDIT.has(w.how)) bw.wkts++;
    inn.wkts++;
    inn.fow.push({ n: inn.wkts, runs: inn.runs, id: outId, balls: inn.balls });
    vacate(inn, outId);
    inn.partnership = { runs: 0, balls: 0 };
    inn.lastWkt = outId;
  }

  // Free hit after a no-ball. It carries over a wide or another no-ball, ends after a legal ball.
  if (x === 'nb') inn.freeHit = true;
  else if (legal) inn.freeHit = false;

  if (legal && inn.balls % 6 === 0) {
    if (inn.overConceded === 0) bw.maidens++;
    inn.overConceded = 0;
    swap(inn);
    inn.lastOverBowler = inn.bowler;
    inn.bowler = null;
    inn.overs.push([]);
  }
  checkDone(inn);
}

function battingFirst(toss) {
  return toss.d === 'bat' ? toss.w : other(toss.w);
}

export function compute(match) {
  const st = { toss: null, innings: [], cur: null, result: null, needs: null };
  for (const e of match.events || []) {
    const inn = st.innings[st.innings.length - 1];
    switch (e.t) {
      case 'toss':
        st.toss = { w: e.w, d: e.d };
        break;
      case 'open': {
        const no = st.innings.length + 1;
        const prev = st.innings[no - 2];
        let bat;
        if (no === 1) bat = battingFirst(st.toss);
        else if (no === 2) bat = other(prev.bat);
        else if (no % 2 === 1) bat = prev.bat; // super over: team that batted second bats first
        else bat = other(prev.bat);
        const n = makeInnings(no, bat, match, prev);
        addBatter(n, e.s);
        addBatter(n, e.ns);
        n.striker = e.s;
        n.nonStriker = e.ns;
        st.innings.push(n);
        break;
      }
      case 'bowler':
        if (!inn) break;
        addBowler(inn, e.id);
        inn.bowler = e.id;
        break;
      case 'ball':
        if (inn && !inn.done) applyBall(inn, e);
        break;
      case 'newbat':
        if (!inn) break;
        addBatter(inn, e.id);
        if (!inn.striker) inn.striker = e.id;
        else if (!inn.nonStriker) inn.nonStriker = e.id;
        break;
      case 'retire':
        if (!inn || !inn.batters[e.id]) break;
        inn.batters[e.id].status = 'retired';
        vacate(inn, e.id);
        inn.partnership = { runs: 0, balls: 0 };
        break;
      case 'swap':
        if (inn) swap(inn);
        break;
      case 'end':
        if (inn && !inn.done) {
          inn.done = true;
          inn.endReason = 'Innings closed';
        }
        break;
      default:
        break;
    }
  }
  finalize(st, match);
  return st;
}

function finalize(st, match) {
  const inns = st.innings;
  st.cur = inns[inns.length - 1] || null;
  const team = (t) => match.teams[t].name;

  for (let k = 2; k <= inns.length; k += 2) {
    const a = inns[k - 2];
    const b = inns[k - 1];
    if (!b.done) break;
    const so = k > 2;
    if (b.runs >= b.target) {
      const left = b.maxWkts - b.wkts;
      st.result = {
        winner: b.bat,
        text: so ? `${team(b.bat)} won the Super Over` : `${team(b.bat)} won by ${left} wicket${left === 1 ? '' : 's'}`,
      };
    } else if (b.runs === b.target - 1) {
      st.result = { tie: true, text: so ? 'Super Over tied' : 'Match tied' };
    } else {
      const by = b.target - 1 - b.runs;
      st.result = {
        winner: a.bat,
        text: so ? `${team(a.bat)} won the Super Over` : `${team(a.bat)} won by ${by} run${by === 1 ? '' : 's'}`,
      };
    }
  }

  const cur = st.cur;
  if (!st.toss) st.needs = 'toss';
  else if (!cur) st.needs = 'open';
  else if (cur.done) st.needs = st.result && !st.result.tie ? 'finished' : 'open';
  else if (!cur.striker || !cur.nonStriker) st.needs = 'batter';
  else if (!cur.bowler) st.needs = 'bowler';
  else st.needs = 'ball';

  // The team batting in the next innings, for the "open" screen
  if (st.needs === 'open') {
    const no = inns.length + 1;
    const prev = inns[no - 2];
    if (no === 1) st.nextBat = battingFirst(st.toss);
    else if (no === 2) st.nextBat = other(prev.bat);
    else if (no % 2 === 1) st.nextBat = prev.bat;
    else st.nextBat = other(prev.bat);
  }
}

// Players who can walk in next: not batting now, not out. Retired hurt players can come back.
export function availableBatters(match, inn) {
  return (match.teams[inn.bat].players || []).filter((p) => {
    const b = inn.batters[p.id];
    return !b || b.status === 'retired';
  });
}

// Bowling team with the reason a player can't bowl now (or null if they can).
export function bowlerOptions(match, inn) {
  return (match.teams[inn.bowl].players || []).map((p) => {
    const b = inn.bowlers[p.id];
    const done = b ? Math.floor(b.balls / 6) : 0;
    let block = null;
    if (done >= inn.maxBowlerOvers) block = `${inn.maxBowlerOvers} overs done`;
    else if (p.id === inn.lastOverBowler) block = 'Bowled last over';
    else if (p.id === inn.bowler) block = 'Bowling now';
    return { ...p, overs: b ? oversText(b.balls) : '0', figures: b ? `${b.wkts}/${b.runs}` : '', block };
  });
}

export function runRate(runs, balls) {
  return balls ? ((runs * 6) / balls).toFixed(2) : '0.00';
}

export function dismissal(match, b) {
  if (!b) return '';
  if (b.status === 'batting') return 'not out';
  if (b.status === 'retired') return 'retired hurt';
  const bw = nameOf(match, b.bowler);
  const f = nameOf(match, b.fielder);
  switch (b.how) {
    case 'bowled':
      return `b ${bw}`;
    case 'caught':
      if (b.fielder && b.fielder === b.bowler) return `c & b ${bw}`;
      return f ? `c ${f} b ${bw}` : `caught b ${bw}`;
    case 'runout':
      return f ? `run out (${f})` : 'run out';
    case 'stumped':
      return f ? `st ${f} b ${bw}` : `stumped b ${bw}`;
    case 'hitwicket':
      return `hit wicket b ${bw}`;
    default:
      return 'out';
  }
}

// Short line describing an event, used by the scorer's undo toast.
export function describe(match, e) {
  switch (e.t) {
    case 'toss': return 'toss';
    case 'open': return 'innings start';
    case 'bowler': return `bowler ${nameOf(match, e.id)}`;
    case 'newbat': return `new batter ${nameOf(match, e.id)}`;
    case 'retire': return `retired hurt ${nameOf(match, e.id)}`;
    case 'swap': return 'strike swap';
    case 'end': return 'end of innings';
    case 'ball': {
      const l = ballLabel(Number(e.runs) || 0, e.x || null, e.w || null);
      return `ball “${l.t}”`;
    }
    default: return 'last action';
  }
}
