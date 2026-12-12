// The era lore on screen (core/lore.js has the rules): a card low in the view with what a person
// says or what a sight is, and small marks over the sights not yet read (and, close by, over the
// people not yet spoken to), so there is something to look for without a glowing beacon. The card
// matches the game's other cards (style.css: the dark glass, the brass rule); the marks are the
// notebook's own diamond, hollow, faint at a distance.
//
//   createLoreUI({ parent, touch }) -> {
//     show(card), hide(), shown, card,       card: {kind: 'sight'|'person', key, kicker, title?, text, source, certainty, more, isNew,
//                                                   noSource?, actions?: [{key, label, act}]}
//     marks(items, camera)                   items: [{key, kind, x, y, z, d}] (d: how far from the walker)
//     onClick, onAction(act)                 a tap on the card; a tap on one of its actions
//   }
//   loreCardHTML(card, {touch}) -> the card's markup (pure)
//
// In a mission (ui/mission.js makes the cards): `noSource` leaves out "How we know" (no person's
// card shows one then, a sneak's could not, so its absence is no tell), and `actions` are what the
// player may say back: X "that is not right" to a person, X "this does not belong" at a sight.
import * as THREE from 'three';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SURE = { medium: 'one reliable source', low: 'a careful guess: not confirmed' };
/** How far off a sight's mark shows, and a person's. */
export const MARK_FAR = { sight: 32, person: 11 };

const CSS = `
.lore-card { position: absolute; left: 50%; bottom: calc(13% + 44px); transform: translate(-50%, 10px); width: min(560px, 92vw); pointer-events: auto; cursor: pointer;
  --dim: rgba(18, 13, 9, 0.86);
  background: var(--dim); border: 1px solid var(--rule); border-radius: 4px; padding: 14px 22px 12px; text-align: left; opacity: 0; transition: opacity .25s, transform .25s;
  box-shadow: 0 10px 34px rgba(0,0,0,0.55), inset 0 0 0 4px rgba(0,0,0,0.22), inset 0 0 0 5px rgba(212,164,90,0.16); }
.lore-card[hidden] { display: none; }
.lore-card.on { opacity: 1; transform: translate(-50%, 0); }
.lore-card .k { font-variant: small-caps; letter-spacing: .12em; color: var(--brass); font-size: 13px; display: flex; justify-content: space-between; gap: 12px; }
.lore-card .k .new { font-variant: normal; letter-spacing: .02em; font-style: italic; opacity: .85; color: var(--paper); font-size: 12px; }
.lore-card h3 { margin: 2px 0 6px; font-weight: normal; font-size: 21px; color: var(--paper); letter-spacing: .02em; }
.lore-card .say { margin: 4px 0 6px; font-size: 16.5px; font-style: italic; line-height: 1.45; }
.lore-card .say::before { content: '\\201C'; color: var(--brass); margin-right: 1px; }
.lore-card .say::after { content: '\\201D'; color: var(--brass); margin-left: 1px; }
.lore-card .txt { margin: 0 0 8px; font-size: 15.5px; line-height: 1.5; }
.lore-card .how { font-size: 12.5px; opacity: .72; border-top: 1px solid rgba(212,164,90,0.25); padding-top: 6px; font-family: -apple-system, "Helvetica Neue", sans-serif; }
.lore-card .how i { font-style: normal; color: var(--brass); }
.lore-card .keys { margin-top: 6px; display: flex; justify-content: flex-end; align-items: center; gap: 14px; font-size: 12px; opacity: .7; font-family: -apple-system, "Helvetica Neue", sans-serif; }
.lore-card .keys .acts { margin-right: auto; opacity: 1; }
.lore-card .keys button.act { font: 12.5px -apple-system, "Helvetica Neue", sans-serif; color: var(--ink); background: rgba(255,240,210,.08); border: 1px solid var(--rule); border-radius: 3px; padding: 6px 12px; cursor: pointer; }
.lore-card.plain .keys { border-top: 1px solid rgba(212,164,90,0.25); padding-top: 6px; }
.lore-card .keys b { color: var(--brass); font-family: Menlo, monospace; font-size: 11.5px; font-weight: normal; }
.lore-marks { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.lore-mark { position: absolute; left: 0; top: 0; width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; border: 1.5px solid var(--brass); transform: rotate(45deg); opacity: 0; will-change: transform, opacity;
  box-shadow: 0 0 6px rgba(0,0,0,0.6), inset 0 0 3px rgba(0,0,0,0.4); }
.lore-mark.person { width: 6px; height: 6px; margin: -3px 0 0 -3px; border-width: 1.2px; border-radius: 50%; transform: none; }
.hud.bench .lore-marks, .hud.working .lore-marks { display: none; }
@media (max-height: 520px) { .lore-card { bottom: calc(13% + 30px); padding: 9px 14px 8px; } .lore-card .txt, .lore-card .say { font-size: 13.5px; } .lore-card h3 { font-size: 17px; } }
`;

