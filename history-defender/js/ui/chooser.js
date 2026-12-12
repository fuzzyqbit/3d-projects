// The bench's chooser: what can be made at this bench, in the hall's brass and paper. Each guided
// piece is listed with who made it; a finished one carries a tick, a half-done one says where it
// was left. Arrow keys or the mouse choose, Enter or a click begins, Esc steps back.
//
//   createChooser({parent, onChoose(item), onClose()}) -> {show(menu), hide(), shown, key(e) -> handled}
//   menu: core/bench-flow.js benchMenu()

const CSS = `
.chz { position: fixed; right: max(18px, 4vw); top: 50%; transform: translateY(-50%); width: min(430px, calc(100vw - 36px)); max-height: calc(100vh - 36px);
  z-index: 8; pointer-events: auto; display: flex; flex-direction: column; color: #f1e8d8; font: 15px/1.4 Georgia, "Iowan Old Style", "Times New Roman", serif;
  background: linear-gradient(180deg, rgba(26,18,11,0.9), rgba(15,10,6,0.93)); border: 1px solid rgba(212,164,90,0.42); border-radius: 4px;
  box-shadow: 0 14px 44px rgba(0,0,0,0.6), inset 0 0 0 4px rgba(0,0,0,0.25), inset 0 0 0 5px rgba(212,164,90,0.16);
  opacity: 0; transition: opacity .28s, transform .28s; transform: translate(14px, -50%); }
.chz.on { opacity: 1; transform: translate(0, -50%); }
.chz[hidden] { display: none; }
.chz .head { padding: 18px 22px 10px; }
.chz .room { font-variant: small-caps; letter-spacing: .14em; color: #d4a45a; font-size: 20px; }
.chz .when { font-style: italic; opacity: .72; font-size: 13.5px; }
.chz .rule { height: 1px; margin: 10px 0 2px; background: linear-gradient(90deg, rgba(212,164,90,.6), transparent); }
.chz .ask { font-size: 13px; opacity: .7; margin-top: 8px; }
.chz ul { list-style: none; margin: 0; padding: 4px 10px 6px; overflow-y: auto; }
.chz li { display: grid; grid-template-columns: 22px 1fr; gap: 0 8px; padding: 9px 12px 9px 8px; border-radius: 3px; cursor: pointer; border: 1px solid transparent; }
.chz li:hover, .chz li.sel { background: rgba(255,240,210,.08); border-color: rgba(212,164,90,.32); }
.chz li .tick { grid-row: span 2; color: #d4a45a; font-size: 16px; line-height: 1.35; text-align: center; }
.chz li .name { font-size: 15.5px; }
.chz li.done .name { color: #e9dcc0; }
.chz li .by { font-size: 12.5px; font-style: italic; opacity: .66; }
.chz li .kept { font: 11.5px -apple-system, "Helvetica Neue", sans-serif; color: #f0c47a; letter-spacing: .02em; margin-left: 6px; font-style: normal; opacity: .95; }
.chz li.free { margin-top: 6px; border-top: 1px solid rgba(212,164,90,.18); border-radius: 0 0 3px 3px; }
.chz .foot { padding: 8px 22px 14px; font: 11.5px -apple-system, "Helvetica Neue", sans-serif; opacity: .55; display: flex; justify-content: space-between; gap: 10px; }
.chz .foot button { font: 12px Georgia, serif; color: #f1e8d8; background: rgba(255,240,210,.06); border: 1px solid rgba(212,164,90,.42); border-radius: 3px; padding: 5px 10px; cursor: pointer; }
@media (max-height: 520px) { .chz { right: 10px; width: min(380px, 52vw); font-size: 13px; } .chz .head { padding: 10px 14px 4px; } .chz li { padding: 6px 8px; } .chz .room { font-size: 16px; } }
`;

/**
 * What a key does in the chooser: {handled, sel, action: 'choose'|'close'|null}. A key's repeats
 * (E or Enter held down from stepping up to the bench) never choose; held arrows still move.
 */
export function chooserKey(e, n, sel) {
  if (e.code === 'ArrowDown' || e.code === 'KeyS') return { handled: true, sel: (sel + 1) % n, action: null };
  if (e.code === 'ArrowUp' || e.code === 'KeyW') return { handled: true, sel: (sel - 1 + n) % n, action: null };
  if (e.repeat) return { handled: true, sel, action: null };
  if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') return { handled: true, sel, action: 'choose' };
  if (e.code === 'Escape' || e.code === 'Tab') return { handled: true, sel, action: 'close' };
  return { handled: true, sel, action: null }; // nothing else gets through while choosing
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createChooser({ parent = document.body, onChoose = () => {}, onClose = () => {}, touch = false } = {}) {
  if (!document.getElementById('chooser-css')) { const s = document.createElement('style'); s.id = 'chooser-css'; s.textContent = CSS; document.head.appendChild(s); }
  const root = document.createElement('div');
  root.className = 'chz';
  root.hidden = true;
  parent.appendChild(root);
  let menu = null, sel = 0, shown = false;

  function render() {
    const items = menu.items;
    const lab = items.some((i) => i.kind === 'experiment');
    root.innerHTML = `<div class="head"><div class="room">${esc(menu.title)}</div><div class="when">${esc(menu.period)}</div><div class="rule"></div>
      <div class="ask">${lab ? 'Choose an experiment to set out on the bench.' : 'Choose what to build. It is built full size, in the yard.'}</div></div>
      <ul>${items.map((it, i) => `<li data-i="${i}" class="${i === sel ? 'sel' : ''} ${it.done ? 'done' : ''} ${it.kind === 'free-lab' ? 'free' : ''}">
        <span class="tick">${it.done ? '✓' : it.kind === 'free-lab' ? '❦' : '·'}</span>
        <span class="name">${esc(it.name)}${it.kept ? `<span class="kept">${esc(it.kept)}</span>` : ''}</span>
        <span class="by">${esc(it.by)}</span></li>`).join('')}</ul>
      <div class="foot"><span>${touch ? 'Tap one to begin' : '↑ ↓ to choose · Enter to begin · Esc to step back'}</span><button class="back">Step back</button></div>`;
    for (const li of root.querySelectorAll('li')) {
      li.onclick = () => choose(Number(li.dataset.i));
      li.onmouseenter = () => { sel = Number(li.dataset.i); mark(); };
    }
    root.querySelector('.back').onclick = () => { hide(); onClose(); };
  }
  function mark() { root.querySelectorAll('li').forEach((li, i) => li.classList.toggle('sel', i === sel)); root.querySelector('li.sel')?.scrollIntoView?.({ block: 'nearest' }); }
  function choose(i) { const it = menu?.items[i]; if (!it) return; hide(); onChoose(it); }
  function show(m) {
    menu = m;
    // Start on the piece left half done, else the first not yet finished.
    sel = Math.max(0, m.items.findIndex((i) => i.kept)); if (!m.items[sel]?.kept) sel = Math.max(0, m.items.findIndex((i) => !i.done));
    render();
    root.hidden = false; shown = true;
    requestAnimationFrame(() => root.classList.add('on'));
  }
  function hide() { shown = false; root.classList.remove('on'); root.hidden = true; }
  function key(e) {
    if (!shown) return false;
    const k = chooserKey(e, menu.items.length, sel);
    if (k.sel !== sel) { sel = k.sel; mark(); }
    if (k.action === 'choose') choose(sel);
    else if (k.action === 'close') { hide(); onClose(); }
    return k.handled;
  }
  return { show, hide, key, get shown() { return shown; }, get el() { return root; }, dispose() { root.remove(); } };
}
