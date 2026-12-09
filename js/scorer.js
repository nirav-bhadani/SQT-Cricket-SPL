// Scorer page. Every tap adds an event to match.events and saves the whole match.
import { watchMatch, saveMatch, resend, savedBackup, onSaveState, watchAuth, login, logout, isLocal } from './store.js';
import { compute, availableBatters, bowlerOptions, usedIds, describe, nameOf, HOW_LABEL, oversText } from './engine.js';
import { liveHTML, esc, chip, inningsTitle } from './view.js';
import { seedMatch } from './seed.js';

const $app = document.getElementById('app');
const $sheet = document.getElementById('sheet');

let authed = null; // null = checking
let match = null;
let loaded = false;
let info = {};
let saveState = { pending: false };
let sheet = null; // open bottom sheet, e.g. { type: 'wd' }
let openPick = []; // [striker, nonStriker] while choosing openers
let toss = { w: null, d: null };
let toastTimer;

if (isLocal) {
  document.getElementById('local').innerHTML =
    '<div class="local-banner">Local test mode: no database connected yet, any password works</div>';
}

// ---------- saving ----------

function save({ redraw = true } = {}) {
  saveMatch(match);
  if (redraw) render();
}

function push(e) {
  match.events.push(e);
  sheet = null;
  save();
}

