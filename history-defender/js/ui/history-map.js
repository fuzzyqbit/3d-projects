// The map of history, read at the great table in headquarters: a river of time with a station a
// mission. A station is dark until the Collectors strike there, red while they are there, gold
// once its moment is healed. Choosing one shows its brief, its state and the best score; a mission
// in hand can be begun or carried on, a healed one replayed. Also which portals stand open.
//
//   portalOpen(progress, id) -> boolean        pure: a mission's portal is open unless it is locked
//   portalStates(progress) -> {[id]: state}    pure: what render/hq.js setPortals takes
//   PLACES                                     what the five worlds are called, here and over their portals
//   mapStations(progress, missions?) -> [{id, n, state, place, when, title, brief, status, best, action}]
//       action: {kind: 'go' | 'replay', label, replay} | null   (null: locked, or a mission not written)
//   mapKey(e, n, at) -> {handled, at, action: 'choose' | 'close' | null}
//   mapHTML(stations, at, {touch}) -> markup
//   createHistoryMap({parent, touch, onChoose, onClose, missions?}) -> {
//     open(progress, at?)    at: a mission id or an index (default: the first mission still to be done)
//     close(), shown, at     close() calls nothing; Esc or the Close button call onClose after closing
//     key(e) -> handled      the page gives it keys while `shown`
//     dispose() }
//   onChoose(id, {replay})   the page's: it replays (core/save.js replay) or sends the player on
//
// A locked mission tells nothing of what is to come but where and when its world is. Nothing here
// is a fact about the past beyond a mission's own `when` and brief (checked with the record).
import { MISSIONS, MISSION_IDS, isMission } from '../missions/index.js';
import { ROOMS } from '../core/rooms.js';
import { clock, stars } from './mission.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const STATES = ['locked', 'open', 'active', 'healed'];
/**
 * What the five worlds are called on the map and over their portals: the design's own names for
 * them (the rooms keep the names they had as Inventors' Hall's workshops and laboratories).
 */
export const PLACES = Object.freeze({ nile: 'The Nile', smithy: 'The Bronze Age village', classical: 'The Roman harbour', lab1660: 'The 1660s street', steam: 'The Cornish mine', vault: 'The Vault' });
/** The sixth: not a place in the past. It is on no map until its mission opens (the mine healed, the Curator's rift traced). */
export const HIDDEN_UNTIL_OPEN = Object.freeze(['vault']);

function stateOf(progress, id) {
  if (!MISSION_IDS.includes(id)) return 'locked';
  const rec = progress?.missions?.[id];
  if (rec == null) return id === MISSION_IDS[0] ? 'open' : 'locked'; // as core/save.js missionRecord makes it
  return STATES.includes(rec.state) ? rec.state : 'locked';
}

/** A mission's portal can be walked through unless it is locked; and the sixth not once it is healed (the Vault is gone: only a replay, chosen at the map, opens it again). */
export const portalOpen = (progress, id) => { const st = stateOf(progress, id); return st !== 'locked' && !(st === 'healed' && HIDDEN_UNTIL_OPEN.includes(id)); };
/**
 * News of the sixth portal: it is open and nothing has been done beyond it yet (not walked into,
 * nothing sent home), so it has only just appeared in the wall. Headquarters says so once, since
 * the tear is behind whoever comes back in from the mine.
 */
export function tearNews(progress) {
  const id = HIDDEN_UNTIL_OPEN[0], rec = progress?.missions?.[id];
  return !!rec && rec.state === 'open' && !rec.best && !(rec.time > 0) && !(rec.found?.length > 0);
}
export const portalStates = (progress) => Object.fromEntries(MISSION_IDS.map((id) => [id, stateOf(progress, id)]));

/** The sixth's own words (it is not a moment of history, and once healed it is not there to walk in). */
const RIFT_STATUS = {
  open: 'The Collectors\' own base, traced from the Curator\'s last rift. Its portal is a tear in the wall, violet.',
  active: 'Your work here is not finished. The tear stands open.',
  healed: 'Gone: folded out of time, with nobody in it. The portal is gold.',
};
const STATUS = {
  locked: 'The Collectors have not struck here yet. Its portal is shut.',
  open: 'The Collectors are here. The portal is red.',
  active: 'Your work here is not finished. The portal is red.',
  healed: 'Healed. The portal is gold, and the world is open to walk in.',
};
const ACTION = {
  open: { kind: 'go', label: 'Begin this mission', replay: false },
  active: { kind: 'go', label: 'Carry on', replay: false },
  healed: { kind: 'replay', label: 'Replay', replay: true },
};

