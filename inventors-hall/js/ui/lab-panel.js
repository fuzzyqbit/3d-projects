// The lab's instructions panel: clean and minimal, at the bench's lower left. In a guided
// experiment it shows the step, what to watch for, what happened, and why when a step is done out
// of order; dangerous results carry their "In real life" line. In the free lab it shows what is in
// hand and what can be done to the chosen vessel, and flags the results the lab won't guess.
// It sends commands back to the bench (lab-bench.js) through onCommand; it never acts itself.

const CSS = `
.labp { position: fixed; left: 18px; bottom: 18px; width: min(410px, calc(100vw - 36px)); z-index: 6; pointer-events: auto;
  color: #f1e8d8; font: 15px/1.45 Georgia, "Iowan Old Style", "Times New Roman", serif;
  background: linear-gradient(180deg, rgba(24,17,11,0.86), rgba(16,11,7,0.9)); border: 1px solid rgba(212,164,90,0.38);
  border-radius: 4px; padding: 14px 16px 12px; box-shadow: 0 10px 30px rgba(0,0,0,0.55), inset 0 0 0 3px rgba(0,0,0,0.25);
  -webkit-user-select: none; user-select: none; }
.labp[hidden] { display: none; }
.labp .top { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.labp .name { font-variant: small-caps; letter-spacing: 0.08em; color: #d4a45a; font-size: 15px; }
.labp .count { font-size: 12px; opacity: 0.6; white-space: nowrap; font-family: -apple-system, "Helvetica Neue", sans-serif; }
.labp .rule { height: 1px; margin: 7px 0 9px; background: linear-gradient(90deg, rgba(212,164,90,0.55), transparent); }
.labp .step { font-size: 16.5px; line-height: 1.4; }
.labp .watch { margin-top: 7px; font-style: italic; opacity: 0.78; font-size: 14px; }
.labp .watch b { font-style: normal; font-weight: normal; color: #d4a45a; font-variant: small-caps; letter-spacing: 0.06em; margin-right: 4px; }
.labp .result { margin-top: 9px; padding: 7px 9px; background: rgba(255,240,210,0.05); border-left: 2px solid rgba(212,164,90,0.6); font-size: 14px; display: none; }
.labp .result.on { display: block; animation: labpIn 0.5s ease; }
.labp .why { margin-top: 9px; padding: 7px 9px; background: rgba(180,110,40,0.14); border-left: 2px solid #c98a3a; font-size: 14px; display: none; }
.labp .why.on { display: block; animation: labpIn 0.35s ease; }
.labp .safety { margin-top: 8px; padding: 6px 9px; background: rgba(150,40,25,0.18); border-left: 2px solid #b5462e; font-size: 13px; display: none; }
.labp .safety.on { display: block; }
.labp .flag { margin-top: 8px; font-size: 12.5px; opacity: 0.85; display: none; font-family: -apple-system, "Helvetica Neue", sans-serif; }
.labp .flag.on { display: flex; gap: 7px; align-items: flex-start; }
.labp .flag i { flex: none; width: 9px; height: 13px; margin-top: 2px; border-left: 1.5px solid #d4a45a; position: relative; }
.labp .flag i::after { content: ''; position: absolute; left: 0; top: 0; width: 8px; height: 6px; background: #d4a45a; clip-path: polygon(0 0, 100% 50%, 0 100%); }
.labp .row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.labp button { font: 13px/1 -apple-system, "Helvetica Neue", sans-serif; color: #f1e8d8; background: rgba(255,240,210,0.06);
  border: 1px solid rgba(212,164,90,0.38); border-radius: 3px; padding: 7px 10px; cursor: pointer; letter-spacing: 0.02em; }
.labp button:hover { background: rgba(255,240,210,0.14); }
.labp button.primary { background: #d4a45a; color: #1e1408; border-color: #d4a45a; }
.labp button.on { border-color: #d4a45a; background: rgba(212,164,90,0.22); }
.labp button:disabled { opacity: 0.4; cursor: default; }
.labp .k { font: 11px Menlo, monospace; opacity: 0.7; margin-left: 4px; }
.labp .small { font-size: 12.5px; opacity: 0.7; margin-top: 6px; font-family: -apple-system, "Helvetica Neue", sans-serif; }
.labp .sub { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.55; margin-top: 10px; font-family: -apple-system, "Helvetica Neue", sans-serif; }
.labp select { font: 12px -apple-system, sans-serif; background: #1d150e; color: #f1e8d8; border: 1px solid rgba(212,164,90,0.38); border-radius: 3px; padding: 4px; max-width: 100%; }
.labp .card h3 { margin: 4px 0 2px; font-weight: normal; color: #d4a45a; font-size: 17px; }
.labp .card .meta { font-size: 13px; opacity: 0.8; font-style: italic; }
.labp .card p { margin: 6px 0 0; font-size: 14px; }
.labp .scroll { max-height: 34vh; overflow-y: auto; }
.labp details.simp { margin-top: 8px; font: 12px/1.35 -apple-system, "Helvetica Neue", sans-serif; opacity: 0.72; }
.labp details.simp summary { cursor: pointer; font: italic 12.5px Georgia, serif; }
.labp details.simp ul { margin: 4px 0 0; padding-left: 16px; }
.labp details.simp[hidden] { display: none; }
.labp .hazard { margin-top: 7px; font: 12.5px/1.35 -apple-system, "Helvetica Neue", sans-serif; color: #f0c08a; display: none; }
.labp .hazard.on { display: block; }
.labp .hazard b { color: #e8794e; font-weight: 600; }
.lab-tip { position: fixed; z-index: 7; pointer-events: none; transform: translate(-50%, -140%); background: rgba(16,11,7,0.86); color: #f1e8d8;
  border: 1px solid rgba(212,164,90,0.4); border-radius: 3px; padding: 3px 8px; font: 13px Georgia, serif; white-space: normal; width: max-content; max-width: min(360px, 80vw); text-align: center; opacity: 0; transition: opacity 0.15s; }
.lab-tip.on { opacity: 1; }
@keyframes labpIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
`;