const cap = (s) => { const t = String(s ?? ''); return t.charAt(0).toUpperCase() + t.slice(1); };

/** The card's markup. Pure: the mission's tests read it (a sneak's card and a local's are one shape). */
export function loreCardHTML(c, { touch = false } = {}) {
  const sure = SURE[c.certainty];
  const head = `<div class="k"><span>${esc(c.kicker)}</span>${c.isNew ? '<span class="new">noted</span>' : ''}</div>`;
  const body = c.kind === 'person' ? `<p class="say">${esc(c.text)}</p>` : `<h3>${esc(c.title)}</h3><p class="txt">${esc(c.text)}</p>`;
  const how = c.noSource ? '' : `<div class="how"><i>How we know:</i> ${esc(c.source)}${sure ? ` <span>(${esc(sure)})</span>` : ''}</div>`;
  const acts = (c.actions ?? []).map((a) => (touch
    ? `<button class="act" data-act="${esc(a.act)}">${esc(cap(a.label))}</button>`
    : `<span class="act" data-act="${esc(a.act)}"><b>${esc(a.key)}</b> ${esc(a.label)}</span>`)).join(' · ');
  const close = touch ? (c.more ? '<b>Use</b> go on · tap to close' : 'Tap or <b>Use</b> to close') : (c.more ? '<b>E</b> go on · <b>Esc</b> close' : '<b>E</b> or <b>Esc</b> close');
  return `${head}${body}${how}<div class="keys">${acts ? `<span class="acts">${acts}</span>` : ''}<span>${close}</span></div>`;
}

export function createLoreUI({ parent, hud = parent, touch = false } = {}) {
  if (!document.getElementById('lore-style')) {
    const st = document.createElement('style');
    st.id = 'lore-style'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  const card = document.createElement('div');
  card.className = 'lore-card'; card.hidden = true;
  card.setAttribute('role', 'dialog');
  parent.appendChild(card);
  const layer = document.createElement('div');
  layer.className = 'lore-marks';
  hud.prepend(layer);
  const pool = [];
  let shown = null, onClick = null, onAction = null;
  card.addEventListener('click', (e) => {
    e.stopPropagation();
    const act = e.target?.closest?.('[data-act]')?.dataset.act;
    if (act && onAction) onAction(act); else onClick?.();
  });

  function show(c) {
    shown = c;
    card.innerHTML = loreCardHTML(c, { touch });
    card.classList.toggle('plain', !!c.noSource);
    card.hidden = false;
    requestAnimationFrame(() => card.classList.add('on'));
  }
  function hide() {
    if (!shown) return;
    shown = null;
    card.classList.remove('on');
    card.hidden = true;
  }

  const V = new THREE.Vector3();
  /** Place the marks for this frame. */
  function marks(items, camera) {
    const W = innerWidth, H = innerHeight;
    let n = 0;
    for (const it of items) {
      V.set(it.x, it.y, it.z).project(camera);
      if (V.z > 1 || V.z < -1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.05) continue;
      const far = MARK_FAR[it.kind] ?? 30;
      const a = Math.max(0, Math.min(1, (far - it.d) / (far * 0.45))) * (it.kind === 'person' ? 0.55 : 0.75);
      if (a <= 0.02) continue;
      let el = pool[n];
      if (!el) { el = document.createElement('div'); layer.appendChild(el); pool.push(el); }
      el.className = `lore-mark ${it.kind}`;
      const x = (V.x * 0.5 + 0.5) * W, y = (-V.y * 0.5 + 0.5) * H;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)${it.kind === 'sight' ? ' rotate(45deg)' : ''}`;
      el.style.opacity = a.toFixed(2);
      n++;
    }
    for (let i = n; i < pool.length; i++) if (pool[i].style.opacity !== '0') pool[i].style.opacity = '0';
  }

  return {
    show, hide, marks,
    get shown() { return !!shown; },
    get card() { return shown; },
    set onClick(f) { onClick = f; },
    set onAction(f) { onAction = f; },
    element: card,
  };
}