export function mapStations(progress, missions = MISSIONS) {
  return MISSION_IDS.filter((id) => !(HIDDEN_UNTIL_OPEN.includes(id) && stateOf(progress, id) === 'locked')).map((id, i) => {
    const def = missions?.[id] ?? null, room = ROOMS[id], whole = isMission(def);
    const state = stateOf(progress, id), known = whole && state !== 'locked', rift = HIDDEN_UNTIL_OPEN.includes(id);
    const best = progress?.missions?.[id]?.best ?? null;
    return {
      id, n: def?.n ?? i + 1, state, place: PLACES[id] ?? room?.name ?? id,
      when: (known && def.when) || room?.period || '',
      title: known ? def.title : null,
      brief: known ? def.brief : null,
      status: state !== 'locked' && !whole ? 'This world stands open to walk in.' : (rift && RIFT_STATUS[state]) || STATUS[state],
      ...(rift ? { rift: true } : {}),
      best: best ? { score: best.score, stars: best.stars, time: best.time } : null,
      action: known ? { ...ACTION[state] } : null,
    };
  });
}

export function mapKey(e, n, at) {
  const to = (i, action = null) => ({ handled: true, at: Math.max(0, Math.min(n - 1, i)), action });
  if (e.code === 'ArrowRight' || e.code === 'KeyD') return to(at + 1);
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') return to(at - 1);
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code ?? '');
  if (digit) return Number(digit[1]) <= n ? to(Number(digit[1]) - 1) : to(at);
  if (!e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.code === 'KeyE')) return to(at, 'choose');
  if (!e.repeat && e.code === 'Escape') return to(at, 'close');
  return to(at); // nothing else gets through while the map is open
}

// The river: one winding line across the table, the stations on it, oldest at the left.
const VB = { w: 1000, h: 200 };
const riverY = (x) => 100 + 46 * Math.sin((x / VB.w) * Math.PI * 2.6 + 0.6);
const stationX = (i, n) => 90 + (i * 700) / Math.max(1, n - 1);
/** Where the sixth stands: at the river's far end, beyond the two places not yet marked. */
const RIFT_X = 968;
const RIVER = (() => { let d = ''; for (let x = -20; x <= VB.w + 20; x += 10) d += `${x === -20 ? 'M' : 'L'}${x} ${riverY(x).toFixed(1)}`; return d; })();

export function mapHTML(stations, at, { touch = false } = {}) {
  const n = stations.length, s = stations[at] ?? null, past = stations.filter((t) => !t.rift).length;
  const pins = stations.map((t, i) => {
    const x = t.rift ? RIFT_X : stationX(i, past), y = riverY(x); // low on the river, a station's name goes above it
    return `<button class="stn ${t.state}${t.rift ? ' rift' : ''}${i === at ? ' sel' : ''}"${y > VB.h / 2 ? ' data-up="1"' : ''} data-i="${i}" style="left:${(x / VB.w * 100).toFixed(2)}%;top:${(y / VB.h * 100).toFixed(2)}%">` +
      `<span class="pin">${t.state === 'healed' ? '✓' : t.n}</span><span class="lbl">${esc(t.place)}</span><span class="yr">${esc(ROOMS[t.id]?.period ?? t.when)}</span></button>`;
  }).join('');
  // the two arches bricked up in the hall: the river runs on, and nothing is marked there yet
  const yet = [880, 950].map((x) => `<span class="yet" style="left:${x / 10}%;top:${(riverY(x) / VB.h * 100).toFixed(2)}%"></span>`).join('');
  let panel = '';
  if (s) {
    const best = s.best ? `<div class="best"><span class="stars">${stars(s.best.stars)}</span><span><b>${Math.round(s.best.score)}</b> points</span><span>in <b>${clock(s.best.time)}</b></span><span class="note">your best</span></div>` : '';
    const act = s.action ? `<button class="primary" data-act="choose">${esc(s.action.label)}</button>` : '';
    panel = `<div class="kick">Mission ${s.n} · <span class="${s.state}">${s.state === 'active' ? 'in hand' : s.state}</span></div>
      <h2>${esc(s.title ?? s.place)}</h2>
      <div class="when">${esc(s.title ? s.when : ROOMS[s.id]?.period ?? s.when)}</div>
      ${s.brief ? `<p class="brief">${esc(s.brief)}</p>` : ''}
      <p class="status">${esc(s.status)}</p>${best}
      <div class="buttons">${act}<button data-act="close">Close</button></div>`;
  }
  return `<div class="top"><span class="name">The Map of History</span><span class="sub">the river of time, and where the Collectors have struck</span></div>
    <div class="river"><svg viewBox="0 0 ${VB.w} ${VB.h}" preserveAspectRatio="none" aria-hidden="true"><path class="bed" d="${RIVER}"/><path class="run" d="${RIVER}"/></svg>${pins}${yet}
      <span class="end l">long ago</span><span class="end r">not yet</span></div>
    <div class="panel">${panel}</div>
    <div class="foot">${touch ? '' : '← → along the river · Enter choose · Esc close'}</div>`;
}

