// The Journey's on-screen furniture: back button, route bar (which organ, how far), facts learned, a hint line, the
// step-out task bar, a "return to ship" button, a fade for moving between scenes, and the end-of-slice panel.

export function createHud(root, { doc = globalThis.document } = {}) {
  const el = doc.createElement('div'); el.className = 'hud';
  el.innerHTML = `
    <button class="hud-back" type="button">&larr; Hub</button>
    <div class="hud-route"><div class="hud-route-name"></div><div class="hud-route-bar"><i></i></div></div>
    <div class="hud-facts"></div>
    <div class="hud-task" hidden><span class="hud-task-text"></span><div class="hud-task-bar"><i></i></div></div>
    <button class="hud-return" type="button" hidden>Back to the ship</button>
    <div class="hud-hint"></div>
    <div class="hud-finale" hidden><div class="hud-finale-card"><h2></h2><p></p><ul class="hud-recap" hidden></ul><div class="hud-finale-buttons"></div></div></div>
    <div class="hud-fade"></div>`;
  root.append(el);
  const q = (s) => el.querySelector(s);
  const back = q('.hud-back'), ret = q('.hud-return'), fade = q('.hud-fade');
  let onBack = null, onReturn = null;
  back.addEventListener('click', () => onBack?.());
  ret.addEventListener('click', () => onReturn?.());
  return {
    el,
    onBack(fn) { onBack = fn; }, onReturn(fn) { onReturn = fn; },
    setRoute(name, frac) { q('.hud-route-name').textContent = name; q('.hud-route-bar i').style.width = `${Math.round(Math.min(1, Math.max(0, frac)) * 100)}%`; },
    setFacts(n, total) { q('.hud-facts').textContent = `✦ ${n} / ${total}`; },
    setHint(text) { const h = q('.hud-hint'); if (h.textContent !== (text ?? '')) h.textContent = text ?? ''; h.classList.toggle('on', !!text); },
    setTask(text, frac) {
      const t = q('.hud-task');
      t.hidden = text == null;
      if (text != null) { q('.hud-task-text').textContent = text; q('.hud-task-bar i').style.width = `${Math.round(Math.min(1, Math.max(0, frac ?? 0)) * 100)}%`; }
    },
    showReturn(on) { ret.hidden = !on; },
    fade(on) { fade.classList.toggle('on', !!on); },
    showFinale(card) {
      const f = q('.hud-finale');
      f.hidden = !card;
      if (!card) return;
      q('.hud-finale-card h2').textContent = card.title;
      q('.hud-finale-card p').textContent = card.text;
      const recap = q('.hud-recap');
      recap.replaceChildren();
      recap.hidden = !card.recap?.length;
      for (const r of card.recap ?? []) {   // what you learned in each place: a name and a row of dots, one per fact
        const li = doc.createElement('li'), nm = doc.createElement('span'), dots = doc.createElement('span');
        nm.textContent = r.name; dots.className = 'hud-recap-dots';
        for (let i = 0; i < r.of; i++) { const d = doc.createElement('i'); if (i < r.got) d.className = 'on'; dots.append(d); }
        li.append(nm, dots); recap.append(li);
      }
      const row = q('.hud-finale-buttons');
      row.replaceChildren();
      for (const b of card.buttons) {
        const e = doc.createElement('button'); e.type = 'button'; e.textContent = b.label; e.addEventListener('click', b.fn); row.append(e);
      }
    },
    dispose() { el.remove(); },
  };
}
