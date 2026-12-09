// Viewer page: listens to the match and redraws on every change.
import { watchMatch, isLocal } from './store.js';
import { compute, oversText } from './engine.js';
import { liveHTML, scorecardHTML, teamsHTML, ago, summaryText, animatePlates } from './view.js';
import { seedMatch } from './seed.js';

const $view = document.getElementById('view');
const $status = document.getElementById('status');
const $tabs = document.getElementById('tabs');
const $announce = document.getElementById('announce');

const TABS = ['live', 'card', 'teams'];
let match = null; // null = scorer hasn't set up yet
let info = {};
let lastSummary = null;
const plateMemory = new Map();

if (isLocal) {
  document.getElementById('local').innerHTML =
    '<div class="local-banner">Test mode: scores only update in this browser</div>';
}

const currentTab = () => (TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'live');

// Tabs are plain links (#live, #card, #teams), so the address always matches the tab on screen
window.addEventListener('hashchange', () => {
  render();
  window.scrollTo({ top: 0 });
});

function setStatus(cls, text) {
  $status.className = `status${cls === 'live' ? ' is-live' : ''}`;
  $status.innerHTML = `<i class="dot ${cls}"></i><span>${text}</span>`;
}

function renderStatus(m, st) {
  if (info.error) return setStatus('warn', 'Can’t connect');
  if (info.offline) return setStatus('warn', 'Reconnecting…');
  if (st.needs === 'finished') return setStatus('', 'Final');
  if (!st.cur) return setStatus('', st.toss ? 'Starting soon' : 'Not started');
  if (st.cur.done) return setStatus('warn', 'Break');
  return setStatus('live', 'Live');
}

function updatedLine(m, st) {
  return st.cur && st.needs !== 'finished' ? `<p class="updated" id="updated">Updated ${ago(m.updatedAt)}</p>` : '';
}

function render() {
  const tab = currentTab();
  for (const a of $tabs.querySelectorAll('a')) {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const m = match || seedMatch();
  const st = compute(m);
  let html;
  if (tab === 'card') html = scorecardHTML(m, st);
  else if (tab === 'teams') html = teamsHTML(m);
  else html = liveHTML(m, st) + updatedLine(m, st);
  if (info.error) {
    html = `<p class="ribbon ribbon-break">Can’t reach the score server. Check your internet connection, then refresh the page.</p>${html}`;
  }
  $view.innerHTML = html;
  if (tab === 'live') animatePlates($view, plateMemory);

  renderStatus(m, st);

  // One spoken update per score change, with context (not a bare number)
  const summary = summaryText(m, st);
  if (lastSummary !== null && summary !== lastSummary) $announce.textContent = summary;
  lastSummary = summary;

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

// Keep "Updated … ago" fresh without redrawing the page
setInterval(() => {
  const el = document.getElementById('updated');
  if (el && match) el.textContent = `Updated ${ago(match.updatedAt)}`;
}, 10000);
