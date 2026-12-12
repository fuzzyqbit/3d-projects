// The upgrade pick between waves: three big cards, one tap (or the 1 2 3 keys) to take one. DOM only; the choice of which three
// is core/defenders/upgrades.js (offerUpgrades). Works with a thumb: each card is a large button.

export function createUpgradePicker(root, { onPick, doc = globalThis.document } = {}) {
  const el = doc.createElement('div'); el.className = 'upg'; el.hidden = true;
  const card = doc.createElement('div'); card.className = 'upg-card';
  const h = doc.createElement('h2'); h.textContent = 'Wave cleared! Pick an upgrade';
  const row = doc.createElement('div'); row.className = 'upg-row';
  const note = doc.createElement('div'); note.className = 'upg-note'; note.textContent = 'Press 1, 2 or 3, or tap a card';
  card.append(h, row, note); el.append(card);
  root.append(el);
  let offers = [];
  const choose = (i) => { const u = offers[i]; if (!u) return; hide(); onPick?.(u); };
  function show(list, owned = {}) {
    offers = list.slice(0, 3);
    row.replaceChildren();
    offers.forEach((u, i) => {
      const b = doc.createElement('button'); b.type = 'button'; b.className = 'upg-opt';
      const lv = owned[u.id] || 0;
      b.innerHTML = '<span class="upg-key"></span><span class="upg-name"></span><span class="upg-text"></span><span class="upg-level"></span>';
      b.querySelector('.upg-key').textContent = String(i + 1);
      b.querySelector('.upg-name').textContent = u.name;
      b.querySelector('.upg-text').textContent = u.text;
      b.querySelector('.upg-level').textContent = `Level ${lv + 1} of ${u.max}`;
      b.addEventListener('click', () => choose(i));
      row.append(b);
    });
    el.hidden = false;
  }
  function hide() { el.hidden = true; }
  return {
    el, show, hide,
    get visible() { return !el.hidden; },
    /** A key press while the picker is up: 1, 2, 3 choose. Returns true if it took the key. */
    key(code) {
      if (el.hidden) return false;
      const i = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[code];
      if (i === undefined || !offers[i]) return false;
      choose(i);
      return true;
    },
    dispose() { el.remove(); },
  };
}
