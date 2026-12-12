// The armoury, at the rack in headquarters: three tracks (the blaster, the scanner, the squad),
// three steps each, bought with commendations between missions. What a step does is said from the
// numbers the field itself uses (mission/upgrades.js upgradeStats), so the rack cannot promise
// what the fight does not give. There are 25 commendations at most against 27 to buy everything.
//
//   armouryModel(progress) -> { commendations, tracks: [{ id, name, what, level, max,
//       steps: [{level, cost, text, have}],     level 0 (as issued) and the three steps
//       next: {level, cost, text} | null,       the step after this one (null at the top)
//       offer: {level, cost} | null }] }        non-null only when it can be bought now
//   armouryKey(e, at) -> {handled, at, action: 'buy' | 'close' | null}
//   armouryHTML(model, at, {touch}) -> markup
//   createArmoury({parent, touch, onBuy, onClose}) -> { open(progress), close(), shown, at, key(e), dispose() }
//   onBuy(track)     the page's: it buys (mission/upgrades.js buy) and saves; the rack then reads
//                    the same progress again. It is asked only for a step that can be bought.
import { TRACKS, MAX, COST, canBuy, costOf, upgradeStats } from '../mission/upgrades.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const levelOf = (progress, track) => { const l = progress?.upgrades?.[track]; return Number.isInteger(l) ? Math.max(0, Math.min(MAX, l)) : 0; };
const only = (track, l) => upgradeStats({ [track]: l });
/** A squadmate's bolt is the plain blaster's stun times the squad's share (combat/squad.js). */
const PLAIN = upgradeStats({}).blaster.damage;

const TRACK = {
  blaster: {
    name: 'The stun blaster', what: 'Your own: how hard a bolt stuns, and how many a cell holds before it must recharge.',
    text: (l) => { const s = only('blaster', l).blaster; return `Stun ${s.damage} a bolt · ${s.mag} bolts to a cell`; },
  },
  scanner: {
    name: 'The scanner', what: 'The dial on your forearm: it glows at every thing that does not belong, and shows it in violet. A level is how far off it wakes.',
    text: (l) => { const s = only('scanner', l).scanner; return `Glows from ${s.range} m away`; },
  },
  squad: {
    name: 'The squad', what: 'Idris, Maren, Tobe, Kesi, Bram and Lorne: how much they can take, how hard their bolts stun, how fast one is back up.',
    text: (l) => { const s = only('squad', l).squad; return `Stamina ${s.hp} · their bolts stun ${Number((PLAIN * s.damageMult).toFixed(1))} · back on their feet in ${s.reviveTime} s`; },
  },
};

export function armouryModel(progress) {
  const commendations = Math.max(0, Math.floor(Number(progress?.commendations) || 0));
  const tracks = TRACKS.map((id) => {
    const level = levelOf(progress, id), T = TRACK[id];
    const steps = Array.from({ length: MAX + 1 }, (_, l) => ({ level: l, cost: l === 0 ? null : COST[l - 1], text: T.text(l), have: l <= level }));
    const cost = level >= MAX ? null : costOf({ upgrades: { [id]: level } }, id);
    const next = cost == null ? null : { level: level + 1, cost, text: steps[level + 1].text };
    const offer = next && canBuy({ commendations, upgrades: { [id]: level } }, id) ? { level: next.level, cost } : null;
    return { id, name: T.name, what: T.what, level, max: MAX, steps, next, offer };
  });
  return { commendations, tracks };
}

export function armouryKey(e, at) {
  const n = TRACKS.length, to = (i, action = null) => ({ handled: true, at: Math.max(0, Math.min(n - 1, i)), action });
  if (e.code === 'ArrowRight' || e.code === 'KeyD') return to(at + 1);
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') return to(at - 1);
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code ?? '');
  if (digit) return Number(digit[1]) <= n ? to(Number(digit[1]) - 1) : to(at);
  if (!e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.code === 'KeyE')) return to(at, 'buy');
  if (!e.repeat && e.code === 'Escape') return to(at, 'close');
  return to(at); // nothing else gets through while the rack is open
}