function toast(text) {
  clearTimeout(toastTimer);
  document.querySelector('.toast')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="toast">${esc(text)}</div>`);
  toastTimer = setTimeout(() => document.querySelector('.toast')?.remove(), 2500);
}

function renderSave() {
  const el = document.getElementById('save');
  if (!el) return;
  el.textContent = isLocal
    ? 'Local test mode: saved in this browser only'
    : saveState.error
      ? `Not saved: ${saveState.error}`
      : saveState.offline
        ? 'No signal: taps are kept on this phone and sent when the signal is back'
        : saveState.pending
          ? 'Saving…'
          : info.error
            ? `Problem: ${info.error}`
            : 'Saved: everyone sees this live';
  el.style.color = saveState.error || saveState.offline || info.error ? '#ffd75e' : '';
}

// ---------- screens ----------

function loginHTML() {
  return `
  <section class="login">
    <h1>Scorer sign in</h1>
    <p class="muted">Only the scorer can update the score. Everyone else uses the live page.</p>
    <form data-form="login" class="card">
      <label class="field"><span class="label">Scorer password</span>
        <input class="input" type="password" name="pw" autocomplete="current-password" required></label>
      <button class="btn btn-primary btn-block">Sign in</button>
      <p class="err" id="err"></p>
    </form>
  </section>`;
}

function squadEditor(t) {
  const used = usedIds(match);
  const tm = match.teams[t];
  const n = tm.players.length;
  return `
  <div class="squad-edit">
    <header class="sc-head">${chip(match, t)}<div><strong>${esc(tm.name)}</strong><span class="muted small">${n} players · all out at ${Math.max(1, n - 1)} wickets</span></div></header>
    ${tm.players
      .map(
        (p) => `
      <div class="squad-row">
        <input class="input" value="${esc(p.name)}" data-change="pname" data-t="${t}" data-id="${p.id}" aria-label="Player name">
        <select class="select" data-change="ptag" data-t="${t}" data-id="${p.id}" aria-label="Captain tag">
          <option value="">–</option><option ${p.tag === 'C' ? 'selected' : ''}>C</option><option ${p.tag === 'VC' ? 'selected' : ''}>VC</option>
        </select>
        <button type="button" class="btn btn-ghost" data-act="premove" data-t="${t}" data-id="${p.id}" ${used.has(p.id) ? 'disabled title="Already played, can’t remove"' : ''} aria-label="Remove ${esc(p.name)}">✕</button>
      </div>`
      )
      .join('')}
    <form class="add-row" data-form="padd" data-t="${t}">
      <input class="input" name="name" placeholder="Add a player" autocomplete="off" required>
      <button class="btn">Add</button>
    </form>
  </div>`;
}

function oversSelect() {
  const opts = [];
  for (let o = 11; o <= 20; o++) opts.push(`<option value="${o}" ${Number(match.overs) === o ? 'selected' : ''}>${o} overs</option>`);
  return `<select class="select" data-change="overs">${opts.join('')}</select>`;
}

function setupHTML() {
  const bats = toss.w && toss.d ? (toss.d === 'bat' ? toss.w : toss.w === 'A' ? 'B' : 'A') : null;
  return `
  <section class="step">
    <h2>Match setup</h2>
    <p class="hint">Check overs and squads, then enter the toss.</p>
    <div class="card">
      <label class="field" style="margin:0"><span class="label">Overs per innings</span>${oversSelect()}</label>
      <p class="muted small" style="margin:8px 0 0">Powerplay: first ${match.ppOvers} overs · Max ${match.maxBowlerOvers} overs per bowler</p>
    </div>
    <div class="card">${squadEditor('A')}</div>
    <div class="card">${squadEditor('B')}</div>
    <div class="card">
      <span class="label">Toss won by</span>
      <div class="seg">
        ${['A', 'B'].map((t) => `<button type="button" class="btn ${toss.w === t ? 'sel' : ''}" data-act="toss-w" data-v="${t}">${esc(match.teams[t].name)}</button>`).join('')}
      </div>
      <span class="label" style="margin-top:14px">Chose to</span>
      <div class="seg">
        <button type="button" class="btn ${toss.d === 'bat' ? 'sel' : ''}" data-act="toss-d" data-v="bat">Bat</button>
        <button type="button" class="btn ${toss.d === 'bowl' ? 'sel' : ''}" data-act="toss-d" data-v="bowl">Bowl</button>
      </div>
      <p class="hint" style="margin:12px 0">${bats ? `<b>${esc(match.teams[bats].name)}</b> bat first.` : 'Pick the toss winner and their choice.'}</p>
      <button type="button" class="btn btn-primary btn-block" data-act="start" ${bats ? '' : 'disabled'}>Start match</button>
    </div>
  </section>`;
}

function openHTML(st) {
  const t = st.nextBat;
  const no = st.innings.length + 1;
  const so = no > 2;
  const prev = st.innings[no - 2];
  const title = so ? (no > 4 ? `Super Over ${Math.floor((no - 1) / 2)}` : 'Super Over') : no === 1 ? '1st innings' : '2nd innings';
  const note = so
    ? '1 over, 2 wickets. '
    : no === 2
      ? `Target <b>${prev.runs + 1}</b> in ${match.overs} overs. `
      : '';
  const players = match.teams[t].players;
  return `
  <section class="step">
    <h2>${title}: ${esc(match.teams[t].name)} bat</h2>
    <p class="hint">${note}Tap the <b>striker</b> first, then the <b>non-striker</b>.</p>
    <div class="pick-list">
      ${players
        .map((p) => {
          const i = openPick.indexOf(p.id);
          return `<button type="button" class="pick ${i >= 0 ? 'sel' : ''}" data-act="pick-open" data-id="${p.id}">${esc(p.name)}<span class="sub">${i === 0 ? 'Striker' : i === 1 ? 'Non-striker' : ''}</span></button>`;
        })
        .join('')}
    </div>
    <button type="button" class="btn btn-primary btn-block" style="margin-top:14px" data-act="open" ${openPick.length === 2 ? '' : 'disabled'}>Start innings</button>
  </section>`;
}

function batterHTML(st) {
  const inn = st.cur;
  const list = availableBatters(match, inn);
  return `
  <section class="step">
    <h2>New batter</h2>
    <p class="hint">${inn.striker || inn.nonStriker ? `Joining ${esc(nameOf(match, inn.striker || inn.nonStriker))}.` : ''} Who's coming in?</p>
    <div class="pick-list">
      ${list.length
        ? list
            .map((p) => {
              const ret = inn.batters[p.id]?.status === 'retired';
              return `<button type="button" class="pick" data-act="newbat" data-id="${p.id}">${esc(p.name)}<span class="sub">${ret ? `Retired hurt ${inn.batters[p.id].runs} (${inn.batters[p.id].balls}) · returns` : ''}</span></button>`;
            })
            .join('')
        : '<p class="muted">Nobody left to bat. Add a player in Squads, or end the innings from More.</p>'}
    </div>
  </section>`;
}

function bowlerList(st) {
  return bowlerOptions(match, st.cur)
    .map(
      (o) =>
        `<button type="button" class="pick" data-act="bowler" data-id="${o.id}" ${o.block ? 'disabled' : ''}>${esc(o.name)}<span class="sub">${o.block ? esc(o.block) : o.figures ? `${o.overs} ov · ${o.figures}` : ''}</span></button>`
    )
    .join('');
}

function bowlerHTML(st) {
  const inn = st.cur;
  return `
  <section class="step">
    <h2>Over ${Math.floor(inn.balls / 6) + 1}: choose bowler</h2>
    <p class="hint">Max ${inn.maxBowlerOvers} over${inn.maxBowlerOvers === 1 ? '' : 's'} each. The same bowler can't bowl two overs in a row.</p>
    <div class="pick-list">${bowlerList(st)}</div>
  </section>`;
}

function padHTML(st) {
  const inn = st.cur;
  return `
  ${inn.freeHit ? '<div class="fh-bar">FREE HIT: batter can only be out run out</div>' : ''}
  <p class="muted small" style="margin:12px 0 0">Bowling: <b>${esc(nameOf(match, inn.bowler))}</b> · On strike: <b>${esc(nameOf(match, inn.striker))}</b></p>
  <div class="pad">
    ${[0, 1, 2, 3].map((r) => `<button type="button" class="btn" data-act="run" data-v="${r}">${r}</button>`).join('')}
    <button type="button" class="btn run-4" data-act="run" data-v="4">4</button>
    <button type="button" class="btn run-6" data-act="run" data-v="6">6</button>
    <button type="button" class="btn ext" data-act="sheet" data-v="wd">Wide</button>
    <button type="button" class="btn ext" data-act="sheet" data-v="nb">No ball</button>
    <button type="button" class="btn ext" data-act="sheet" data-v="b">Bye</button>
    <button type="button" class="btn ext" data-act="sheet" data-v="lb">Leg bye</button>
    <button type="button" class="btn ext" data-act="sheet" data-v="more">5 / 7</button>
    <button type="button" class="btn" data-act="undo" style="font-size:15px" ${match.events.length ? '' : 'disabled'}>↶ Undo</button>
    <button type="button" class="btn btn-danger wkt" data-act="wicket">WICKET</button>
  </div>
  <div class="tools" style="grid-template-columns:repeat(3,1fr)">
    <button type="button" class="btn" data-act="swap">⇄ Swap strike</button>
    <button type="button" class="btn" data-act="sheet" data-v="retire">Retired hurt</button>
    <button type="button" class="btn" data-act="sheet" data-v="menu">More</button>
  </div>`;
}

function toolsHTML() {
  return `
  <div class="tools" style="grid-template-columns:1fr 1fr">
    <button type="button" class="btn" data-act="undo" ${match.events.length ? '' : 'disabled'}>↶ Undo</button>
    <button type="button" class="btn" data-act="sheet" data-v="menu">More</button>
  </div>`;
}

function render() {
  if (!loaded || authed === null) {
    $app.innerHTML = '<p class="empty">Loading…</p>';
    return;
  }
  if (!authed) {
    $app.innerHTML = loginHTML();
    $sheet.innerHTML = '';
    return;
  }
  if (!match && info.error) {
    $app.innerHTML = `
      <section class="step">
        <h2>Can't reach the score server</h2>
        <p class="hint">${esc(info.error)}</p>
        <button type="button" class="btn btn-primary btn-block" onclick="location.reload()">Try again</button>
      </section>`;
    return;
  }
  if (!match) {
    $app.innerHTML = `
      <section class="step">
        <h2>No match yet</h2>
        <p class="hint">Create the match with the teams and rules from the WhatsApp announcement. You can edit squads and overs next.</p>
        <button type="button" class="btn btn-primary btn-block" data-act="create">Create match</button>
      </section>`;
    return;
  }
  const st = compute(match);
  let body = '';
  switch (st.needs) {
    case 'toss': body = setupHTML(); break;
    case 'open': body = openHTML(st) + toolsHTML(); break;
    case 'batter': body = batterHTML(st) + toolsHTML(); break;
    case 'bowler': body = bowlerHTML(st) + toolsHTML(); break;
    case 'ball': body = padHTML(st); break;
    case 'finished':
      body = `<p class="hint" style="margin-top:14px;text-align:center">Match over. The final scorecard is on the live page.</p>${toolsHTML()}`;
      break;
    default: body = toolsHTML();
  }
  const top = st.needs === 'toss' ? '' : liveHTML(match, st, { compact: true });
  $app.innerHTML = `${top}${body}<p class="save-state" id="save"></p>`;
  renderSave();
  renderSheet(st);
}

// ---------- bottom sheets ----------

const RUN_SHEETS = {
  wd: { title: 'Wide', hint: '1 wide plus any runs the batters ran. All count as extras.', opts: [0, 1, 2, 3, 4], label: (n) => (n ? `Wd + ${n}` : 'Wd') },
  nb: { title: 'No ball', hint: '1 no-ball run plus runs off the bat (to the batter). Next ball is a FREE HIT.', opts: [0, 1, 2, 3, 4, 6], label: (n) => (n ? `Nb + ${n}` : 'Nb') },
  b: { title: 'Byes', hint: 'Runs taken when the ball missed bat and body.', opts: [1, 2, 3, 4], label: (n) => `${n}` },
  lb: { title: 'Leg byes', hint: 'Runs taken off the batter’s body.', opts: [1, 2, 3, 4], label: (n) => `${n}` },
  more: { title: 'More runs', hint: 'Overthrows count as normal runs. Tap the total.', opts: [5, 7, 8], label: (n) => `${n}` },
};

function allowedHows(d, freeHit) {
  if (freeHit || d === 'nb') return ['runout'];
  if (d === 'wd') return ['stumped', 'runout'];
  return ['bowled', 'caught', 'runout', 'stumped', 'hitwicket'];
}

function wicketSheet(st) {
  const inn = st.cur;
  const s = sheet;
  const hows = allowedHows(s.d, inn.freeHit);
  if (!hows.includes(s.how)) s.how = hows.length === 1 ? hows[0] : null;
  const needFielder = ['caught', 'runout', 'stumped'].includes(s.how);
  const fielders = match.teams[inn.bowl].players;
  const ok = s.how && (s.how !== 'runout' || s.out);
  return `
    <h3>Wicket</h3>
    <p class="hint">${inn.freeHit ? '<b style="color:var(--fh)">FREE HIT:</b> only a run out counts. ' : ''}Bowler: ${esc(nameOf(match, inn.bowler))}</p>
    <div class="group"><span class="label">Delivery</span>
      <div class="seg">
        ${[['normal', 'Normal'], ['wd', 'Wide'], ['nb', 'No ball']].map(([v, l]) => `<button type="button" class="btn ${s.d === v ? 'sel' : ''}" data-act="w-d" data-v="${v}">${l}</button>`).join('')}
      </div>
    </div>
    <div class="group"><span class="label">How out</span>
      <div class="grid-btns" style="grid-template-columns:repeat(auto-fill,minmax(100px,1fr))">
        ${hows.map((h) => `<button type="button" class="btn ${s.how === h ? 'sel' : ''}" style="font-size:15px" data-act="w-how" data-v="${h}">${HOW_LABEL[h]}</button>`).join('')}
      </div>
    </div>
    ${s.how === 'runout'
      ? `<div class="group"><span class="label">Who is out?</span>
          <div class="seg">
            ${[inn.striker, inn.nonStriker].map((id) => `<button type="button" class="btn ${s.out === id ? 'sel' : ''}" style="font-size:14px" data-act="w-out" data-v="${id}">${esc(nameOf(match, id))}${id === inn.striker ? ' *' : ''}</button>`).join('')}
          </div>
        </div>
        <div class="group"><span class="label">Runs completed before the run out</span>
          <div class="seg">${[0, 1, 2, 3].map((r) => `<button type="button" class="btn ${s.runs === r ? 'sel' : ''}" data-act="w-runs" data-v="${r}">${r}</button>`).join('')}</div>
        </div>`
      : `<p class="hint">Out: <b>${esc(nameOf(match, inn.striker))}</b> (on strike)</p>`}
    ${needFielder
      ? `<div class="group"><span class="label">${s.how === 'stumped' ? 'Wicket keeper' : 'Fielder'} (optional)</span>
          <select class="select" data-change="w-f"><option value="">Not recorded</option>
            ${fielders.map((p) => `<option value="${p.id}" ${s.f === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
          </select></div>`
      : ''}
    <div class="actions">
      <button type="button" class="btn" data-act="close">Cancel</button>
      <button type="button" class="btn btn-danger" data-act="w-confirm" ${ok ? '' : 'disabled'}>OUT</button>
    </div>`;
}

function menuSheet(st) {
  const inn = st.cur;
  const live = inn && !inn.done;
  return `
    <h3>More</h3>
    <div class="pick-list" style="margin-top:12px">
      ${st.needs === 'ball' ? '<button type="button" class="pick" data-act="sheet" data-v="change-bowler">Change bowler (injury)<span class="sub">mid-over</span></button>' : ''}
      <button type="button" class="pick" data-act="sheet" data-v="squads">Edit squads<span class="sub">add / remove players</span></button>
      <button type="button" class="pick" data-act="sheet" data-v="overs">Overs per innings<span class="sub">${match.overs}</span></button>
      ${live ? '<button type="button" class="pick" data-act="sheet" data-v="end">End this innings now</button>' : ''}
      ${match.events.length ? '<button type="button" class="pick" data-act="sheet" data-v="reset">Reset scores<span class="sub">clear test data</span></button>' : ''}
      <a class="pick" href="/" target="_blank" rel="noopener">Open live page<span class="sub">↗</span></a>
      <button type="button" class="pick" data-act="logout">Sign out</button>
    </div>
    <div class="actions" style="grid-template-columns:1fr"><button type="button" class="btn" data-act="close">Close</button></div>`;
}

function renderSheet(st) {
  if (!sheet) {
    $sheet.innerHTML = '';
    return;
  }
  const inn = st.cur;
  let html = '';
  const rs = RUN_SHEETS[sheet.type];
  if (rs) {
    html = `<h3>${rs.title}</h3><p class="hint">${rs.hint}</p>
      <div class="grid-btns">${rs.opts.map((n) => `<button type="button" class="btn" data-act="extra" data-x="${sheet.type}" data-v="${n}">${rs.label(n)}</button>`).join('')}</div>
      <div class="actions" style="grid-template-columns:1fr"><button type="button" class="btn" data-act="close">Cancel</button></div>`;
  } else if (sheet.type === 'wicket') {
    html = wicketSheet(st);
  } else if (sheet.type === 'retire') {
    html = `<h3>Retired hurt</h3><p class="hint">Not a wicket. They can come back to bat later.</p>
      <div class="pick-list">${[inn.striker, inn.nonStriker].filter(Boolean).map((id) => `<button type="button" class="pick" data-act="retire" data-id="${id}">${esc(nameOf(match, id))}<span class="sub">${inn.batters[id].runs} (${inn.batters[id].balls})</span></button>`).join('')}</div>
      <div class="actions" style="grid-template-columns:1fr"><button type="button" class="btn" data-act="close">Cancel</button></div>`;
  } else if (sheet.type === 'menu') {
    html = menuSheet(st);
  } else if (sheet.type === 'change-bowler') {
    html = `<h3>Change bowler</h3><p class="hint">Only if the bowler can't finish the over.</p><div class="pick-list">${bowlerList(st)}</div>
      <div class="actions" style="grid-template-columns:1fr"><button type="button" class="btn" data-act="close">Cancel</button></div>`;
  } else if (sheet.type === 'squads') {
    const t = sheet.t || 'A';
    html = `<h3>Squads</h3><p class="hint">Changes show on the live page straight away. Players who have batted or bowled can't be removed.</p>
      <div class="seg" style="margin-bottom:14px">${['A', 'B'].map((k) => `<button type="button" class="btn ${t === k ? 'sel' : ''}" data-act="squad-tab" data-v="${k}">${esc(match.teams[k].name)}</button>`).join('')}</div>
      ${squadEditor(t)}
      <div class="actions" style="grid-template-columns:1fr"><button type="button" class="btn btn-primary" data-act="close">Done</button></div>`;
  } else if (sheet.type === 'overs') {
    html = `<h3>Overs per innings</h3><p class="hint">Applies to both innings. Change it before the first ball if you can.</p>
      ${oversSelect()}
      <div class="actions" style="grid-template-columns:1fr"><button type="button" class="btn btn-primary" data-act="close">Done</button></div>`;
  } else if (sheet.type === 'reset') {
    html = `<h3>Reset all scores?</h3><p class="hint">Clears the toss and every ball, and goes back to match setup. Squads and overs stay as they are. Use this to clear test data before the real match. <b>This can't be undone.</b></p>
      <div class="actions"><button type="button" class="btn" data-act="close">Cancel</button><button type="button" class="btn btn-danger" data-act="reset">Reset scores</button></div>`;
  } else if (sheet.type === 'end') {
    html = `<h3>End this innings?</h3><p class="hint">Use this only if the innings has to stop early. You can undo it.</p>
      <div class="actions"><button type="button" class="btn" data-act="close">Cancel</button><button type="button" class="btn btn-danger" data-act="end">End innings</button></div>`;
  }
  $sheet.innerHTML = `<div class="sheet-bg" data-act="bg"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`;
}

// ---------- events ----------

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const v = el.dataset.v;
  if (act === 'bg') {
    if (e.target === el) {
      sheet = null;
      render();
    }
    return;
  }
  const st = match ? compute(match) : null;
  switch (act) {
    case 'create':
      match = seedMatch();
      save();
      break;
    case 'toss-w':
      toss.w = v;
      render();
      break;
    case 'toss-d':
      toss.d = v;
      render();
      break;
    case 'start':
      if (toss.w && toss.d) push({ t: 'toss', w: toss.w, d: toss.d });
      break;
    case 'pick-open': {
      const id = el.dataset.id;
      const i = openPick.indexOf(id);
      if (i >= 0) openPick.splice(i, 1);
      else if (openPick.length < 2) openPick.push(id);
      else openPick = [openPick[0], id];
      render();
      break;
    }
    case 'open':
      if (openPick.length === 2) {
        const [s, ns] = openPick;
        openPick = [];
        push({ t: 'open', s, ns });
      }
      break;
    case 'newbat':
      push({ t: 'newbat', id: el.dataset.id });
      break;
    case 'bowler':
      push({ t: 'bowler', id: el.dataset.id });
      break;
    case 'run':
      push({ t: 'ball', runs: Number(v) });
      break;
    case 'extra': {
      const x = el.dataset.x === 'more' ? null : el.dataset.x;
      push({ t: 'ball', runs: Number(v), x });
      break;
    }
    case 'sheet':
      sheet = { type: v };
      render();
      break;
    case 'wicket':
      sheet = { type: 'wicket', d: 'normal', how: null, out: null, f: '', runs: 0 };
      render();
      break;
    case 'w-d':
      sheet.d = v;
      render();
      break;
    case 'w-how':
      sheet.how = v;
      render();
      break;
    case 'w-out':
      sheet.out = v;
      render();
      break;
    case 'w-runs':
      sheet.runs = Number(v);
      render();
      break;
    case 'w-confirm': {
      const s = sheet;
      const inn = st.cur;
      if (!s.how || (s.how === 'runout' && !s.out)) return;
      const w = { how: s.how };
      if (s.how === 'runout') w.out = s.out;
      if (s.f) w.f = s.f;
      const out = s.how === 'runout' ? s.out : inn.striker;
      push({ t: 'ball', runs: s.how === 'runout' ? s.runs : 0, x: s.d === 'normal' ? null : s.d, w });
      toast(`${nameOf(match, out)} is out`);
      break;
    }
    case 'retire':
      push({ t: 'retire', id: el.dataset.id });
      break;
    case 'swap':
      push({ t: 'swap' });
      toast(`On strike: ${nameOf(match, compute(match).cur.striker)}`);
      break;
    case 'end':
      push({ t: 'end' });
      break;
    case 'reset':
      match.events = [];
      sheet = null;
      openPick = [];
      toss = { w: null, d: null };
      save();
      toast('Scores cleared');
      break;
    case 'undo': {
      const last = match.events.pop();
      if (!last) return;
      sheet = null;
      save();
      toast(`Undone: ${describe(match, last)}`);
      break;
    }
    case 'squad-tab':
      sheet.t = v;
      render();
      break;
    case 'premove': {
      const tm = match.teams[el.dataset.t];
      const p = tm.players.find((x) => x.id === el.dataset.id);
      if (!p || usedIds(match).has(p.id)) return;
      if (!confirm(`Remove ${p.name} from ${tm.name}?`)) return;
      tm.players = tm.players.filter((x) => x.id !== p.id);
      save();
      break;
    }
    case 'logout':
      sheet = null;
      logout();
      break;
    case 'close':
      sheet = null;
      render();
      break;
    default:
      break;
  }
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  const kind = el.dataset.change;
  if (kind === 'overs') {
    match.overs = Number(el.value);
    save();
  } else if (kind === 'pname' || kind === 'ptag') {
    const p = match.teams[el.dataset.t].players.find((x) => x.id === el.dataset.id);
    if (!p) return;
    if (kind === 'pname') {
      const name = el.value.trim();
      if (!name) {
        el.value = p.name;
        return;
      }
      p.name = name;
    } else {
      p.tag = el.value;
    }
    // No redraw, so the keyboard stays on the next field being typed into
    save({ redraw: false });
  } else if (kind === 'w-f') {
    sheet.f = el.value;
  }
});

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  if (form.dataset.form === 'login') {
    const pw = form.pw.value;
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      await login(pw);
    } catch (err) {
      const msg = String(err.message || err).toLowerCase();
      document.getElementById('err').textContent =
        err.status === 429 || msg.includes('rate')
          ? 'Too many tries. Wait a minute and try again.'
          : msg.includes('fetch') || msg.includes('network')
            ? 'No internet. Check your connection.'
            : msg.includes('invalid')
              ? 'Wrong password.'
              : err.message || 'Sign in failed.';
      btn.disabled = false;
    }
  } else if (form.dataset.form === 'padd') {
    const t = form.dataset.t;
    const name = form.querySelector('input[name="name"]').value.trim();
    if (!name) return;
    match.teams[t].players.push({ id: `${t.toLowerCase()}${Date.now().toString(36)}`, name, tag: '' });
    save();
    // Keep the cursor in the add box so several players can be added in a row
    document.querySelector(`[data-form="padd"][data-t="${t}"] input`)?.focus();
  }
});

