// The opening scene's words: a caption, the ship's tag (a label that follows the ship while it is big, with its size), a
// progress line, and a Skip button that is always there. Clicking, tapping or pressing a key anywhere also skips (the journey
// listens for that; see onSkip). DOM is made through `doc` so it can be checked without a browser.

export function createIntroUi(root, { onSkip, doc = globalThis.document } = {}) {
  const el = doc.createElement('div'); el.className = 'intro';
  el.innerHTML = `
    <div class="intro-tag" hidden><span class="intro-tag-name">Your ship</span><span class="intro-tag-size"></span></div>
    <div class="intro-caption"><div class="intro-caption-title"></div><div class="intro-caption-text"></div></div>
    <div class="intro-bar"><i></i></div>
    <button class="intro-skip" type="button" aria-label="Skip the introduction">Skip &#9656;</button>
    <div class="intro-hint">Click, tap or press any key to skip</div>`;
  root.append(el);
  const q = (s) => el.querySelector(s);
  const tag = q('.intro-tag'), title = q('.intro-caption-title'), text = q('.intro-caption-text'), bar = q('.intro-bar i'), size = q('.intro-tag-size');
  q('.intro-skip').addEventListener('click', (e) => { e.stopPropagation?.(); onSkip?.(); });
  let last = { title: null, text: null, size: null };
  return {
    el,
    setCaption(c) {
      if (c.title !== last.title) { title.textContent = c.title; last.title = c.title; }
      if (c.text !== last.text) { text.textContent = c.text; last.text = c.text; }
    },
    /** Show the ship's tag at pixel (x, y) with `sizeText`, or hide it. */
    setTag(on, x = 0, y = 0, sizeText = '') {
      tag.hidden = !on;
      if (!on) return;
      tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      if (sizeText !== last.size) { size.textContent = sizeText; last.size = sizeText; }
    },
    setProgress(u) { bar.style.width = `${Math.round(Math.min(1, Math.max(0, u)) * 100)}%`; },
    dispose() { el.remove(); },
  };
}
