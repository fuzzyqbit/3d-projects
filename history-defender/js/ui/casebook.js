// The casebook: an open book, one spread a mission. On the left the true story of the moment saved,
// how we know it, and what the Collectors told the player there (each false line struck through
// beside the truth and its source); on the right what did not belong and why, what would have been
// lost, and the best score. A mission not yet healed shows its title and that it is open, and
// nothing more, but for the corrections owed from a world left with a slip heard.
//
//   createCasebookUI({parent, touch, onClose}) -> {
//     open(pages, at?)       pages: mission/casebook.js casebookPages(); at: a mission id or an index
//                            (default: the latest spread with something written on it)
//     close(), shown, at     close() calls nothing; Esc, Tab or the cross call onClose after closing
//     key(e) -> handled      the page gives it keys while `shown`
//     dispose()
//   }
//   spreadView(page) -> view      pure: what a spread shows
//   spreadHTML(view, {touch})     pure: its markup
//   casebookKey(e, n, at) -> {handled, at, action: 'close' | null}
//   startAt(pages, at) -> index
//
// NOTHING FALSE LEFT STANDING: a slip is drawn only by ui/mission.js's toldHTML, struck through,
// with its truth and source in the same item; a correction that comes without them is not drawn.
import { told, toldHTML, missesView, missesHTML, clock, stars } from './mission.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function spreadView(page) {
  const head = { id: page.id, n: page.n, state: page.state, heading: `Case ${page.n}`, title: page.title ?? null };
  if (page.state !== 'healed') {
    return {
      ...head,
      status: page.state === 'open' ? 'Open. This page is written when history there is put right.' : 'Not yet opened.',
      told: told(page.corrections),
    };
  }
  return {
    ...head, when: page.when ?? '',
    story: page.story ?? '', sources: [...(page.sources ?? [])],
    anomalies: (page.anomalies ?? []).map((a) => ({ title: a.title, why: a.why, source: a.source, ...(a.home ? { home: a.home } : {}) })),
    told: told(page.corrections),
    // the last page (the Vault): what was taken and where it went back to, the wrong choices put right, a closing word
    returns: !!page.returns, misses: missesView(page.misses), closing: page.closing ?? null,
    lost: page.lost ? { title: page.lost.title, text: page.lost.text, source: page.lost.source } : null,
    best: page.best ? { score: `${page.best.score}`, stars: stars(page.best.stars), time: clock(page.best.time) } : null,
  };
}

const how = (source) => (source ? `<div class="how"><i>How we know:</i> ${esc(source)}</div>` : '');

export function spreadHTML(v) {
  const head = `<div class="case">${esc(v.heading)}${v.when ? ` · ${esc(v.when)}` : ''}</div>`;
  if (v.state !== 'healed') {
    const left = `${head}${v.title ? `<h2>${esc(v.title)}</h2>` : ''}<p class="status">${esc(v.status)}</p>`;
    const right = v.told.length
      ? `<h4>What they told you</h4><p class="lede">You left before history there was put right. One thing you heard was not true.</p>${toldHTML(v.told)}`
      : '<div class="blank">❦</div>';
    return `<div class="pg left">${left}</div><div class="pg right">${right}</div>`;
  }
  const left = `${head}<h2>${esc(v.title)}</h2>
    <h4>${v.returns ? 'What happened' : 'The true story'}</h4><p class="story">${esc(v.story)}</p>
    ${v.returns ? '' : `<div class="how"><i>How we know:</i><ul class="src">${v.sources.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>`}
    ${v.told.length ? `<h4>${v.returns ? 'What their labels said' : 'What they told you'}</h4>${toldHTML(v.told)}` : ''}
    ${v.misses?.length ? `<h4>Where you chose wrong</h4>${missesHTML(v.misses)}` : ''}`;
  const right = `<h4>${v.returns ? 'What was taken, and where it went back to' : 'What did not belong'}</h4>
    <ul class="odd">${v.anomalies.map((a) => `<li><b>${esc(a.title)}</b>${a.home ? `<p class="home">${esc(a.home)}</p>` : ''}<p>${esc(a.why)}</p>${how(a.source)}</li>`).join('')}</ul>
    ${v.lost ? `<h4>${v.returns ? 'What the Vault held' : 'What would have been lost'}</h4><div class="lost"><b>${esc(v.lost.title)}</b><p>${esc(v.lost.text)}</p>${how(v.lost.source)}</div>` : ''}
    ${v.best ? `<div class="best"><span class="stars">${v.best.stars}</span><span>Best: <b>${esc(v.best.score)}</b> in ${esc(v.best.time)}</span></div>` : ''}
    ${v.closing ? `<div class="closing">${esc(v.closing)}</div>` : ''}`;
  return `<div class="pg left">${left}</div><div class="pg right">${right}</div>`;
}

/** Where the book opens: the mission asked for (an id or an index), else the latest spread with writing on it. */
export function startAt(pages, at) {
  const n = pages?.length ?? 0;
  if (!n) return 0;
  if (Number.isInteger(at)) return Math.max(0, Math.min(n - 1, at));
  const i = typeof at === 'string' ? pages.findIndex((p) => p.id === at) : -1;
  if (i >= 0) return i;
  for (let k = n - 1; k >= 0; k--) if (pages[k].state === 'healed' || pages[k].corrections?.length) return k;
  return 0;
}

/** What a key does in the book. A held key turns pages but never shuts it (Tab held from opening it). */
export function casebookKey(e, n, at) {
  const to = (i) => ({ handled: true, at: Math.max(0, Math.min(n - 1, i)), action: null });
  if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'PageDown') return to(at + 1);
  if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'PageUp') return to(at - 1);
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code ?? '');
  if (digit) return Number(digit[1]) <= n ? to(Number(digit[1]) - 1) : to(at);
  if (!e.repeat && (e.code === 'Escape' || e.code === 'Tab')) return { handled: true, at, action: 'close' };
  return to(at); // nothing else gets through while the book is open
}

