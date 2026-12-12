// The guided build's instruction panel: the step's words, the part it wants, what went wrong
// and why, the fire's heat or the river's height while a step waits on them, and the run's
// result against the research. Clean and small, in the hall's brass and paper.
//
//   createInstructions({parent, onCommand, touch}) -> {render(state), say(text, kind), result(res|null), simplifies(notes), dispose()}
//   onCommand({type: 'undo'|'skip'|'run'|'act'|'pump'|'again'|'stop', on?})
//   state: {name, step, total, text, part, act, canSkip, ready, heat?, nile?, boiler?, held?, playing?, speed?}

const CSS = `
.ihg { position: fixed; left: 18px; top: 18px; width: min(360px, calc(100vw - 36px)); z-index: 6; pointer-events: auto;
  font: 14px/1.45 Georgia, "Iowan Old Style", "Times New Roman", serif; color: #f1e8d8; }
.ihg .box { background: rgba(18, 13, 9, 0.78); border: 1px solid rgba(212, 164, 90, 0.42); border-radius: 4px; padding: 13px 16px 12px;
  box-shadow: 0 8px 30px rgba(0,0,0,.45), inset 0 0 0 3px rgba(0,0,0,.2), inset 0 0 0 4px rgba(212,164,90,.14); backdrop-filter: blur(3px); }
.ihg .title { font-variant: small-caps; letter-spacing: .12em; color: #d4a45a; font-size: 13px; display: flex; justify-content: space-between; gap: 8px; }
.ihg .title .n { opacity: .8; letter-spacing: .06em; white-space: nowrap; }
.ihg .bar { height: 2px; background: rgba(212,164,90,.18); margin: 7px 0 9px; border-radius: 1px; overflow: hidden; }
.ihg .bar i { display: block; height: 100%; background: linear-gradient(90deg, #a77a3a, #e8c27a); transition: width .5s; }
.ihg .text { font-size: 15px; }
.ihg .part { margin-top: 8px; font-size: 13px; color: #e9dcc0; opacity: .92; font-family: -apple-system, "Helvetica Neue", sans-serif; }
.ihg .part b { color: #f0c47a; font-weight: 600; }
.ihg .say { margin-top: 8px; font-size: 13.5px; padding: 7px 10px; border-radius: 3px; display: none; }
.ihg .say.on { display: block; }
.ihg .say.wrong { background: rgba(140, 50, 30, .32); border-left: 2px solid #e0704a; }
.ihg .say.good { background: rgba(70, 100, 50, .28); border-left: 2px solid #9cc070; }
.ihg .say.info { background: rgba(212,164,90,.12); border-left: 2px solid #d4a45a; }
.ihg .gauge { margin-top: 9px; font: 12px/1.3 -apple-system, "Helvetica Neue", sans-serif; display: none; }
.ihg .gauge.on { display: block; }
.ihg .gauge .scale { height: 8px; border-radius: 4px; margin: 5px 0 3px; position: relative;
  background: linear-gradient(90deg, #2a1a12 0%, #5a1a0c 30%, #b02a10 45%, #e8601a 62%, #ffb02a 78%, #fff0b0 100%); }
.ihg .gauge .scale u { position: absolute; top: -3px; width: 2px; height: 14px; background: #fff; box-shadow: 0 0 4px #000; }
.ihg .gauge .scale s { position: absolute; top: -2px; width: 1px; height: 12px; background: rgba(255,255,255,.55); }
.ihg .gauge .row { display: flex; justify-content: space-between; opacity: .85; }
.ihg .btns { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 11px; }
.ihg button { font: 13px/1 Georgia, serif; color: #f1e8d8; background: rgba(255,240,210,.06); border: 1px solid rgba(212,164,90,.42);
  border-radius: 3px; padding: 7px 11px; cursor: pointer; letter-spacing: .03em; }
.ihg button:hover { background: rgba(255,240,210,.14); }
.ihg button.primary { background: #d4a45a; color: #1e1408; border-color: #d4a45a; }
.ihg button.hold.on { background: #e8902a; color: #1e1408; }
.ihg button[hidden] { display: none; }
.ihg .keys { margin-top: 8px; font: 11px/1.3 -apple-system, sans-serif; opacity: .55; }
.ihg .result { margin-top: 10px; display: none; }
.ihg .result.on { display: block; }
.ihg .result h3 { margin: 0 0 4px; font-weight: normal; font-size: 17px; color: #d4a45a; }
.ihg .result.bad h3 { color: #f0906a; }
.ihg .result p { margin: 0 0 6px; font-size: 13.5px; }
.ihg table { width: 100%; border-collapse: collapse; font: 11.5px/1.3 -apple-system, "Helvetica Neue", sans-serif; margin-top: 4px; }
.ihg td { padding: 2px 4px; border-top: 1px solid rgba(212,164,90,.14); vertical-align: top; }
.ihg td.k { opacity: .78; }
.ihg td.v { text-align: right; white-space: nowrap; color: #f6e6c4; }
.ihg td.e { text-align: right; white-space: nowrap; opacity: .7; }
.ihg td.ok { color: #a8d080; } .ihg td.no { color: #f0906a; }
.ihg .how { font-size: 10px; opacity: .55; }
.ihg .mark { font-size: 9.5px; font-style: italic; opacity: .7; margin-left: 2px; }
.ihg details.simp { margin-top: 7px; font: 11.5px/1.35 -apple-system, "Helvetica Neue", sans-serif; opacity: .7; }
.ihg details.simp summary { cursor: pointer; font: italic 12px Georgia, serif; }
.ihg details.simp ul { margin: 4px 0 0; padding-left: 16px; }
.ihg details.simp[hidden] { display: none; }
.ihg .speed { font: italic 12px Georgia, serif; opacity: .75; margin-top: 6px; }
@media (max-height: 560px) { .ihg { top: 8px; left: 8px; width: min(320px, 46vw); font-size: 13px; } .ihg .text { font-size: 13.5px; } }
`;

