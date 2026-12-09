// HTML builders shared by the live page and the scorer page.
import { oversText, runRate, nameOf, findPlayer, dismissal, availableBatters } from './engine.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const chip = (match, t) => `<span class="chip chip-${t}">${esc(match.teams[t].short)}</span>`;

const tagOf = (p) => (p?.tag ? ` <span class="tag">${esc(p.tag)}</span>` : '');

export function inningsTitle(inn) {
  if (!inn.superOver) return inn.no === 1 ? '1st innings' : '2nd innings';
  const n = Math.floor((inn.no - 1) / 2);
  return n > 1 ? `Super Over ${n}` : 'Super Over';
}

const maxOv = (inn) => inn.maxBalls / 6;
export const scoreLine = (inn) => `${inn.runs}/${inn.wkts}`;
export const oversLine = (inn) => `${oversText(inn.balls)}${inn.done && inn.balls === inn.maxBalls ? '' : ` / ${maxOv(inn)}`} ov`;

function ballsHTML(list) {
  if (!list.length) return '<span class="muted small">No balls yet</span>';
  return list.map((b) => `<span class="ball ball-${b.k}">${esc(b.k === 'dot' ? '0' : b.t)}</span>`).join('');
}

function thisOver(inn) {
  const last = inn.overs[inn.overs.length - 1];
  if (last.length || inn.overs.length === 1) return { label: 'This over', balls: last };
  return { label: 'Last over', balls: inn.overs[inn.overs.length - 2] };
}

export function tossLine(match, st) {
  if (!st.toss) return '';
  return `${esc(match.teams[st.toss.w].name)} won the toss and chose to ${st.toss.d === 'bat' ? 'bat' : 'bowl'}`;
}

function preMatch(match, st) {
  return `
  <section class="hero hero-pre">
    <p class="eyebrow">${esc(match.date)} · ${esc(match.time)}</p>
    <div class="versus">
      <div class="vs-team">${chip(match, 'A')}<strong>${esc(match.teams.A.name)}</strong><span class="muted small">${esc(match.teams.A.dress)} kit</span></div>
      <span class="vs">vs</span>
      <div class="vs-team">${chip(match, 'B')}<strong>${esc(match.teams.B.name)}</strong><span class="muted small">${esc(match.teams.B.dress)} kit</span></div>
    </div>
    <p class="pre-line">${st.toss ? tossLine(match, st) : 'Match not started yet'}</p>
    <p class="muted small"><a href="${esc(match.map)}" target="_blank" rel="noopener">${esc(match.venue)}</a> · Umpire ${esc(match.umpire)}</p>
  </section>`;
}

function badges(inn) {
  const out = [];
  if (inn.superOver) out.push('<span class="badge badge-so">SUPER OVER</span>');
  if (!inn.done && inn.balls < inn.ppBalls) out.push('<span class="badge badge-pp">POWERPLAY</span>');
  if (!inn.done && inn.freeHit) out.push('<span class="badge badge-fh">FREE HIT</span>');
  return out.length ? `<div class="badges">${out.join('')}</div>` : '';
}

function chaseLine(inn) {
  if (inn.target == null) return '';
  const need = inn.target - inn.runs;
  const left = inn.maxBalls - inn.balls;
  if (inn.done || need <= 0) return `<p class="chase">Target ${inn.target}</p>`;
  const rrr = left ? ((need * 6) / left).toFixed(2) : '–';
  return `<p class="chase">Need <b>${need}</b> run${need === 1 ? '' : 's'} from <b>${left}</b> ball${left === 1 ? '' : 's'} · RRR ${rrr}</p>`;
}