const CSS = `
.cbk { position: fixed; inset: 0; z-index: 9; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 12px; pointer-events: auto;
  background: radial-gradient(ellipse at center, rgba(10,7,4,.5), rgba(6,4,2,.86)); opacity: 0; transition: opacity .3s; }
.cbk.on { opacity: 1; }
/* Opened over the debrief, the book hides the debrief's card (its heading and its buttons showed above and below the book). */
.mis-modal:has(~ .cbk.on) .mis-card { visibility: hidden; }
.cbk[hidden] { display: none; }
.cbk .tabs { display: flex; gap: 6px; align-items: flex-end; width: min(1040px, 100%); padding: 0 26px; }
.cbk .tabs .name { margin-right: auto; font-variant: small-caps; letter-spacing: .16em; color: var(--brass); font-size: 19px; }
.cbk .tab { font: 14px Georgia, serif; min-width: 40px; padding: 6px 10px 5px; border: 1px solid rgba(212,164,90,.4); border-bottom: none; border-radius: 4px 4px 0 0; background: rgba(40,28,16,.9); color: var(--ink); cursor: pointer; opacity: .75; }
.cbk .tab.locked { opacity: .35; }
.cbk .tab.healed { color: #f0cf8a; }
.cbk .tab.open::after { content: ''; display: inline-block; width: 6px; height: 6px; margin-left: 6px; border-radius: 50%; background: var(--red); vertical-align: middle; }
.cbk .tab.sel { background: #e6d8b8; color: #2a1d10; opacity: 1; border-color: #e6d8b8; }
.cbk .book { position: relative; width: min(1040px, 100%); flex: 0 1 620px; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; border-radius: 5px;
  background: #3a2714; padding: 7px; box-shadow: 0 18px 60px rgba(0,0,0,.7), inset 0 0 0 1px rgba(212,164,90,.35); color: #2a1d10; }
.cbk .pg { min-height: 0; overflow-y: auto; padding: 24px 30px 22px; font-size: 14.5px; line-height: 1.5; text-align: left; touch-action: pan-y;
  -webkit-user-select: text; user-select: text; }
.cbk .pg.left { background: linear-gradient(90deg, #eadcbc 0%, #e9dbba 86%, #d3c19a 100%); border-radius: 3px 0 0 3px; }
.cbk .pg.right { background: linear-gradient(90deg, #cdbb93 0%, #e7d9b8 12%, #eadcbc 100%); border-radius: 0 3px 3px 0; }
.cbk .case { font: 11.5px -apple-system, "Helvetica Neue", sans-serif; text-transform: uppercase; letter-spacing: .12em; color: #7a5a2c; }
.cbk h2 { margin: 3px 0 8px; font-weight: normal; font-size: 26px; line-height: 1.2; color: #24170b; }
.cbk h4 { margin: 16px 0 6px; font-weight: normal; font-variant: small-caps; letter-spacing: .12em; font-size: 14.5px; color: #7a4e18; border-bottom: 1px solid rgba(122,78,24,.35); padding-bottom: 2px; }
.cbk .pg > h4:first-child { margin-top: 0; }
.cbk p { margin: 2px 0 5px; }
.cbk .story { font-size: 15.5px; }
.cbk .status, .cbk .lede { font-style: italic; opacity: .8; }
.cbk .blank { height: 100%; display: flex; align-items: center; justify-content: center; font-size: 34px; color: rgba(122,78,24,.3); }
.cbk ul { list-style: none; margin: 0; padding: 0; }
.cbk .odd li, .cbk .told li { margin: 0 0 12px; }
.cbk .odd b, .cbk .lost b { font-weight: normal; font-size: 16px; color: #24170b; }
.cbk .home { font-style: italic; color: #5a3c12; }
.cbk .closing { margin: 18px 6px 4px; padding-top: 12px; border-top: 1px solid rgba(122,78,24,.35); font-style: italic; font-size: 16px; line-height: 1.5; text-align: center; color: #3a2710; }
.cbk .how { font: 12px/1.4 -apple-system, "Helvetica Neue", sans-serif; color: #5b4526; margin-top: 3px; }
.cbk .how i { font-style: normal; color: #8a5a1a; }
.cbk .src { margin-top: 2px; }
.cbk .src li { margin: 0 0 3px; padding-left: 12px; text-indent: -12px; }
.cbk .src li::before { content: '· '; color: #8a5a1a; }
.cbk .who, .cbk .note { font: 12px -apple-system, "Helvetica Neue", sans-serif; color: #6b5433; }
.cbk .said { font-style: italic; color: #6b5a44; }
.cbk .said::before { content: '\\201C'; } .cbk .said::after { content: '\\201D'; }
.cbk s { text-decoration: line-through; text-decoration-color: #b3261e; text-decoration-thickness: 1.5px; }
.cbk .truth { color: #24170b; }
.cbk .best { margin-top: 16px; padding-top: 10px; border-top: 1px solid rgba(122,78,24,.35); display: flex; align-items: baseline; gap: 14px; font-size: 14px; }
.cbk .best .stars { font-size: 24px; letter-spacing: .08em; color: #a8741c; }
.cbk .best b { font-weight: normal; font-size: 18px; }
.cbk .foot { width: min(1040px, 100%); display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 0 8px; font: 12px -apple-system, "Helvetica Neue", sans-serif; color: var(--ink); opacity: .75; }
.cbk .foot button { font: 14px Georgia, serif; color: var(--ink); background: rgba(255,240,210,.06); border: 1px solid var(--rule); border-radius: 3px; padding: 6px 14px; cursor: pointer; }
.cbk .foot button:disabled { opacity: .3; cursor: default; }
@media (max-width: 720px) { .cbk .book { grid-template-columns: 1fr; overflow-y: auto; } .cbk .pg { overflow: visible; border-radius: 3px !important; } }
@media (max-height: 520px) { .cbk { padding: 4px; gap: 3px; } .cbk .tabs .name { font-size: 15px; } .cbk .tab { padding: 3px 9px; font-size: 12.5px; } .cbk .pg { padding: 12px 18px; font-size: 13px; } .cbk h2 { font-size: 19px; } .cbk .story { font-size: 13.5px; } .cbk .book { flex-basis: 100%; } }
`;

