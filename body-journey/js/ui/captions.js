// The caption: a small panel at the bottom of the screen that shows a fact (a title and one plain sentence) and fades away
// by itself after a while, or when tapped. DOM is made through `doc` so the timing can be tested without a browser.

export function createCaptions(root, { doc = globalThis.document } = {}) {
  const el = doc.createElement('div'); el.className = 'caption'; el.hidden = true;
  const title = doc.createElement('div'); title.className = 'caption-title';
  const text = doc.createElement('div'); text.className = 'caption-text';
  el.append(title, text);
  root.append(el);
  let left = 0, current = null;
  const hide = () => { left = 0; current = null; el.hidden = true; };
  el.addEventListener?.('pointerdown', (e) => { e.stopPropagation?.(); hide(); });
  return {
    el,
    /** Show {title, text} for `seconds` (default scales with the length of the text: a kid should have time to read it). */
    show(item, seconds) {
      title.textContent = item.title ?? '';
      text.textContent = item.text ?? '';
      current = item;
      left = seconds ?? Math.min(16, 5 + (item.text?.length ?? 0) / 14);
      el.hidden = false;
    },
    hide,
    update(dt) { if (left > 0) { left -= dt; if (left <= 0) hide(); } },
    get visible() { return !el.hidden; },
    get current() { return current; },
  };
}
