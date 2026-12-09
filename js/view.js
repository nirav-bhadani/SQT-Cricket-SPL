// HTML builders shared by the live page and the scorer page.
import { oversText, runRate, nameOf, findPlayer, dismissal, availableBatters } from './engine.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Team badge in the team's kit colour (Daxers black, Rajus white)
export const chip = (match, t) => `<span class="kit kit-${t}" translate="no">${esc(match.teams[t].short)}</span>`;

const tagOf = (p) => (p?.tag ? ` <abbr class="tag" title="${p.tag === 'C' ? 'Captain' : 'Vice captain'}">${esc(p.tag)}</abbr>` : '');

// Small inline SVG icons (Lucide shapes), decorative
export const icon = {
  ball: '<svg class="i i-ball" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M4 3.6c2.6 2 2.6 6.8 0 8.8M12 3.6c-2.6 2-2.6 6.8 0 8.8"/></svg>',
  pin: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>',
  undo: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  swap: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/></svg>',
  x: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
  more: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>',
};

export function inningsTitle(inn) {
  if (!inn.superOver) return inn.no === 1 ? '1st innings' : '2nd innings';
  const n = Math.floor((inn.no - 1) / 2);
  return n > 1 ? `Super over ${n}` : 'Super over';
}

export const scoreLine = (inn) => `${inn.runs}/${inn.wkts}`;
const maxOv = (inn) => inn.maxBalls / 6;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function tossLine(match, st) {
  if (!st.toss) return '';
  return `${esc(match.teams[st.toss.w].name)} won the toss and chose to ${st.toss.d === 'bat' ? 'bat' : 'bowl'}.`;
}

// One sentence a screen reader can announce when the score changes
export function summaryText(match, st) {
  const inn = st.cur;
  if (!inn) return '';
  let s = `${match.teams[inn.bat].name} ${inn.runs} for ${inn.wkts} after ${oversText(inn.balls)} of ${maxOv(inn)} overs.`;
  if (inn.freeHit && !inn.done) s += ' Free hit.';
  if (inn.target != null && !inn.done) s += ` Need ${inn.target - inn.runs} from ${inn.maxBalls - inn.balls} balls.`;
  if (st.needs === 'finished') s = `${st.result.text}.`;
  return s;
}

// ---------- the scoreboard ----------

// Number plates. Leading blank plates keep the board the same width as the score grows.
function plates(value, min, key) {
  const s = String(value);
  const pad = Math.max(0, min - s.length);
  let out = '';
  for (let i = 0; i < pad; i++) out += `<span class="plate plate-blank" data-k="${key}${i}"></span>`;
  [...s].forEach((c, i) => {
    out += `<span class="plate" data-k="${key}${pad + i}">${c}</span>`;
  });
  return out;
}

function badges(inn) {
  const out = [];
  if (inn.superOver) out.push('<span class="badge badge-so">Super over</span>');
  if (!inn.done && inn.balls < inn.ppBalls) out.push('<span class="badge badge-pp">Powerplay</span>');
  if (!inn.done && inn.freeHit) out.push('<span class="badge badge-fh">Free hit</span>');
  return out.length ? `<div class="badges">${out.join('')}</div>` : '';
}

function boardHTML(match, st, compact) {
  const inn = st.cur;
  const ov = Math.floor(inn.balls / 6);
  return `
  <section class="board${compact ? ' board-sm' : ''}" aria-labelledby="board-team">
    <header class="board-head">
      ${chip(match, inn.bat)}
      <h2 class="board-team" id="board-team">${esc(match.teams[inn.bat].name)}</h2>
      <span class="board-inns">${inningsTitle(inn)}</span>
    </header>
    <div class="plates" data-score="${scoreLine(inn)}" aria-hidden="true">
      <div class="pg pg-total"><div class="row">${plates(inn.runs, 3, 'r')}</div><span class="cap">Total</span></div>
      <div class="pg"><div class="row">${plates(inn.wkts, 1, 'w')}</div><span class="cap">Wkts</span></div>
      <div class="pg"><div class="row">${plates(ov, 2, 'o')}<span class="plate-dot"></span>${plates(inn.balls % 6, 1, 'b')}</div><span class="cap">Overs <span class="cap-of">of ${maxOv(inn)}</span></span></div>
    </div>
    <p class="sr-only">${inn.runs} for ${inn.wkts} after ${oversText(inn.balls)} of ${maxOv(inn)} overs</p>
    ${badges(inn)}
  </section>`;
}