export function createCasebookUI({ parent = document.body, touch = false, onClose = () => {} } = {}) {
  if (!document.getElementById('casebook-style')) {
    const st = document.createElement('style');
    st.id = 'casebook-style'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'cbk'; root.hidden = true;
  root.setAttribute('role', 'dialog');
  parent.appendChild(root);
  let pages = [], at = 0, shown = false;

  function render() {
    const tabs = pages.map((p, i) => `<button class="tab ${p.state}${i === at ? ' sel' : ''}" data-i="${i}" title="${esc(p.title ?? `Case ${p.n}`)}">${p.n}${p.state === 'healed' ? ' ✓' : ''}</button>`).join('');
    root.innerHTML = `<div class="tabs"><span class="name">The Casebook</span>${tabs}</div>
      <div class="book">${pages[at] ? spreadHTML(spreadView(pages[at])) : ''}</div>
      <div class="foot"><button data-go="-1"${at <= 0 ? ' disabled' : ''}>‹ Earlier</button><span>${touch ? '' : '← → turn the page · Esc close'}</span>
        <span><button data-go="1"${at >= pages.length - 1 ? ' disabled' : ''}>Later ›</button> <button data-go="x">Close</button></span></div>`;
  }
  function turn(i) { const k = Math.max(0, Math.min(pages.length - 1, i)); if (k !== at) { at = k; render(); } }
  function close() { shown = false; root.classList.remove('on'); root.hidden = true; }
  function leave() { close(); onClose(); }
  root.addEventListener('click', (e) => {
    e.stopPropagation();
    const t = e.target?.closest?.('[data-i], [data-go]');
    if (!t) return;
    if (t.dataset.i != null) turn(Number(t.dataset.i));
    else if (t.dataset.go === 'x') leave();
    else turn(at + Number(t.dataset.go));
  });

  return {
    open(list, where) {
      pages = [...(list ?? [])];
      at = startAt(pages, where);
      render();
      root.hidden = false; shown = true;
      requestAnimationFrame(() => root.classList.add('on'));
    },
    close,
    key(e) {
      if (!shown) return false;
      const k = casebookKey(e, pages.length, at);
      turn(k.at);
      if (k.action === 'close') leave();
      e.preventDefault?.();
      return k.handled;
    },
    get shown() { return shown; },
    get at() { return at; },
    get el() { return root; },
    dispose() { root.remove(); },
  };
}
