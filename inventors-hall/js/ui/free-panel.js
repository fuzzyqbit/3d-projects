// The free workshop's panel: what is in your hands and how to place it, the power on the machine
// with its controls, Run / Stop / Undo / Clear / Put on display, what the run found (the machines
// made, the problems on the parts, in plain words with their numbers), the ideas (the 24 known
// machines: made ones ticked, the rest a line on their principle), and the card when a machine is
// made for the first time. In the guided panel's brass and paper.
//
//   createFreePanel({parent, onCommand}) -> {render(state), say(text, kind), report(r|null), ideas(list),
//                                             celebrate(machine, {notebook}), dispose()}
//   onCommand({type: 'run'|'stop'|'undo'|'clear'|'save'|'cancel'|'finishRope'|'source', ...})
import { fmtN } from '../core/freebuild.js';

const CSS = `
.ifp { position: fixed; left: 18px; top: 18px; width: min(370px, calc(100vw - 36px)); max-height: calc(100vh - 36px); overflow-y: auto; z-index: 6; pointer-events: auto;
  font: 14px/1.45 Georgia, "Iowan Old Style", "Times New Roman", serif; color: #f1e8d8; scrollbar-width: thin; }
.ifp .box { background: rgba(18, 13, 9, 0.8); border: 1px solid rgba(212, 164, 90, 0.42); border-radius: 4px; padding: 13px 16px 12px;
  box-shadow: 0 8px 30px rgba(0,0,0,.45), inset 0 0 0 3px rgba(0,0,0,.2), inset 0 0 0 4px rgba(212,164,90,.14); backdrop-filter: blur(3px); }
.ifp .title { font-variant: small-caps; letter-spacing: .12em; color: #d4a45a; font-size: 14px; display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.ifp .title button { letter-spacing: .04em; font-variant: normal; }
.ifp .rule { height: 1px; background: linear-gradient(90deg, rgba(212,164,90,.5), transparent); margin: 7px 0 9px; }
.ifp .hand { font-size: 14px; min-height: 20px; }
.ifp .hand b { color: #f0c47a; font-weight: normal; font-variant: small-caps; letter-spacing: .03em; }
.ifp .how { font: 11.5px/1.4 -apple-system, "Helvetica Neue", sans-serif; opacity: .72; margin-top: 4px; }
.ifp .how kbd { font: 10.5px Menlo, monospace; color: #f0c47a; border: 1px solid rgba(212,164,90,.4); border-radius: 3px; padding: 0 3px; }
.ifp .say { margin-top: 8px; font-size: 13.5px; padding: 7px 10px; border-radius: 3px; display: none; }
.ifp .say.on { display: block; }
.ifp .say.wrong { background: rgba(140, 50, 30, .32); border-left: 2px solid #e0704a; }
.ifp .say.good { background: rgba(70, 100, 50, .28); border-left: 2px solid #9cc070; }
.ifp .say.info { background: rgba(212,164,90,.12); border-left: 2px solid #d4a45a; }
.ifp h5 { margin: 11px 0 4px; font-weight: normal; font-variant: small-caps; letter-spacing: .12em; color: #d4a45a; font-size: 12.5px; }
.ifp .power { display: flex; flex-direction: column; gap: 5px; }
.ifp .src { display: flex; align-items: center; gap: 6px; font: 12.5px/1.3 -apple-system, "Helvetica Neue", sans-serif; background: rgba(255,240,210,.05); border: 1px solid rgba(212,164,90,.2); border-radius: 3px; padding: 4px 6px; }
.ifp .src .lbl { flex: 1; min-width: 0; }
.ifp .src .lbl small { display: block; opacity: .6; font-size: 11px; }
.ifp .src select { font: 12px -apple-system, sans-serif; color: #f1e8d8; background: #1d150e; border: 1px solid rgba(212,164,90,.38); border-radius: 3px; padding: 1px 2px; max-width: 130px; }
.ifp .src .x { background: none; border: none; color: #e0a080; cursor: pointer; font-size: 14px; padding: 0 3px; }
.ifp .none { font: italic 12.5px Georgia, serif; opacity: .65; }
.ifp .btns { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 11px; }
.ifp button { font: 13px/1 Georgia, serif; color: #f1e8d8; background: rgba(255,240,210,.06); border: 1px solid rgba(212,164,90,.42); border-radius: 3px; padding: 7px 11px; cursor: pointer; letter-spacing: .03em; }
.ifp button:hover { background: rgba(255,240,210,.14); }
.ifp button.primary { background: #d4a45a; color: #1e1408; border-color: #d4a45a; }
.ifp button[hidden] { display: none; }
.ifp .rep { margin-top: 10px; display: none; }
.ifp .rep.on { display: block; }
.ifp .sum { font-size: 14px; margin-bottom: 6px; }
.ifp .made { border-left: 2px solid #9cc070; background: rgba(70,100,50,.22); padding: 6px 9px; border-radius: 3px; margin-bottom: 5px; }
.ifp .made b { color: #c8e6a0; font-weight: normal; }
.ifp .prob { border-left: 2px solid #e0704a; background: rgba(140,50,30,.26); padding: 6px 9px; border-radius: 3px; margin-bottom: 5px; font-size: 13.5px; }
.ifp .prob b { color: #f4a07a; font-weight: normal; font-variant: small-caps; letter-spacing: .04em; }
.ifp .like { border-left: 2px solid #d4a45a; background: rgba(212,164,90,.1); padding: 6px 9px; border-radius: 3px; margin-bottom: 5px; font-size: 13px; }
.ifp .note { font: italic 12.5px Georgia, serif; opacity: .75; margin-top: 4px; }
.ifp .nums { font: 11.5px -apple-system, sans-serif; opacity: .7; margin-top: 3px; }
.ifp .ideas { display: none; margin-top: 8px; }
.ifp .ideas.on { display: block; }
.ifp .idea { display: flex; gap: 7px; padding: 4px 0; border-top: 1px solid rgba(212,164,90,.12); font-size: 13px; }
.ifp .idea .mk { width: 15px; flex: none; color: #9cc070; }
.ifp .idea.no { color: rgba(241,232,216,.5); }
.ifp .idea.no .mk { color: rgba(212,164,90,.35); }
.ifp .idea small { display: block; font: 11.5px/1.35 -apple-system, sans-serif; opacity: .85; }
.ifp .idea.yes b { color: #e6f0c8; font-weight: normal; }
.ifc { position: fixed; left: 50%; top: 9vh; transform: translateX(-50%) translateY(-12px); width: min(520px, calc(100vw - 40px)); z-index: 12; opacity: 0; pointer-events: none;
  transition: opacity .5s, transform .5s; color: #2e2010; font: 15px/1.5 Georgia, "Iowan Old Style", serif; }
.ifc.on { opacity: 1; transform: translateX(-50%) translateY(0); pointer-events: auto; }
.ifc .paper { position: relative; padding: 22px 28px 18px; border-radius: 3px;
  background: radial-gradient(ellipse at 30% 20%, #f6ecd2, #e8d8b0 70%, #d9c490); box-shadow: 0 20px 60px rgba(0,0,0,.6), inset 0 0 0 1px #b8955a, inset 0 0 0 6px #f3e6c4, inset 0 0 0 7px #a8854a, inset 0 0 40px rgba(120,80,20,.25); }
.ifc .kicker { text-align: center; font-variant: small-caps; letter-spacing: .3em; color: #8a5a1c; font-size: 12px; }
.ifc h2 { margin: 6px 0 4px; text-align: center; font-weight: normal; font-size: 23px; line-height: 1.25; color: #3a240c; }
.ifc .num { text-align: center; font-style: italic; color: #6a4818; margin-bottom: 12px; }
.ifc .orn { text-align: center; color: #a8854a; letter-spacing: .6em; margin: 4px 0 10px; }
.ifc .who { display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; font-size: 13.5px; margin-bottom: 8px; }
.ifc .who dt { font-variant: small-caps; letter-spacing: .08em; color: #8a5a1c; }
.ifc .who dd { margin: 0; }
.ifc p { margin: 0 0 8px; font-size: 14.5px; }
.ifc .foot { display: flex; justify-content: space-between; align-items: center; margin-top: 10px; font: italic 12.5px Georgia, serif; color: #7a5a2a; }
.ifc button { font: 13px Georgia, serif; color: #f6ecd2; background: #5a3a14; border: 1px solid #3a240c; border-radius: 3px; padding: 6px 14px; cursor: pointer; }
@media (max-height: 560px) { .ifp { top: 8px; left: 8px; width: min(300px, 40vw); font-size: 12.5px; } .ifp .box { padding: 9px 11px; } .ifp button { padding: 6px 9px; font-size: 12px; } .ifc { top: 4vh; } .ifc .paper { padding: 14px 18px 12px; } .ifc h2 { font-size: 19px; } .ifc p { font-size: 13px; } }
`;