const CSS = `
.hmap { position: fixed; inset: 0; z-index: 9; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 14px; pointer-events: auto;
  background: radial-gradient(ellipse at center, rgba(8,12,18,.55), rgba(4,6,10,.9)); opacity: 0; transition: opacity .3s; color: var(--ink); }
.hmap.on { opacity: 1; }
.hmap[hidden] { display: none; }
.hmap .top { width: min(980px, 100%); display: flex; align-items: baseline; gap: 16px; padding: 0 6px; }
.hmap .top .name { font-variant: small-caps; letter-spacing: .16em; color: var(--brass); font-size: 21px; }
.hmap .top .sub { font-style: italic; opacity: .7; font-size: 14px; }
.hmap .river { position: relative; width: min(980px, 100%); height: clamp(150px, 30vh, 230px); flex: none; border-radius: 5px;
  background: linear-gradient(180deg, #232a33, #171c23); box-shadow: 0 14px 50px rgba(0,0,0,.7), inset 0 0 0 1px rgba(212,164,90,.4), inset 0 0 60px rgba(0,0,0,.5); }
.hmap svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.hmap path { fill: none; vector-effect: non-scaling-stroke; stroke-linecap: round; }
.hmap path.bed { stroke: rgba(110,170,230,.22); stroke-width: 26px; }
.hmap path.run { stroke: #a9d2f5; stroke-width: 2.5px; opacity: .9; }
.hmap .stn { position: absolute; transform: translate(-50%, -50%); background: none; border: none; padding: 0; margin: 0; cursor: pointer; color: var(--ink); font: 13px Georgia, serif; width: 0; height: 0; }
.hmap .stn .pin { position: absolute; left: -17px; top: -17px; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px;
  background: #2b3038; border: 2px solid #6b7480; color: #aab2bd; box-shadow: 0 2px 8px rgba(0,0,0,.6); }
.hmap .stn .lbl, .hmap .stn .yr { position: absolute; left: 50%; transform: translateX(-50%); white-space: nowrap; text-shadow: 0 1px 3px #000; }
.hmap .stn .lbl { top: 24px; font-size: 13.5px; }
.hmap .stn .yr { top: 42px; font: 11px -apple-system, "Helvetica Neue", sans-serif; opacity: .65; }
.hmap .stn[data-up] .lbl { top: auto; bottom: 38px; } .hmap .stn[data-up] .yr { top: auto; bottom: 23px; }
.hmap .stn.locked .lbl { opacity: .5; } .hmap .stn.locked .yr { opacity: .35; }
.hmap .stn.open .pin, .hmap .stn.active .pin { background: #5a160e; border-color: var(--red); color: #ffe1d8; animation: hmap-alarm 1.6s ease-in-out infinite; }
.hmap .stn.rift.open .pin, .hmap .stn.rift.active .pin { background: #2a1458; border-color: #9d7dff; color: #ece4ff; border-radius: 30% 60% 34% 58%; animation: hmap-rift 1.7s ease-in-out infinite; }
.hmap .stn.rift .lbl { left: auto; right: -18px; transform: none; } .hmap .stn.rift .yr { left: auto; right: -18px; transform: none; }
@keyframes hmap-rift { 0%, 100% { box-shadow: 0 0 6px rgba(143,91,255,.5); } 50% { box-shadow: 0 0 18px rgba(143,91,255,.95); } }
.hmap .stn.healed .pin { background: #5a4310; border-color: #e9c46a; color: #fff0c4; box-shadow: 0 0 14px rgba(233,196,106,.55); }
.hmap .stn.sel .pin { outline: 2px solid #fff6e0; outline-offset: 3px; }
@keyframes hmap-alarm { 0%, 100% { box-shadow: 0 0 6px rgba(255,90,58,.5); } 50% { box-shadow: 0 0 22px rgba(255,90,58,.95); } }
.hmap .yet { position: absolute; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%; border: 1.5px dashed rgba(170,178,189,.45); }
.hmap .end { position: absolute; top: 7px; font: 10.5px -apple-system, "Helvetica Neue", sans-serif; text-transform: uppercase; letter-spacing: .14em; opacity: .4; }
.hmap .end.l { left: 12px; } .hmap .end.r { right: 12px; }
.hmap .panel { width: min(980px, 100%); min-height: 190px; flex: 0 1 auto; overflow-y: auto; padding: 16px 24px 14px; border-radius: 5px; text-align: left;
  background: rgba(22,17,12,.92); box-shadow: inset 0 0 0 1px var(--rule); font-size: 15px; line-height: 1.5; }
.hmap .kick { font: 11.5px -apple-system, "Helvetica Neue", sans-serif; text-transform: uppercase; letter-spacing: .12em; opacity: .8; }
.hmap .kick .open, .hmap .kick .active { color: var(--red); } .hmap .kick .healed { color: #e9c46a; } .hmap .kick .locked { opacity: .6; }
.hmap h2 { margin: 2px 0 0; font-weight: normal; font-size: 26px; line-height: 1.2; color: #fff3da; }
.hmap .when { font-style: italic; opacity: .75; margin-bottom: 8px; }
.hmap p { margin: 4px 0; }
.hmap .status { opacity: .8; font-size: 14px; }
.hmap .best { display: flex; align-items: baseline; gap: 14px; margin-top: 8px; font-size: 14px; }
.hmap .best .stars { font-size: 22px; letter-spacing: .08em; color: #e9c46a; }
.hmap .best b { font-weight: normal; font-size: 17px; color: #fff3da; }
.hmap .best .note { font: 11.5px -apple-system, "Helvetica Neue", sans-serif; opacity: .6; }
.hmap .buttons { display: flex; gap: 10px; margin-top: 12px; }
.hmap button[data-act] { font: 16px/1 Georgia, serif; color: var(--ink); background: rgba(255,240,210,.06); border: 1px solid var(--rule); border-radius: 3px; padding: 10px 18px; cursor: pointer; letter-spacing: .04em; }
.hmap button.primary { background: var(--brass); color: #1e1408; border-color: var(--brass); }
.hmap .foot { font: 12px -apple-system, "Helvetica Neue", sans-serif; opacity: .65; min-height: 14px; }
@media (max-width: 720px) { .hmap .stn .yr { display: none; } .hmap .stn .lbl { font-size: 11px; max-width: 18vw; white-space: normal; text-align: center; line-height: 1.15; } .hmap .top .sub { display: none; } }
@media (max-height: 520px) { .hmap { padding: 5px; gap: 5px; justify-content: flex-start; } .hmap .river { height: 112px; } .hmap .top .name { font-size: 15px; } .hmap .panel { padding: 8px 14px; min-height: 0; font-size: 13px; } .hmap h2 { font-size: 19px; } .hmap .buttons { margin-top: 6px; } .hmap button[data-act] { padding: 7px 14px; font-size: 14px; } .hmap .foot { display: none; } }
`;

