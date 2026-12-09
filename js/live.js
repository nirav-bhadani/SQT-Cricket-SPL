// Viewer page: listens to the match and redraws on every change.
import { watchMatch, isLocal } from './store.js';
import { compute, oversText } from './engine.js';
import { liveHTML, scorecardHTML, teamsHTML, ago } from './view.js';
import { seedMatch } from './seed.js';

const $view = document.getElementById('view');
const $status = document.getElementById('status');
const $tabs = document.getElementById('tabs');

let match = null; // null = scorer hasn't set up yet, undefined = error
let info = {};
let tab = ['live', 'card', 'teams'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'live';

if (isLocal) {
  document.getElementById('local').innerHTML =
    '<div class="local-banner">Local test mode: scores only update on this browser</div>';
}

$tabs.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  tab = b.dataset.tab;
  history.replaceState(null, '', `#${tab}`);
  render();
  window.scrollTo({ top: 0 });
});

function setStatus(cls, text) {
  $status.innerHTML = `<i class="dot ${cls}"></i><span>${text}</span>`;
}

function renderStatus(m, st) {
  if (info.error) return setStatus('warn', 'Can’t connect');
  if (info.offline) return setStatus('warn', 'Reconnecting…');
  if (st.needs === 'finished') return setStatus('', 'Final');
  if (!st.cur) return setStatus('', st.toss ? 'Starting soon' : 'Not started');
  if (st.cur.done) return setStatus('warn', 'Break');
  return setStatus('live', `LIVE · ${ago(m.updatedAt)}`);
}

function render() {
  for (const b of $tabs.querySelectorAll('button')) b.classList.toggle('on', b.dataset.tab === tab);
  if (match === undefined && !info.error) return;
  const m = match || seedMatch();
  const st = compute(m);
  $view.innerHTML = tab === 'card' ? scorecardHTML(m, st) : tab === 'teams' ? teamsHTML(m) : liveHTML(m, st);
  if (info.error) {
    $view.insertAdjacentHTML('afterbegin', '<p class="result result-break">Can’t reach the score server. Check your internet and refresh.</p>');
  }
  renderStatus(m, st);
  const inn = st.cur;
  document.title = inn
    ? `${m.teams[inn.bat].short} ${inn.runs}/${inn.wkts} (${oversText(inn.balls)}) · SPL Live`
    : 'SPL Live · Softqube Premier League';
}

watchMatch((m, i) => {
  info = i || {};
  if (m !== undefined) match = m;
  render();
});

// Keep "updated Xs ago" fresh
setInterval(() => {
  if (match) renderStatus(match, compute(match));
}, 10000);