function preMatch(match, st) {
  return `
  <section class="board board-pre" aria-labelledby="pre-title">
    <h2 class="sr-only" id="pre-title">Match details</h2>
    <p class="pre-when">${esc(match.date)} at ${esc(match.time)}</p>
    <div class="pre-teams">
      <div class="pre-team">${chip(match, 'A')}<strong>${esc(match.teams.A.name)}</strong><span>${esc(match.teams.A.dress)} kit</span></div>
      <span class="pre-v" aria-label="versus">v</span>
      <div class="pre-team">${chip(match, 'B')}<strong>${esc(match.teams.B.name)}</strong><span>${esc(match.teams.B.dress)} kit</span></div>
    </div>
    <p class="pre-where"><a href="${esc(match.map)}" target="_blank" rel="noopener">${icon.pin}${esc(match.venue)}</a></p>
  </section>
  <p class="note">${st.toss ? tossLine(match, st) : 'The live score starts with the first ball.'} Umpire: ${esc(match.umpire)}.</p>`;
}

function statusRibbon(match, st) {
  const inn = st.cur;
  if (st.needs === 'finished') return `<p class="ribbon ribbon-win">${esc(st.result.text)}</p>`;
  if (inn.done && st.result?.tie) return `<p class="ribbon ribbon-tie">${esc(st.result.text)}. Super over next.</p>`;
  if (inn.done && inn.no === 1) return `<p class="ribbon ribbon-break">Innings break. ${esc(match.teams[inn.bowl].name)} need ${inn.runs + 1} to win.</p>`;
  if (inn.done) return `<p class="ribbon ribbon-break">${esc(inn.endReason)}</p>`;
  return '';
}

function chaseHTML(inn) {
  if (inn.target == null) return '';
  const need = inn.target - inn.runs;
  const left = inn.maxBalls - inn.balls;
  if (inn.done || need <= 0) return '';
  const rrr = left ? ((need * 6) / left).toFixed(2) : '–';
  return `<p class="chase"><span class="chase-need">Need ${need}</span> from ${plural(left, 'ball')}<span class="chase-rrr">Required rate ${rrr}</span></p>`;
}

function statsHTML(inn) {
  const items = [`<div><dt>Run rate</dt><dd>${runRate(inn.runs, inn.balls)}</dd></div>`];
  if (inn.target != null) items.push(`<div><dt>Target</dt><dd>${inn.target}</dd></div>`);
  if (!inn.done && (inn.partnership.balls || inn.partnership.runs)) {
    items.push(`<div><dt>Partnership</dt><dd>${inn.partnership.runs} <small>(${inn.partnership.balls})</small></dd></div>`);
  }
  const ex = inn.extras.wd + inn.extras.nb + inn.extras.b + inn.extras.lb;
  items.push(`<div><dt>Extras</dt><dd>${ex}</dd></div>`);
  return `<dl class="stats">${items.join('')}</dl>`;
}

function battersHTML(match, inn) {
  const ids = [inn.striker, inn.nonStriker].filter(Boolean);
  if (!ids.length) return '';
  const rows = ids
    .map((id) => {
      const b = inn.batters[id];
      const sr = b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '0.0';
      const strike = id === inn.striker;
      return `<li class="person${strike ? ' on-strike' : ''}">
        <span class="p-name">${strike ? `${icon.ball}<span class="sr-only">On strike: </span>` : ''}${esc(nameOf(match, id))}</span>
        <span class="p-fig"><b>${b.runs}</b> <small>(${b.balls})</small></span>
        <span class="p-meta">${plural(b.fours, 'four')}, ${b.sixes === 1 ? '1 six' : `${b.sixes} sixes`}, strike rate ${sr}</span>
      </li>`;
    })
    .join('');
  return `<h3 class="sec">Batting</h3><ul class="people">${rows}</ul>`;
}

function bowlerHTML(match, inn) {
  const id = inn.bowler || inn.lastOverBowler;
  const b = id && inn.bowlers[id];
  if (!b) return '';
  return `<h3 class="sec">Bowling</h3>
    <ul class="people"><li class="person">
      <span class="p-name">${esc(nameOf(match, id))}</span>
      <span class="p-fig"><b>${b.wkts}/${b.runs}</b> <small>(${oversText(b.balls)})</small></span>
      <span class="p-meta">${plural(b.maidens, 'maiden')}, economy ${runRate(b.runs, b.balls)}</span>
    </li></ul>`;
}

