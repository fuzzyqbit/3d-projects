// The hub: the first screen. Two big buttons (Journey, Body Defenders), made for a thumb as much as a mouse. A mode that
// is not registered yet shows as "coming soon" and does nothing. The live scene runs behind it (render/backdrop.js).

export const MODE_INFO = {
  journey: { title: 'Journey', blurb: 'Shrink down and ride through the body: the mouth, stomach and intestines, through the heart and up to the brain. Tap the glowing sparkles to learn how it works.', icon: '🫀' },
  defenders: { title: 'Body Defenders', blurb: 'Be a white blood cell. Dash, slam and swallow the germs that get in, in the stomach, the heart or the brain.', icon: '🛡️' },
};

import { organCards, loadProgress, browserStorage } from '../core/defenders/progress.js';

export function createHub(root, { onPick, doc = globalThis.document, storage = browserStorage(), unlockAll = false } = {}) {
  const el = doc.createElement('div'); el.className = 'hub'; el.hidden = true;
  const title = doc.createElement('div'); title.className = 'hub-title'; title.textContent = 'Body Journey';
  const sub = doc.createElement('div'); sub.className = 'hub-sub'; sub.textContent = 'Shrink down. Go inside the human body.';
  const cards = doc.createElement('div'); cards.className = 'hub-cards';
  const hint = doc.createElement('div'); hint.className = 'hub-hint';
  hint.innerHTML = '<span class="desk">Journey: mouse to look · W A S D to drift · F to carry on · click a sparkle to learn. Defenders: W A S D · Space dash · click slam · E engulf. M mutes</span><span class="tch">Drag to look · stick to move · tap a sparkle to learn · in Defenders, three buttons: dash, slam, engulf</span>';
  const organs = doc.createElement('div'); organs.className = 'hub-organs'; organs.hidden = true;
  el.append(title, sub, cards, organs, hint);
  root.append(el);

  /** Body Defenders asks where to play first: the organ cards (the stomach, the heart once the stomach is cleared, the brain once the heart is cleared). */
  function showOrgans() {
    const head = doc.createElement('div'); head.className = 'hub-organs-head';
    const back = doc.createElement('button'); back.type = 'button'; back.className = 'hub-organs-back'; back.textContent = '\u2190 Back';
    back.addEventListener('click', hideOrgans);
    const h = doc.createElement('span'); h.textContent = 'Where will you defend?';
    head.append(back, h);
    const row = doc.createElement('div'); row.className = 'hub-organs-row';
    for (const c of organCards(loadProgress(storage), { all: unlockAll })) {
      const b = doc.createElement('button'); b.type = 'button';
      const open = c.ready && !c.locked;
      b.className = `hub-card hub-organ${open ? '' : ' soon'}${c.cleared ? ' done' : ''}`;
      b.dataset.organ = c.id;
      b.innerHTML = '<span class="hub-icon"></span><span class="hub-name"></span><span class="hub-blurb"></span><span class="hub-badge" hidden></span>';
      b.querySelector('.hub-icon').textContent = c.icon;
      b.querySelector('.hub-name').textContent = c.title;
      b.querySelector('.hub-blurb').textContent = c.blurb;
      const badge = b.querySelector('.hub-badge');
      if (!c.ready) { badge.hidden = false; badge.textContent = 'Coming soon'; }
      else if (c.locked) { badge.hidden = false; badge.textContent = c.lockText; }
      else if (c.cleared) { badge.hidden = false; badge.textContent = `Cleared \u2713  Best ${c.best}`; badge.classList.add('good'); }
      if (open) b.addEventListener('click', () => onPick?.('defenders', { organ: c.id }));
      else b.setAttribute('aria-disabled', 'true');
      row.append(b);
    }
    organs.replaceChildren(head, row);
    cards.hidden = true; sub.hidden = true; organs.hidden = false;
  }
  function hideOrgans() { organs.hidden = true; cards.hidden = false; sub.hidden = false; }
  return {
    el,
    showHub(list) {
      cards.replaceChildren();
      for (const m of list) {
        const info = MODE_INFO[m.name] ?? { title: m.name, blurb: '', icon: '' };
        const b = doc.createElement('button');
        b.className = `hub-card${m.ready ? '' : ' soon'}`;
        b.type = 'button';
        b.innerHTML = `<span class="hub-icon">${info.icon}</span><span class="hub-name"></span><span class="hub-blurb"></span>${m.ready ? '' : '<span class="hub-badge">Coming soon</span>'}`;
        b.querySelector('.hub-name').textContent = info.title;
        b.querySelector('.hub-blurb').textContent = info.blurb;
        if (m.ready) b.addEventListener('click', () => (m.name === 'defenders' ? showOrgans() : onPick?.(m.name)));
        else b.setAttribute('aria-disabled', 'true');
        cards.append(b);
      }
      hideOrgans();
      el.hidden = false;
    },
    hideHub() { el.hidden = true; },
    showOrgans, hideOrgans,
  };
}