function battersTable(match, inn) {
  const ids = [inn.striker, inn.nonStriker].filter(Boolean);
  if (!ids.length) return '';
  const rows = ids
    .map((id) => {
      const b = inn.batters[id];
      const p = findPlayer(match, id);
      const sr = b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '0.0';
      return `<tr class="${id === inn.striker ? 'on-strike' : ''}">
        <td class="name">${esc(p?.name)}${id === inn.striker ? '<span class="strike" title="On strike">*</span>' : ''}</td>
        <td class="num strong">${b.runs}</td><td class="num">${b.balls}</td><td class="num">${b.fours}</td><td class="num">${b.sixes}</td><td class="num muted">${sr}</td></tr>`;
    })
    .join('');
  return `<table class="tbl"><thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function bowlerRow(match, inn, id) {
  const b = inn.bowlers[id];
  if (!b) return '';
  return `<tr><td class="name">${esc(nameOf(match, id))}</td><td class="num">${oversText(b.balls)}</td><td class="num">${b.maidens}</td><td class="num">${b.runs}</td><td class="num strong">${b.wkts}</td><td class="num muted">${runRate(b.runs, b.balls)}</td></tr>`;
}

function bowlerTable(match, inn) {
  const id = inn.bowler || inn.lastOverBowler;
  if (!id) return '';
  return `<table class="tbl"><thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr></thead><tbody>${bowlerRow(match, inn, id)}</tbody></table>`;
}

// The big live block. Used on the viewer's Live tab and on top of the scorer screen.
export function liveHTML(match, st, { compact = false } = {}) {
  const inn = st.cur;
  if (!inn) return preMatch(match, st);
  const ov = thisOver(inn);
  const lastW = inn.lastWkt ? inn.batters[inn.lastWkt] : null;
  const lastWFow = inn.lastWkt ? inn.fow.find((f) => f.id === inn.lastWkt && inn.batters[f.id].status === 'out') : null;
  let status = '';
  if (st.needs === 'finished') status = `<div class="result">${esc(st.result.text)}</div>`;
  else if (inn.done && st.result?.tie) status = `<div class="result result-tie">${esc(st.result.text)} · Super Over next</div>`;
  else if (inn.done && inn.no === 1) status = `<div class="result result-break">Innings break · ${esc(match.teams[inn.bowl].name)} need ${inn.runs + 1} to win</div>`;
  else if (inn.done) status = `<div class="result result-break">${esc(inn.endReason)}</div>`;

  return `
  ${status}
  <section class="hero">
    <div class="hero-top">
      <div class="hero-team">${chip(match, inn.bat)}<span>${esc(match.teams[inn.bat].name)}</span></div>
      <span class="muted small">${inningsTitle(inn)}</span>
    </div>
    <div class="hero-score"><span class="runs">${scoreLine(inn)}</span><span class="overs">${oversLine(inn)}</span></div>
    ${badges(inn)}
    <p class="hero-meta">CRR ${runRate(inn.runs, inn.balls)}${inn.partnership.balls || inn.partnership.runs ? ` · Partnership ${inn.partnership.runs} (${inn.partnership.balls})` : ''}</p>
    ${chaseLine(inn)}
  </section>
  ${inn.done ? '' : `<section class="card">${battersTable(match, inn)}${bowlerTable(match, inn)}</section>`}
  <section class="card over">
    <p class="label">${ov.label}</p>
    <div class="balls">${ballsHTML(ov.balls)}</div>
  </section>
  ${!compact && lastW && lastWFow ? `<p class="muted small lastw">Last wicket: <b>${esc(nameOf(match, lastW.id))}</b> ${lastW.runs} (${lastW.balls}) · ${esc(dismissal(match, lastW))} · ${lastWFow.runs}/${lastWFow.n} in ${oversText(lastWFow.balls)} ov</p>` : ''}
  ${compact ? '' : othersHTML(match, st)}`;
}

function othersHTML(match, st) {
  const prev = st.innings.slice(0, -1);
  const toss = st.toss ? `<p class="muted small">${tossLine(match, st)}</p>` : '';
  if (!prev.length) return toss ? `<section class="others">${toss}</section>` : '';
  const rows = prev
    .map(
      (i) => `<div class="other-row">${chip(match, i.bat)}<span>${esc(match.teams[i.bat].name)}</span><span class="muted small">${inningsTitle(i)}</span><b>${scoreLine(i)}</b><span class="muted small">(${oversText(i.balls)} ov)</span></div>`
    )
    .join('');
  return `<section class="others">${rows}${toss}</section>`;
}

export function scorecardHTML(match, st) {
  if (!st.innings.length) return '<p class="empty">The scorecard appears once the first ball is bowled.</p>';
  return st.innings
    .map((inn) => {
      const bat = inn.order
        .map((id) => {
          const b = inn.batters[id];
          const p = findPlayer(match, id);
          const sr = b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '–';
          const live = b.status === 'batting' && !inn.done;
          return `<tr><td class="name">${esc(p?.name)}${live && id === inn.striker ? '<span class="strike">*</span>' : ''}${tagOf(p)}<span class="how">${live ? 'batting' : esc(dismissal(match, b))}</span></td>
          <td class="num strong">${b.runs}</td><td class="num">${b.balls}</td><td class="num">${b.fours}</td><td class="num">${b.sixes}</td><td class="num muted">${sr}</td></tr>`;
        })
        .join('');
      const yet = availableBatters(match, inn).filter((p) => !inn.batters[p.id]);
      const ex = inn.extras;
      const exTotal = ex.wd + ex.nb + ex.b + ex.lb;
      const fow = inn.fow.map((f) => `${f.runs}/${f.n} (${esc(nameOf(match, f.id))}, ${oversText(f.balls)})`).join(' · ');
      const bowl = inn.bowlOrder
        // Skip a bowler who was picked but hasn't bowled (e.g. after an undo), unless bowling now
        .filter((id) => inn.bowlers[id].balls || inn.bowlers[id].runs || id === inn.bowler)
        .map((id) => {
          const b = inn.bowlers[id];
          const x = [b.wd ? `${b.wd}wd` : '', b.nb ? `${b.nb}nb` : ''].filter(Boolean).join(' ');
          return `<tr><td class="name">${esc(nameOf(match, id))}${x ? `<span class="how">${x}</span>` : ''}</td><td class="num">${oversText(b.balls)}</td><td class="num">${b.maidens}</td><td class="num">${b.runs}</td><td class="num strong">${b.wkts}</td><td class="num muted">${runRate(b.runs, b.balls)}</td></tr>`;
        })
        .join('');
      return `
      <section class="card sc">
        <header class="sc-head">${chip(match, inn.bat)}<div><strong>${esc(match.teams[inn.bat].name)}</strong><span class="muted small">${inningsTitle(inn)}</span></div><b class="sc-total">${scoreLine(inn)} <span class="muted small">(${oversText(inn.balls)} ov)</span></b></header>
        <table class="tbl"><thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>${bat}</tbody></table>
        <div class="sc-line"><span>Extras</span><span><b>${exTotal}</b> <span class="muted small">(wd ${ex.wd}, nb ${ex.nb}, b ${ex.b}, lb ${ex.lb})</span></span></div>
        <div class="sc-line"><span>Total</span><span><b>${scoreLine(inn)}</b> <span class="muted small">(${oversText(inn.balls)} ov, RR ${runRate(inn.runs, inn.balls)})</span></span></div>
        ${yet.length ? `<p class="sc-note"><span class="label">${inn.done ? 'Did not bat' : 'Yet to bat'}</span>${yet.map((p) => esc(p.name)).join(', ')}</p>` : ''}
        ${fow ? `<p class="sc-note"><span class="label">Fall of wickets</span>${fow}</p>` : ''}
        ${bowl ? `<table class="tbl tbl-bowl"><thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr></thead><tbody>${bowl}</tbody></table>` : ''}
      </section>`;
    })
    .join('');
}

export function teamsHTML(match) {
  const team = (t) => {
    const tm = match.teams[t];
    return `<section class="card">
      <header class="sc-head">${chip(match, t)}<div><strong>${esc(tm.name)}</strong><span class="muted small">Dress code: ${esc(tm.dress)}</span></div></header>
      <ol class="squad">${tm.players.map((p) => `<li>${esc(p.name)}${tagOf(p)}</li>`).join('')}</ol>
    </section>`;
  };
  const rules = [`${match.overs} overs per innings.`, ...(match.rules || [])];
  return `
    ${team('A')}${team('B')}
    <section class="card info">
      <p><span class="label">When</span>${esc(match.date)} · ${esc(match.time)}</p>
      <p><span class="label">Where</span><a href="${esc(match.map)}" target="_blank" rel="noopener">${esc(match.venue)} ↗</a></p>
      <p><span class="label">Umpire</span>${esc(match.umpire)}</p>
    </section>
    <section class="card info">
      <p class="label">Match rules</p>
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
  return new Date(ts).toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' });
}