const ACT_WORDS = { operate: 'Work it', fill: 'Fill it', 'heat-to': 'Wait for the heat', pour: 'Pour' };
const nice = (k) => k.replace(/_([a-zA-Z]+)$/, ' ($1)').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
const num = (v) => (typeof v !== 'number' ? (v == null ? '-' : typeof v === 'object' ? '✓' : String(v)) : v !== 0 && Math.abs(v) < 0.1 ? v.toPrecision(2) : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-GB') : Math.abs(v) >= 10 ? (Math.round(v * 10) / 10).toString() : (Math.round(v * 100) / 100).toString());
/** The run table's last column: what the history says, and whether that figure was estimated or calculated. */
export const HISTORY_HEAD = 'History says';
const MARK = { est: 'est.', calc: 'calc.' };
export function historyCell(expect, basis) {
  const m = MARK[basis];
  return `${exp(expect)}${m ? ` <span class="mark" title="${basis === 'est' ? 'an estimate in the research' : 'worked out in the research from other figures'}">${m}</span>` : ''}`;
}
const exp = (e) => (typeof e === 'number' ? num(e) : e && typeof e === 'object' && (e.min != null || e.max != null) ? `${e.min != null ? num(e.min) : ''}–${e.max != null ? num(e.max) : ''}` : e && e.value != null ? `≈ ${num(e.value)}` : '✓');

/** The panel's standing line of help: the mouse's on a Mac, the fingers' on a phone (which has no click, no wheel and no U key). */
export const helpLine = (touch = false) => (touch
  ? 'Tap the glowing part, then its ghost. Drag to look round; ▼ brings it nearer and ▲ sends it further. The Undo button undoes.'
  : 'Click the glowing part, then its ghost. Drag to look round, scroll to come closer. U undoes.');

export function createInstructions({ parent = document.body, onCommand = () => {}, touch = false } = {}) {
  if (!document.getElementById('ihg-css')) { const st = document.createElement('style'); st.id = 'ihg-css'; st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div');
  el.className = 'ihg';
  el.innerHTML = `<div class="box">
    <div class="title"><span class="name"></span><span class="n"></span></div>
    <div class="bar"><i style="width:0"></i></div>
    <div class="text"></div>
    <div class="part"></div>
    <div class="gauge"></div>
    <div class="say"></div>
    <div class="result"></div>
    <div class="btns">
      <button class="act primary" hidden></button>
      <button class="hold pump" hidden>Work the bellows</button>
      <button class="run primary" hidden>Run it</button>
      <button class="stop" hidden>Stop</button>
      <button class="undo">Undo</button>
      <button class="skip" hidden>Leave it out</button>
    </div>
    <div class="speed"></div>
    <details class="simp" hidden><summary>Where the game simplifies</summary><ul></ul></details>
    <div class="keys">${helpLine(touch)}</div>
  </div>`;
  parent.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const send = (type, extra = {}) => onCommand({ type, ...extra });
  $('.undo').onclick = () => send('undo');
  $('.skip').onclick = () => send('skip');
  $('.run').onclick = () => send('run');
  $('.stop').onclick = () => send('stop');
  $('.act').onclick = () => send('act');
  const pump = $('.pump');
  const pumpOn = (on) => { pump.classList.toggle('on', on); send('pump', { on }); };
  pump.onpointerdown = (e) => { e.preventDefault(); pumpOn(true); };
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) pump.addEventListener(t, () => pump.classList.contains('on') && pumpOn(false));
  let sayTimer = 0;

  function render(s) {
    $('.name').textContent = s.name || '';
    $('.n').textContent = s.ready ? 'Built' : `Step ${Math.min(s.step + 1, s.total)} of ${s.total}`;
    $('.bar i').style.width = `${(100 * Math.min(s.step, s.total)) / Math.max(1, s.total)}%`;
    $('.text').textContent = s.ready ? (s.result ? '' : 'Every part is in place. Run it and see if it works as the research says.') : s.text || '';
    const part = $('.part');
    if (!s.ready && s.part) part.innerHTML = s.act ? `Work: <b>${s.part}</b>${s.held ? '' : ' (click it, or the button)'}` : s.held ? `Holding <b>${s.held}</b>: click its ghost to put it there.` : s.move ? `Move: <b>${s.part}</b>, glowing: click it, then its ghost.` : `Needs: <b>${s.part}</b>, glowing on the shelf.`;
    else part.innerHTML = '';
    // The fire, the boiler, the river.
    const g = $('.gauge');
    if (s.heat) {
      const pct = (T) => Math.max(0, Math.min(100, ((T - 20) / 1300) * 100));
      g.innerHTML = `<div class="row"><span>${s.heat.label}</span><span>${Math.round(s.heat.T)} °C · ${s.heat.colour}</span></div>
        <div class="scale"><u style="left:${pct(s.heat.T)}%"></u>${s.heat.want ? `<s style="left:${pct(s.heat.want)}%"></s>` : ''}${s.heat.second != null ? `<s style="left:${pct(s.heat.second)}%;background:#9cf"></s>` : ''}</div>
        <div class="row"><span>${s.heat.note || ''}</span><span>${s.heat.want ? `wants ${s.heat.want} °C` : ''}</span></div>`;
      g.classList.add('on');
    } else if (s.boiler) {
      g.innerHTML = `<div class="row"><span>Boiler</span><span>${Math.round(s.boiler.T)} °C · ${s.boiler.gauge_psi.toFixed(1)} psi over the air</span></div><div class="row"><span>${s.boiler.note || ''}</span><span></span></div>`;
      g.classList.add('on');
    } else if (s.nile) {
      g.innerHTML = `<div class="row"><span>${s.nile.date}</span><span>${s.nile.reading}</span></div><div class="row"><span>${s.nile.note || ''}</span><span><i>${s.nile.meaning || ''}</i></span></div>`;
      g.classList.add('on');
    } else g.classList.remove('on');
    const act = $('.act');
    act.hidden = !(s.act && !s.ready && !s.heatStep);
    act.textContent = s.actLabel || ACT_WORDS[s.joint] || 'Do it';
    pump.hidden = !s.canPump;
    $('.run').hidden = !(s.ready && !s.playing);
    $('.run').textContent = s.result ? 'Run it again' : 'Run it';
    $('.stop').hidden = !s.playing;
    $('.skip').hidden = !(s.canSkip && !s.ready);
    $('.speed').textContent = s.speed || '';
  }

  function say(text, kind = 'info', ms = 6500) {
    const n = $('.say');
    n.className = `say on ${kind}`;
    n.textContent = text;
    clearTimeout(sayTimer);
    if (ms) sayTimer = setTimeout(() => n.classList.remove('on'), ms);
  }

  function result(res) {
    const r = $('.result');
    if (!res) { r.className = 'result'; r.innerHTML = ''; return; }
    r.className = `result on ${res.ok ? '' : 'bad'}`;
    const rows = Object.entries(res.measured || {}).map(([k, m]) => `<tr><td class="k">${nice(k)}<div class="how">${m.how}${m.note ? ` · ${m.note}` : ''}</div></td><td class="v ${m.ok ? 'ok' : 'no'}">${num(m.value)}</td><td class="e">${historyCell(m.expect, m.basis)}</td></tr>`).join('');
    const head = res.ok ? 'It works' : res.failure ? res.failure.cause : 'It does not work yet';
    const body = res.ok ? res.summary : res.failure ? `${res.failure.looks ? `${res.failure.looks}. ` : ''}<b>Why:</b> ${res.failure.why}.` : res.why;
    r.innerHTML = `<h3>${head}</h3><p>${body || ''}</p>${res.ok && res.times?.label ? `<p class="how">${res.times.label}</p>` : ''}<table><tr><td class="k how">measured</td><td class="v how">game</td><td class="e how">${HISTORY_HEAD}</td></tr>${rows}</table>`;
  }

  /** The invention's notes, as a small "Where the game simplifies" line that opens. */
  function simplifies(list = []) {
    const d = $('.simp');
    d.hidden = !list.length;
    d.querySelector('ul').innerHTML = list.map((t) => `<li>${String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</li>`).join('');
  }

  return { el, render, say, result, simplifies, dispose() { clearTimeout(sayTimer); el.remove(); } };
}