// ---------- start ----------

watchAuth((ok) => {
  // Token refreshes also land here; only redraw when signed-in state really changes
  if (ok === authed) return;
  authed = ok;
  render();
});

let firstLoad = true;

watchMatch((m, i) => {
  const hadError = !!info.error;
  info = i || {};
  const wasLoaded = loaded;
  loaded = true;
  // Still no match on the server: don't redraw, it would wipe what's being typed (e.g. the password)
  if (m === null && !match && wasLoaded) {
    renderSave();
    return;
  }
  if (m === undefined) {
    // Server unreachable. If this phone has unsent taps from before, carry on from those.
    if (!match) {
      const b = savedBackup();
      if (b) {
        match = b;
        resend(b);
      }
      // Redraw only when the screen would change, so the login form isn't wiped on every retry
      if (b || !wasLoaded || !hadError) render();
    }
    renderSave();
    return;
  }
  if (firstLoad) {
    firstLoad = false;
    const b = savedBackup();
    if (b && (!m || (b.rev ?? 0) > (m.rev ?? 0))) {
      match = b;
      resend(b);
      render();
      return;
    }
  }
  // Our own save coming back, or an older copy arriving late: never overwrite newer taps
  if (match && m && (m.rev ?? 0) <= (match.rev ?? 0)) {
    renderSave();
    return;
  }
  match = m;
  render();
});

onSaveState((s) => {
  saveState = s;
  renderSave();
});