function ballWord(b) {
  if (b.k === 'dot') return 'dot ball';
  if (b.k === 'w') return `wicket (${b.t})`;
  return b.t;
}

function overHTML(match, inn) {
  const last = inn.overs[inn.overs.length - 1];
  const showLast = !last.length && inn.overs.length > 1;
  const list = showLast ? inn.overs[inn.overs.length - 2] : last;
  const title = showLast ? 'Last over' : 'This over';
  const chips = list.length
    ? `<ol class="balls" aria-label="${title}: ${list.map(ballWord).join(', ')}">${list
        .map((b) => `<li class="ball ball-${b.k}" aria-hidden="true">${esc(b.k === 'dot' ? '•' : b.t)}</li>`)
        .join('')}</ol>`
    : '<p class="muted">Waiting for the first ball of the over.</p>';
  return `<h3 class="sec">${title}</h3>${chips}`;
}

function lastWicketHTML(match, inn) {
  if (!inn.lastWkt) return '';
  const b = inn.batters[inn.lastWkt];
  const f = inn.fow.find((x) => x.id === inn.lastWkt);
  if (!b || b.status !== 'out' || !f) return '';
  return `<p class="lastw"><span class="lastw-label">Last wicket</span> ${esc(nameOf(match, b.id))} ${b.runs} (${b.balls}), ${esc(dismissal(match, b))}. Score ${f.runs}/${f.n} in ${oversText(f.balls)} overs.</p>`;
}

function othersHTML(match, st) {
  const prev = st.innings.slice(0, -1);
  if (!prev.length) return st.toss ? `<p class="note">${tossLine(match, st)}</p>` : '';
  const rows = prev
    .map(
      (i) =>
        `<li>${chip(match, i.bat)}<span class="o-team">${esc(match.teams[i.bat].name)} <small>${inningsTitle(i)}</small></span><b>${scoreLine(i)}</b><small class="o-ov">${oversText(i.balls)} ov</small></li>`
    )
    .join('');
  return `<h3 class="sec">Earlier innings</h3><ul class="others">${rows}</ul>${st.toss ? `<p class="note">${tossLine(match, st)}</p>` : ''}`;
}

// The live block: viewer's Live tab, and (compact) the top of the scorer screen.
export function liveHTML(match, st, { compact = false } = {}) {
  const inn = st.cur;
  if (!inn) return preMatch(match, st);
  if (compact) {
    return `${statusRibbon(match, st)}${boardHTML(match, st, true)}${chaseHTML(inn)}`;
  }
  return `
  ${statusRibbon(match, st)}
  ${boardHTML(match, st, false)}
  ${chaseHTML(inn)}
  ${statsHTML(inn)}
  <div class="panel">
    ${inn.done ? '' : battersHTML(match, inn) + bowlerHTML(match, inn)}
    ${overHTML(match, inn)}
    ${lastWicketHTML(match, inn)}
  </div>
  ${othersHTML(match, st)}`;
}

// Swing down only the plates whose number changed since the last draw.
export function animatePlates(root, memory) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const el of root.querySelectorAll('.plate[data-k]')) {
    const k = el.dataset.k;
    const v = el.textContent;
    if (!reduce && memory.has(k) && memory.get(k) !== v) el.classList.add('plate-flip');
    memory.set(k, v);
  }
}

// ---------- scorecard ----------

