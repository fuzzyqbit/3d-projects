// The Defenders on-screen furniture: back to hub, health (one pip per point), wave label and score, the boss's health bar, a hint
// line, a big banner for each wave, a red flash when hurt, and the win / lose card. Text comes from defenders/status.js.
import { waveLabel, hpFraction } from '../defenders/status.js';

export function createDefendersHud(root, { doc = globalThis.document } = {}) {
  const el = doc.createElement('div'); el.className = 'dh';
  el.innerHTML = `
    <button class="dh-back" type="button">&larr; Hub</button>
    <div class="dh-top"><div class="dh-wave"></div><div class="dh-score"></div></div>
    <div class="dh-boss" hidden><span>Giant H. pylori</span><div class="dh-boss-bar"><i></i></div></div>
    <div class="dh-hp" role="img" aria-label="health"></div>
    <div class="dh-hint"></div>
    <div class="dh-banner"><b></b><span></span></div>
    <div class="dh-hurt"></div>
    <div class="dh-result" hidden><div class="dh-result-card"><h2></h2><p></p><div class="dh-result-buttons"></div></div></div>`;
  root.append(el);
  const q = (s) => el.querySelector(s);
  let onBack = null, hpKey = '', last = {};
  q('.dh-back').addEventListener('click', () => onBack?.());
  const set = (key, node, text) => { if (last[key] !== text) { last[key] = text; node.textContent = text; } };
  let bannerTimer = 0;
  return {
    el,
    onBack(fn) { onBack = fn; },
    setHp(hp, maxHp) {
      const key = `${hp}/${maxHp}`;
      if (key === hpKey) return;
      hpKey = key;
      const box = q('.dh-hp');
      box.replaceChildren();
      for (let i = 0; i < maxHp; i++) { const p = doc.createElement('i'); if (i >= hp) p.className = 'off'; box.append(p); }
      box.classList.toggle('low', hpFraction(hp, maxHp) <= 0.34);
    },
    setWave(wave, count, boss) { set('wave', q('.dh-wave'), waveLabel(wave, count, boss)); },
    setScore(score) { set('score', q('.dh-score'), `Score ${score}`); },
    setBoss(frac, name) {
      const b = q('.dh-boss');
      b.hidden = frac == null;
      if (frac != null) q('.dh-boss-bar i').style.width = `${Math.round(Math.min(1, Math.max(0, frac)) * 100)}%`;
      if (name) set('bossname', b.querySelector('span'), name);
    },
    setHint(text) { const h = q('.dh-hint'); if (h.textContent !== (text ?? '')) h.textContent = text ?? ''; h.classList.toggle('on', !!text); },
    /** A big title in the middle for a moment ("Wave 2"), then it fades by itself. */
    banner(title, sub = '', seconds = 1.8) {
      const b = q('.dh-banner');
      b.querySelector('b').textContent = title; b.querySelector('span').textContent = sub;
      b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
      bannerTimer = seconds;
    },
    update(dt) { if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) q('.dh-banner').classList.remove('on'); } },
    hurtFlash() { const h = q('.dh-hurt'); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); },
    /** The win/lose card from resultCard(); onChoose(id) gets 'retry' or 'hub'. null hides it. */
    showResult(card, onChoose) {
      const r = q('.dh-result');
      r.hidden = !card;
      if (!card) return;
      q('.dh-result-card h2').textContent = card.title;
      q('.dh-result-card p').textContent = card.text;
      const row = q('.dh-result-buttons');
      row.replaceChildren();
      for (const b of card.buttons) {
        const e = doc.createElement('button'); e.type = 'button'; e.textContent = b.label; e.dataset.id = b.id;
        e.addEventListener('click', () => onChoose?.(b.id)); row.append(e);
      }
    },
    dispose() { el.remove(); },
  };
}