/** The guided step's main button: what it says, and the key that does it (none on a phone). */
export function stepButton(step, touch = false) {
  return { label: step?.actions?.[step.sub]?.kind === 'observe' ? 'I see it' : 'Do this step', key: touch ? null : 'E' };
}

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/**
 * createLabPanel({parent, onCommand}) -> {guided(exp, step), step(step), free(info), result(r),
 * clear(), vessel(name, verbs), held(label), finish(card), busy(b), tip(text, x, y), dispose()}.
 */
export function createLabPanel({ parent = document.body, onCommand = () => {}, touch = false } = {}) {
  if (!document.getElementById('lab-panel-css')) { const s = el('style'); s.id = 'lab-panel-css'; s.textContent = CSS; document.head.appendChild(s); }
  const root = el('div', 'labp');
  const top = el('div', 'top'), name = el('div', 'name'), count = el('div', 'count');
  top.append(name, count);
  const stepEl = el('div', 'step'), watch = el('div', 'watch');
  const result = el('div', 'result'), why = el('div', 'why'), safety = el('div', 'safety');
  const flag = el('div', 'flag'); flag.append(el('i'), el('span'));
  const extra = el('div', 'scroll');
  const row = el('div', 'row');
  const hazard = el('div', 'hazard');
  const simp = el('details', 'simp'); simp.hidden = true;
  simp.append(el('summary', null, 'Where the game simplifies'), el('ul'));
  root.append(top, el('div', 'rule'), stepEl, watch, result, why, safety, hazard, flag, extra, row, simp);
  parent.appendChild(root);
  const tipEl = el('div', 'lab-tip'); parent.appendChild(tipEl);
  const btn = (label, cmd, { primary = false, key = null, on = false, disabled = false } = {}) => {
    const b = el('button', primary ? 'primary' : on ? 'on' : '');
    b.textContent = label;
    if (key) b.append(el('span', 'k', key));
    b.disabled = disabled;
    b.addEventListener('click', (e) => { e.stopPropagation(); onCommand(typeof cmd === 'function' ? cmd() : cmd); });
    b.addEventListener('pointerdown', e => e.stopPropagation());
    return b;
  };
  root.addEventListener('pointerdown', e => e.stopPropagation());
  let mode = null, busyNow = false;
  const set = (node, text, cls = 'on') => { node.textContent = text ?? ''; node.classList.toggle(cls, !!text); };

  return {
    root,
    guided(exp, step) {
      mode = 'guided';
      name.textContent = exp.name;
      this.simplifies(exp.simplifications ?? []);
      extra.replaceChildren();
      this.step(step);
      this.clear();
    },
    step(step) {
      if (!step) return;
      if (step.finished) { count.textContent = 'Done'; return; }
      const parts = step.actions.length;
      count.textContent = `Step ${step.index + 1} of ${step.count}${parts > 1 ? ` · part ${step.sub + 1} of ${parts}` : ''}`;
      stepEl.textContent = step.text;
      watch.replaceChildren(el('b', null, 'Watch for:'), document.createTextNode(' ' + seeText(step.see)));
      row.replaceChildren(
        (() => { const b = stepButton(step, touch); return btn(b.label, { type: 'use' }, { primary: true, key: b.key }); })(),
        btn('Undo', { type: 'undo' }),
      );
    },
    free(info) {
      mode = 'free';
      name.textContent = info.title;
      count.textContent = 'Free lab';
      stepEl.textContent = info.intro;
      watch.replaceChildren();
      this.clear();
      this.vessel(null, []);
    },
    /** What happened. r: experimentAct's result, or {see, why}. */
    result(r) {
      // Sentences filled in by the lab can start with a lower-case name ("a gas nobody has named yet").
      const tidy = (t) => (t ? t.replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase()) : t);
      set(why, r.ok === false ? tidy(r.why) : '');
      set(result, r.ok !== false ? tidy(r.see || r.said || '') : '');
      set(safety, r.safety ?? '');
      // What was handled or worked that is hazardous: the jar's own warning, the apparatus' line.
      const hz = r.ok !== false ? (r.hazards ?? []) : [];
      hazard.replaceChildren(...hz.flatMap((h, i) => [...(i ? [document.createElement('br')] : []), el('b', null, `⚠ ${h.name}:`), document.createTextNode(` ${h.text.replace(/^In real life:\s*/, '')}`)]));
      hazard.classList.toggle('on', hz.length > 0);
      flag.classList.toggle('on', !!r.flagged);
      flag.lastChild.textContent = r.flagged ? r.note : '';
    },
    clear() { for (const n of [result, why, safety]) set(n, ''); flag.classList.remove('on'); hazard.classList.remove('on'); },
    /** The experiment's simplifications, as a small line that opens (none: hidden). */
    simplifies(list = []) {
      simp.hidden = !list.length;
      simp.lastChild.replaceChildren(...list.map((t) => el('li', null, t)));
    },
    /** The free lab's controls: what is held, the chosen vessel's verbs, the measure and the apparatus. */
    vessel(selected, verbs = [], { measure = 10, measures = [], apparatus = [], held = null, appControls = null } = {}) {
      if (mode !== 'free') return;
      extra.replaceChildren();
      if (held) extra.append(el('div', 'small', `In your hand: ${held}. Click a vessel to pour it in, or click the jar again to put it back.`));
      else if (!selected) extra.append(el('div', 'small', 'Take a jar from the shelves, or click a vessel to work with it.'));
      if (measures.length) {
        extra.append(el('div', 'sub', 'How much to pour'));
        const r = el('div', 'row');
        for (const m of measures) r.append(btn(m.label, { type: 'measure', grams: m.grams }, { on: m.grams === measure }));
        extra.append(r);
      }
      if (selected) {
        extra.append(el('div', 'sub', `The ${selected}`));
        const r = el('div', 'row');
        for (const v of verbs) r.append(btn(v.label, v.cmd, { disabled: v.disabled }));
        extra.append(r);
      }
      if (apparatus.length) {
        extra.append(el('div', 'sub', 'Apparatus'));
        const s = el('select');
        s.append(new Option('Choose an apparatus…', ''));
        for (const a of apparatus) { const o = new Option(a.label, a.id); o.selected = !!a.on; s.append(o); }
        s.addEventListener('change', () => { if (s.value) onCommand({ type: 'apparatus', id: s.value }); });
        s.addEventListener('pointerdown', e => e.stopPropagation());
        extra.append(s);
      }
      if (appControls) {
        const box = el('div');
        for (const c of appControls.controls) {
          const s = el('select');
          for (const o of c.options) { const op = el('option', null, o.label); op.value = o.id; if (o.id === c.value) op.selected = true; s.append(op); }
          s.addEventListener('change', () => onCommand({ type: 'act', action: { kind: 'set', apparatus: appControls.id, control: c.id, option: s.value } }));
          s.addEventListener('pointerdown', e => e.stopPropagation());
          const lab = el('div', 'small', c.label); box.append(lab, s);
        }
        const r = el('div', 'row');
        for (const u of appControls.uses) r.append(btn(u.label.length > 38 ? u.label.slice(0, 36) + '…' : u.label, { type: 'act', action: { kind: 'use', apparatus: appControls.id, use: u.id } }));
        box.append(r);
        extra.append(box);
      }
      row.replaceChildren(btn('Undo', { type: 'undo' }), ...(selected || held ? [btn('Put down', { type: 'release' })] : []));
    },
    finish(card) {
      count.textContent = 'Done';
      stepEl.textContent = 'The experiment is finished.';
      watch.replaceChildren();
      const c = el('div', 'card');
      c.append(el('h3', null, card.who), el('div', 'meta', [card.when, card.where].filter(Boolean).join(' · ')), el('p', null, card.why));
      extra.replaceChildren(c);
      row.replaceChildren(btn('Again', { type: 'restart' }), btn('Undo', { type: 'undo' }));
    },
    busy(b) { busyNow = b; for (const x of row.querySelectorAll('button')) if (x.classList.contains('primary')) x.disabled = b; },
    tip(text, x, y) { tipEl.textContent = text ?? ''; tipEl.classList.toggle('on', !!text); if (text) { tipEl.style.left = `${x}px`; tipEl.style.top = `${y}px`; } },
    hide(h = true) { root.hidden = h; tipEl.classList.remove('on'); },
    dispose() { root.remove(); tipEl.remove(); },
  };
}

/** What to watch for, as the end of "Watch for: …": its first letter lower-cased, unless it opens with a name or "I". */
export function seeText(see) {
  const t = String(see ?? '').trim();
  const first = t.split(/[\s,.:;']+/)[0] ?? '';
  if (!t || first === 'I' || PROPER.has(first) || (first.length > 1 && first === first.toUpperCase())) return t;
  return t.charAt(0).toLowerCase() + t.slice(1);
}
const PROPER = new Set(['Boyle', 'Newton', 'Hooke', 'Priestley', 'Cavendish', 'Black', 'Lavoisier', 'Volta', 'Davy', 'Faraday', 'Oersted', 'Ørsted', 'Sturgeon', 'Henry', 'Fahrenheit', 'Celsius', 'Musschenbroek', 'Franklin', 'Galileo', 'Torricelli', 'Nicholson', 'Carlisle']);