export function scorecardHTML(match, st) {
  if (!st.innings.length) return '<p class="empty">The scorecard fills in from the first ball.</p>';
  return st.innings
    .map((inn) => {
      const bat = inn.order
        .map((id) => {
          const b = inn.batters[id];
          const p = findPlayer(match, id);
          const sr = b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '–';
          const live = b.status === 'batting' && !inn.done;
          return `<tr><th scope="row" class="name">${esc(p?.name)}${live && id === inn.striker ? `${icon.ball}<span class="sr-only"> on strike</span>` : ''}${tagOf(p)}<span class="how">${live ? 'batting' : esc(dismissal(match, b))}</span></th>
          <td class="strong">${b.runs}</td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td><td class="muted">${sr}</td></tr>`;
        })
        .join('');
      const yet = availableBatters(match, inn).filter((p) => !inn.batters[p.id]);
      const ex = inn.extras;
      const exTotal = ex.wd + ex.nb + ex.b + ex.lb;
      const fow = inn.fow.map((f) => `${f.runs}/${f.n} (${esc(nameOf(match, f.id))}, ${oversText(f.balls)} ov)`).join(', ');
      const bowl = inn.bowlOrder
        // Skip a bowler who was picked but hasn't bowled (e.g. after an undo), unless bowling now
        .filter((id) => inn.bowlers[id].balls || inn.bowlers[id].runs || (id === inn.bowler && !inn.done))
        .map((id) => {
          const b = inn.bowlers[id];
          const x = [b.wd ? plural(b.wd, 'wide') : '', b.nb ? plural(b.nb, 'no ball') : ''].filter(Boolean).join(', ');
          return `<tr><th scope="row" class="name">${esc(nameOf(match, id))}${x ? `<span class="how">${x}</span>` : ''}</th><td>${oversText(b.balls)}</td><td>${b.maidens}</td><td>${b.runs}</td><td class="strong">${b.wkts}</td><td class="muted">${runRate(b.runs, b.balls)}</td></tr>`;
        })
        .join('');
      return `
      <section class="panel sc" aria-labelledby="sc-${inn.no}">
        <header class="sc-head">${chip(match, inn.bat)}<h2 id="sc-${inn.no}">${esc(match.teams[inn.bat].name)} <small>${inningsTitle(inn)}</small></h2><b class="sc-total">${scoreLine(inn)} <small>(${oversText(inn.balls)} ov)</small></b></header>
        <table class="tbl"><caption class="sr-only">Batting</caption><thead><tr><th scope="col">Batter</th><th scope="col"><abbr title="Runs">R</abbr></th><th scope="col"><abbr title="Balls">B</abbr></th><th scope="col">4s</th><th scope="col">6s</th><th scope="col"><abbr title="Strike rate">SR</abbr></th></tr></thead><tbody>${bat}</tbody></table>
        <dl class="sc-lines">
          <div><dt>Extras</dt><dd><b>${exTotal}</b> <small>wides ${ex.wd}, no balls ${ex.nb}, byes ${ex.b}, leg byes ${ex.lb}</small></dd></div>
          <div><dt>Total</dt><dd><b>${scoreLine(inn)}</b> <small>${oversText(inn.balls)} overs, run rate ${runRate(inn.runs, inn.balls)}</small></dd></div>
          ${yet.length ? `<div><dt>${inn.done ? 'Did not bat' : 'Yet to bat'}</dt><dd>${yet.map((p) => esc(p.name)).join(', ')}</dd></div>` : ''}
          ${fow ? `<div><dt>Fall of wickets</dt><dd>${fow}</dd></div>` : ''}
        </dl>
        ${bowl ? `<table class="tbl tbl-bowl"><caption class="sr-only">Bowling</caption><thead><tr><th scope="col">Bowler</th><th scope="col"><abbr title="Overs">O</abbr></th><th scope="col"><abbr title="Maidens">M</abbr></th><th scope="col"><abbr title="Runs">R</abbr></th><th scope="col"><abbr title="Wickets">W</abbr></th><th scope="col"><abbr title="Economy">Econ</abbr></th></tr></thead><tbody>${bowl}</tbody></table>` : ''}
      </section>`;
    })
    .join('');
}

// ---------- teams ----------

export function teamsHTML(match) {
  const team = (t) => {
    const tm = match.teams[t];
    return `<section class="panel" aria-labelledby="team-${t}">
      <header class="sc-head">${chip(match, t)}<h2 id="team-${t}">${esc(tm.name)} <small>${esc(tm.dress)} kit</small></h2></header>
      <ul class="squad">${tm.players.map((p) => `<li>${esc(p.name)}${tagOf(p)}</li>`).join('')}</ul>
    </section>`;
  };
  const rules = [`${match.overs} overs per innings.`, ...(match.rules || [])];
  return `
    ${team('A')}${team('B')}
    <section class="panel" aria-labelledby="info-h">
      <h2 class="sec" id="info-h">Match day</h2>
      <dl class="info">
        <div><dt>When</dt><dd>${esc(match.date)}, ${esc(match.time)}</dd></div>
        <div><dt>Where</dt><dd><a href="${esc(match.map)}" target="_blank" rel="noopener">${esc(match.venue)}</a></dd></div>
        <div><dt>Umpire</dt><dd>${esc(match.umpire)}</dd></div>
      </dl>
    </section>
    <section class="panel" aria-labelledby="rules-h">
      <h2 class="sec" id="rules-h">Match rules</h2>
      <ol class="rules">${rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>
    </section>`;
}

export function ago(ts) {
  if (!ts) return '';
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }).format(new Date(ts));
}