const medals = (n) => `${n} commendation${n === 1 ? '' : 's'}`;

export function armouryHTML(model, at, { touch = false } = {}) {
  const cols = model.tracks.map((t, i) => {
    const pips = Array.from({ length: t.max }, (_, k) => `<i class="${k < t.level ? 'on' : ''}"></i>`).join('');
    const steps = t.steps.map((s) => `<li class="${s.have ? 'have' : ''}${t.next?.level === s.level ? ' next' : ''}"><span class="lv">${s.level === 0 ? 'As issued' : `Level ${s.level}`}${s.cost != null && !s.have ? ` · ${medals(s.cost)}` : ''}</span>${esc(s.text)}</li>`).join('');
    const foot = t.offer ? `<button class="primary" data-buy="${t.id}">Buy level ${t.offer.level} · ${medals(t.offer.cost)}</button>`
      : t.next ? `<span class="cant">Level ${t.next.level} needs ${medals(t.next.cost)}</span>`
      : '<span class="cant top">At its best</span>';
    return `<div class="trk${i === at ? ' sel' : ''}" data-i="${i}"><h3>${esc(t.name)}</h3><div class="pips">${pips}</div><p class="what">${esc(t.what)}</p><ul>${steps}</ul><div class="buy">${foot}</div></div>`;
  }).join('');
  return `<div class="top"><span class="name">The Armoury</span><span class="held">Commendations held: <b>${model.commendations}</b></span></div>
    <div class="rack">${cols}</div>
    <div class="foot"><span>A mission healed for the first time earns two commendations and its stars; a better replay earns the stars it adds. Nothing here hurts anyone: a bolt stuns, and a stunned Collector is sent back to their own time.</span>
      <span>${touch ? '' : '← → choose · Enter buy · Esc close '}<button data-act="close">Close</button></span></div>`;
}

const CSS = `
.arm { position: fixed; inset: 0; z-index: 9; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 14px; pointer-events: auto;
  background: radial-gradient(ellipse at center, rgba(8,12,18,.55), rgba(4,6,10,.9)); opacity: 0; transition: opacity .3s; color: var(--ink); }
.arm.on { opacity: 1; }
.arm[hidden] { display: none; }
.arm .top { width: min(1000px, 100%); display: flex; align-items: baseline; justify-content: space-between; padding: 0 6px; }
.arm .top .name { font-variant: small-caps; letter-spacing: .16em; color: var(--brass); font-size: 21px; }
.arm .held { font-size: 15px; } .arm .held b { font-weight: normal; font-size: 24px; color: #e9c46a; margin-left: 4px; }
.arm .rack { width: min(1000px, 100%); min-height: 0; flex: 0 1 auto; display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; overflow-y: auto; }
.arm .trk { display: flex; flex-direction: column; padding: 16px 18px 14px; border-radius: 5px; text-align: left; background: linear-gradient(180deg, rgba(38,42,50,.95), rgba(22,25,31,.95));
  box-shadow: inset 0 0 0 1px rgba(160,170,185,.25); cursor: pointer; }
.arm .trk.sel { box-shadow: inset 0 0 0 2px var(--brass), 0 10px 36px rgba(0,0,0,.6); }
.arm h3 { margin: 0; font-weight: normal; font-size: 21px; color: #fff3da; }
.arm .pips { display: flex; gap: 5px; margin: 8px 0 8px; }
.arm .pips i { width: 30px; height: 7px; border-radius: 2px; background: rgba(160,170,185,.22); }
.arm .pips i.on { background: var(--cyan); box-shadow: 0 0 8px rgba(96,216,255,.6); }
.arm .what { margin: 0 0 10px; font-size: 13.5px; line-height: 1.45; opacity: .8; min-height: 3.9em; }
.arm ul { list-style: none; margin: 0; padding: 0; flex: 1; }
.arm li { margin: 0 0 8px; padding: 6px 9px; border-left: 2px solid rgba(160,170,185,.25); font-size: 13.5px; line-height: 1.4; opacity: .55; }
.arm li .lv { display: block; font: 10.5px -apple-system, "Helvetica Neue", sans-serif; text-transform: uppercase; letter-spacing: .12em; opacity: .8; }
.arm li.have { opacity: 1; border-left-color: var(--cyan); }
.arm li.next { opacity: .9; border-left-color: var(--brass); background: rgba(212,164,90,.08); }
.arm .buy { margin-top: 8px; min-height: 40px; display: flex; align-items: center; }
.arm button { font: 15px/1 Georgia, serif; color: var(--ink); background: rgba(255,240,210,.06); border: 1px solid var(--rule); border-radius: 3px; padding: 10px 14px; cursor: pointer; letter-spacing: .03em; }
.arm button.primary { background: var(--brass); color: #1e1408; border-color: var(--brass); width: 100%; }
.arm .cant { font: 12.5px -apple-system, "Helvetica Neue", sans-serif; opacity: .65; } .arm .cant.top { color: var(--cyan); opacity: .9; }
.arm .foot { width: min(1000px, 100%); display: flex; justify-content: space-between; align-items: center; gap: 14px; padding: 0 6px; font: 12px/1.4 -apple-system, "Helvetica Neue", sans-serif; opacity: .8; text-align: left; }
.arm .foot span:last-child { white-space: nowrap; }
@media (max-width: 720px) { .arm .rack { grid-template-columns: 1fr; } .arm .what { min-height: 0; } }
@media (max-height: 520px) { .arm { padding: 5px; gap: 5px; justify-content: flex-start; } .arm .top .name { font-size: 15px; } .arm .held b { font-size: 17px; } .arm .trk { padding: 8px 12px; } .arm h3 { font-size: 16px; } .arm .what { display: none; } .arm li { margin-bottom: 4px; padding: 3px 8px; font-size: 12px; } .arm .buy { min-height: 30px; margin-top: 4px; } .arm button { padding: 7px 12px; font-size: 13px; } .arm .foot span:first-child { display: none; } }
`;

