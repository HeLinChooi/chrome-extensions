/**
 * The side panel. It shows the open problem, starts and stops an interview
 * on the local server, sends the server each code snapshot, and shows what
 * the interviewer says and what Whisper heard.
 */

import { statusText } from '../lib/status-text.js';

const SERVER = 'http://127.0.0.1:8737';

const titleEl = document.getElementById('title');
const metaEl = document.getElementById('meta');
const startEl = document.getElementById('start');
const stopEl = document.getElementById('stop');
const turnEl = document.getElementById('turn');
const shortcutEl = document.getElementById('shortcut');
const statusEl = document.getElementById('status');
const conversationEl = document.getElementById('conversation');
const thinkingEl = document.getElementById('thinking');
const codeEl = document.getElementById('code');
const modeEl = document.getElementById('mode');

/** The interruption switch, remembered between sessions. */
function currentMode() {
  return modeEl.querySelector('input:checked').value;
}
try {
  const saved = localStorage.getItem('mode');
  const input = saved && modeEl.querySelector(`input[value="${saved === 'interviewer' ? 'interviewer' : 'button'}"]`);
  if (input) input.checked = true;
} catch {
  // Storage unavailable: keep the default, "Only when I press Your turn".
}
modeEl.addEventListener('change', () => {
  try {
    localStorage.setItem('mode', currentMode());
  } catch {
    // Not remembered; it still applies to this interview.
  }
  if (serverStatus.state !== 'stopped') post('/mode', { mode: currentMode() }).catch(() => {});
});

/** The tab the panel is showing; snapshots from other tabs are ignored. */
let tabId = null;
let snapshot = null;
/** The last status from the server. It names the problem when an interview is running. */
let serverStatus = { state: 'stopped' };

function show(next) {
  snapshot = next;
  titleEl.textContent = next ? next.title : 'Open a LeetCode problem.';
  metaEl.textContent = next ? next.language : '';
  codeEl.textContent = next ? next.code : '';
  setStatus(serverStatus);
  if (serverStatus.state !== 'stopped' && next) post('/snapshot', next).catch(() => {});
}

async function refresh() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id ?? null;
  // Fails on tabs without the content script, such as any page that is not a LeetCode problem.
  const next = tabId === null ? null : await chrome.tabs.sendMessage(tabId, { type: 'get-snapshot' }).catch(() => null);
  show(next);
}

async function post(path, body) {
  const response = await fetch(SERVER + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.error ?? `server returned ${response.status}`);
  }
  return response.status === 204 ? null : response.json();
}

function clock(ms) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function addLine(kind, atMs, text) {
  const item = document.createElement('li');
  item.className = kind;
  const time = document.createElement('time');
  time.textContent = atMs === null ? '' : clock(atMs);
  const body = document.createElement('span');
  body.textContent = text;
  item.append(time, body);
  conversationEl.append(item);
  (thinkingEl.hidden ? item : thinkingEl).scrollIntoView({ block: 'end' });
}

function setStatus(next) {
  serverStatus = next;
  const running = next.state !== 'stopped';
  startEl.hidden = running;
  stopEl.hidden = !running;
  // Only on the tab whose problem is being interviewed.
  turnEl.hidden = !running || next.slug !== snapshot?.slug;
  startEl.disabled = !snapshot || running;
  statusEl.textContent = statusText(next, snapshot?.slug ?? null);
  // At the end of the conversation, where Coin is reading, not at the top.
  thinkingEl.hidden = next.state !== 'thinking';
  if (!thinkingEl.hidden) thinkingEl.scrollIntoView({ block: 'end' });
}

function connect() {
  const events = new EventSource(`${SERVER}/events`);
  events.addEventListener('status', (event) => setStatus(JSON.parse(event.data)));
  events.addEventListener('heard', (event) => {
    const { atMs, text } = JSON.parse(event.data);
    addLine('heard', atMs, text);
  });
  events.addEventListener('interviewer', (event) => {
    const { atMs, text, hintLevel } = JSON.parse(event.data);
    addLine('interviewer', atMs, hintLevel > 0 ? `${text} (hint ${hintLevel})` : text);
  });
  events.addEventListener('turn', (event) => {
    addLine('note', JSON.parse(event.data).atMs, 'You handed the turn to the interviewer.');
  });
  events.addEventListener('stage', (event) => {
    metaEl.textContent = `${snapshot?.language ?? ''} · stage: ${JSON.parse(event.data).stage}`;
  });
  events.addEventListener('error', (event) => {
    if (event.data) addLine('error', null, JSON.parse(event.data).message);
  });
  // EventSource reconnects by itself; this only says why nothing is happening.
  events.onerror = () => {
    if (events.readyState !== EventSource.OPEN) statusEl.textContent = 'Server not running. In a terminal, type: interview';
  };
}

startEl.addEventListener('click', async () => {
  conversationEl.replaceChildren();
  startEl.disabled = true;
  try {
    await post('/start', { ...snapshot, mode: currentMode() });
  } catch (error) {
    addLine('error', null, `Could not start: ${error.message}`);
    startEl.disabled = false;
  }
});

turnEl.addEventListener('click', () => {
  post('/turn').catch((error) => addLine('error', null, `Could not hand over the turn: ${error.message}`));
});

// Show the shortcut Chrome really assigned; it can be changed at chrome://extensions/shortcuts.
chrome.commands.getAll().then((commands) => {
  const key = commands.find((command) => command.name === 'your-turn')?.shortcut;
  shortcutEl.textContent = key || 'no shortcut set';
});

stopEl.addEventListener('click', async () => {
  try {
    const { scorecard, checks } = await post('/stop');
    const mark = { pass: '✓', partial: '½', missed: '✗', check: '?' };
    for (const check of checks ?? []) addLine('check', null, `${mark[check.result]} ${check.name}: ${check.detail}`);
    if (scorecard) addLine('note', null, `Scorecard saved to ${scorecard}`);
  } catch (error) {
    addLine('error', null, `Could not stop: ${error.message}`);
  }
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === 'snapshot' && sender.tab?.id === tabId) show(message.snapshot);
});
chrome.tabs.onActivated.addListener(refresh);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === tabId && change.status === 'complete') refresh();
});

refresh();
connect();