const SOURCE_LABEL = {
  worker: (s) => (s.mode === 'crank' ? 'Worker at the crank' : s.mode === 'haul' ? 'Hauling on the rope' : 'Bearing down on the lever'),
  walker: () => 'Walkers in the treadwheel', weight: () => 'A falling weight', water: () => 'The water channel', wind: () => 'Wind on the sails', steam: () => 'Fire under the boiler',
};

export function createFreePanel({ parent = document.body, onCommand = () => {} } = {}) {
  if (!document.getElementById('ifp-css')) { const st = document.createElement('style'); st.id = 'ifp-css'; st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div');
  el.className = 'ifp';
  el.innerHTML = `<div class="box">
    <div class="title"><span>The free workshop</span><button class="idb">Ideas</button></div>
    <div class="rule"></div>
    <div class="hand"></div>
    <div class="how"></div>
    <div class="say"></div>
    <h5>Power</h5>
    <div class="power"></div>
    <div class="btns">
      <button class="run primary">Run it</button>
      <button class="stop" hidden>Stop</button>
      <button class="undo">Undo</button>
      <button class="clear">Clear</button>
      <button class="save">Put it on display</button>
    </div>
    <div class="rep"></div>
    <div class="ideas"></div>
  </div>`;
  parent.appendChild(el);
  const card = document.createElement('div');
  card.className = 'ifc';
  parent.appendChild(card);
  for (const t of ['pointerdown', 'wheel', 'click']) { el.addEventListener(t, (e) => e.stopPropagation()); card.addEventListener(t, (e) => e.stopPropagation()); }
  const $ = (s) => el.querySelector(s);
  const send = (type, extra = {}) => onCommand({ type, ...extra });
  $('.run').onclick = () => send('run');
  $('.stop').onclick = () => send('stop');
  $('.undo').onclick = () => send('undo');
  $('.clear').onclick = () => send('clear');
  $('.save').onclick = () => send('save');
  $('.idb').onclick = () => $('.ideas').classList.toggle('on');
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-cmd]'); if (b) send(b.dataset.cmd); });
  let sayTimer = 0, cardTimer = 0;

  function render(s) {
    $('.hand').innerHTML = s.hand || 'Choose a part from the cabinet.';
    $('.how').innerHTML = s.how || '';
    $('.run').hidden = !!s.running;
    $('.stop').hidden = !s.running;
    $('.save').hidden = !s.canSave;
    const pw = $('.power');
    if (!s.sources?.length) pw.innerHTML = '<div class="none">Nothing drives it yet. Power is in the cabinet\'s Power drawer.</div>';
    else {
      pw.innerHTML = '';
      for (const src of s.sources) pw.appendChild(sourceRow(src));
    }
    $('.idb').textContent = `Ideas · ${s.made ?? 0} of ${s.total ?? 24}`;
  }

  function sourceRow(src) {
    const row = document.createElement('div');
    row.className = 'src';
    const lbl = `<span class="lbl">${SOURCE_LABEL[src.kind]?.(src) ?? src.kind}<small>${src.where ?? ''}</small></span>`;
    const opt = (name, vals, cur) => `<select data-opt="${name}">${vals.map(([v, t]) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    let ctl = '';
    if (src.kind === 'worker') ctl = opt('workers', [1, 2, 3, 4, 6, 8].map((n) => [n, n === 1 ? (src.mode === 'haul' ? 'one hauler' : 'one worker') : `${n} ${src.mode === 'haul' ? 'haulers' : 'workers'}`]), src.workers);
    if (src.kind === 'walker') ctl = opt('walkers', [[1, 'one walker'], [2, 'two walkers'], [3, 'three walkers']], src.walkers);
    if (src.kind === 'weight') ctl = opt('mass_kg', [10, 25, 50, 100, 200, 500].map((m) => [m, `${m} kg`]), src.mass_kg);
    if (src.kind === 'water') ctl = opt('flow', [['off', 'sluice shut'], [300, 'half open'], [600, 'open'], [1200, 'a strong race']], src.on === false ? 'off' : src.flow_kg_s ?? 600);
    if (src.kind === 'wind') ctl = opt('wind_m_s', [[3, 'a light air, 3 m/s'], [7, 'a breeze, 7 m/s'], [12, 'a strong wind, 12 m/s']], src.wind_m_s);
    if (src.kind === 'steam') ctl = opt('on', [['on', 'fire lit'], ['off', 'fire out']], src.on === false ? 'off' : 'on');
    row.innerHTML = `${lbl}${ctl}<button class="x" title="Take it away">✕</button>`;
    row.querySelector('select')?.addEventListener('change', (e) => {
      const k = e.target.dataset.opt, v = e.target.value;
      const opts = k === 'flow' ? (v === 'off' ? { on: false } : { on: true, flow_kg_s: Number(v) }) : k === 'on' ? { on: v === 'on' } : { [k]: Number(v) };
      send('source', { id: src.id, opts });
    });
    row.querySelector('.x').onclick = () => send('source', { id: src.id, remove: true });
    return row;
  }

  function say(text, kind = 'info', ms = 6500) {
    const n = $('.say');
    n.className = `say on ${kind}`;
    n.textContent = text;
    clearTimeout(sayTimer);
    if (ms) sayTimer = setTimeout(() => n.classList.remove('on'), ms);
  }

  function report(r) {
    const box = $('.rep');
    if (!r) { box.className = 'rep'; box.innerHTML = ''; return; }
    box.className = 'rep on';
    const made = r.machines.map((m) => `<div class="made"><b>${m.name}</b>${m.line ? ` — ${m.line}` : ''}</div>`).join('');
    const probs = r.problems.map((p) => `<div class="prob"><b>${p.title}.</b> ${p.why}</div>`).join('');
    const like = r.looksLike.map((m) => `<div class="like">Looks like a <b>${m.name.toLowerCase()}</b>. ${m.why}</div>`).join('');
    const fail = r.problems.length ? '' : (r.failing || []).slice(0, 2).map((m) => `<div class="like">Nearly a ${m.name.toLowerCase()}: ${m.why}</div>`).join('');
    const out = r.outputs || {};
    const nums = [out.lift_m_s > 0.002 ? `lifting at ${fmtN(out.lift_m_s)} m/s` : '', out.flow_l_s > 0 ? `${fmtN(out.flow_l_s)} L of water a second` : '', out.work_W > 1 ? `${fmtN(out.work_W)} W of work` : ''].filter(Boolean).join(' · ');
    const lead = r.machines.length ? 'It works.' : r.problems.length ? 'It does not work yet.' : r.moving ? 'It runs.' : r.empty ? '' : 'It stands still.';
    box.innerHTML = `<div class="sum">${r.empty ? r.summary : lead}</div>${made}${probs}${like}${fail}${nums ? `<div class="nums">${nums}</div>` : ''}${(r.notes || []).slice(0, 2).map((n) => `<div class="note">${n}</div>`).join('')}`;
  }

  function ideas(list) {
    $('.ideas').innerHTML = `<h5>Machines the catalogue knows</h5>${list.map((i) => `<div class="idea ${i.made ? 'yes' : 'no'}"><span class="mk">${i.made ? '✓' : '○'}</span><span>${i.made ? `<b>${i.name}</b>` : i.name}${i.made ? '' : `<small>${i.hint}</small>`}</span></div>`).join('')}`;
  }

  function celebrate(m, { notebook = false } = {}) {
    const c = m.card || {};
    const nums = m.line ? m.line.charAt(0).toUpperCase() + m.line.slice(1) : '';
    card.innerHTML = `<div class="paper"><div class="kicker">A machine of your own making</div>
      <h2>${m.headline.replace(/ — .*$/, '')}</h2>${nums ? `<div class="num">${nums}</div>` : ''}<div class="orn">❦</div>
      <dl class="who">${c.who ? `<dt>Who</dt><dd>${c.who}</dd>` : ''}${c.when ? `<dt>When</dt><dd>${c.when}</dd>` : ''}${c.where ? `<dt>Where</dt><dd>${c.where}</dd>` : ''}${c.why ? `<dt>Why</dt><dd>${c.why}</dd>` : ''}</dl>
      ${c.text ? `<p>${c.text}</p>` : ''}
      <div class="foot"><span>${notebook ? 'Written in your notebook.' : ''}</span><button>Back to the bench</button></div></div>`;
    card.classList.add('on');
    card.querySelector('button').onclick = () => close();
    clearTimeout(cardTimer);
    cardTimer = setTimeout(close, 22000);
  }
  function close() { card.classList.remove('on'); clearTimeout(cardTimer); }

  return { el, card, render, say, report, ideas, celebrate, closeCard: close, get cardOpen() { return card.classList.contains('on'); }, dispose() { clearTimeout(sayTimer); clearTimeout(cardTimer); el.remove(); card.remove(); } };
}