/** The index the map opens at: the mission asked for, or the first one still to be done, or the last. */
function startAt(stations, where) {
  if (Number.isInteger(where)) return Math.max(0, Math.min(stations.length - 1, where));
  const named = stations.findIndex((s) => s.id === where);
  if (named >= 0) return named;
  const todo = stations.findIndex((s) => s.state === 'open' || s.state === 'active');
  return todo >= 0 ? todo : Math.max(0, stations.map((s) => s.state).lastIndexOf('healed'));
}

export function createHistoryMap({ parent = document.body, touch = false, onChoose = () => {}, onClose = () => {}, missions = MISSIONS } = {}) {
  if (!document.getElementById('history-map-style')) {
    const st = document.createElement('style');
    st.id = 'history-map-style'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'hmap'; root.hidden = true;
  root.setAttribute?.('role', 'dialog');
  parent.appendChild(root);
  let stations = [], at = 0, shown = false;

  const render = () => { root.innerHTML = mapHTML(stations, at, { touch }); };
  function turn(i) { const k = Math.max(0, Math.min(stations.length - 1, i)); if (k !== at) { at = k; render(); } }
  function close() { shown = false; root.classList.remove('on'); root.hidden = true; }
  function leave() { close(); onClose(); }
  function choose() { const s = stations[at]; if (s?.action) onChoose(s.id, { replay: s.action.replay }); }
  root.addEventListener?.('click', (e) => {
    e.stopPropagation();
    const t = e.target?.closest?.('[data-i], [data-act]');
    if (!t) return;
    if (t.dataset.i != null) turn(Number(t.dataset.i));
    else if (t.dataset.act === 'close') leave();
    else choose();
  });

  return {
    open(progress, where) {
      stations = mapStations(progress, missions);
      at = startAt(stations, where);
      render();
      root.hidden = false; shown = true;
      (globalThis.requestAnimationFrame ?? ((f) => f()))(() => root.classList.add('on'));
    },
    close,
    key(e) {
      if (!shown) return false;
      const k = mapKey(e, stations.length, at);
      turn(k.at);
      if (k.action === 'close') leave(); else if (k.action === 'choose') choose();
      e.preventDefault?.();
      return k.handled;
    },
    get shown() { return shown; },
    get at() { return at; },
    get el() { return root; },
    dispose() { root.remove?.(); },
  };
}