export function createArmoury({ parent = document.body, touch = false, onBuy = () => {}, onClose = () => {} } = {}) {
  if (!document.getElementById('armoury-style')) {
    const st = document.createElement('style');
    st.id = 'armoury-style'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'arm'; root.hidden = true;
  root.setAttribute?.('role', 'dialog');
  parent.appendChild(root);
  let progress = null, model = armouryModel(null), at = 0, shown = false;

  const render = () => { model = armouryModel(progress); root.innerHTML = armouryHTML(model, at, { touch }); };
  function turn(i) { const k = Math.max(0, Math.min(TRACKS.length - 1, i)); if (k !== at) { at = k; render(); } }
  function close() { shown = false; root.classList.remove('on'); root.hidden = true; }
  function leave() { close(); onClose(); }
  /** Ask the page to buy the next step of a track, if it can be bought; then read the save again. */
  function ask(track) {
    const t = armouryModel(progress).tracks.find((q) => q.id === track);
    if (!t?.offer) return;
    onBuy(track);
    render();
  }
  root.addEventListener?.('click', (e) => {
    e.stopPropagation();
    const t = e.target?.closest?.('[data-buy], [data-act], [data-i]');
    if (!t) return;
    if (t.dataset.buy) ask(t.dataset.buy);
    else if (t.dataset.act === 'close') leave();
    else turn(Number(t.dataset.i));
  });

  return {
    open(p) {
      progress = p;
      render();
      root.hidden = false; shown = true;
      (globalThis.requestAnimationFrame ?? ((f) => f()))(() => root.classList.add('on'));
    },
    close,
    key(e) {
      if (!shown) return false;
      const k = armouryKey(e, at);
      turn(k.at);
      if (k.action === 'close') leave(); else if (k.action === 'buy') ask(TRACKS[at]);
      e.preventDefault?.();
      return k.handled;
    },
    get shown() { return shown; },
    get at() { return at; },
    get el() { return root; },
    dispose() { root.remove?.(); },
  };
}
