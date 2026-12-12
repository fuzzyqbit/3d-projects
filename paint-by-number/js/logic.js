// Paint by Number rules. Pure functions, no screen code.
// A picture is { id, name, w, h, palette: ["#rrggbb", ...], regions: [{ c, d, lx, ly, lr }, ...] }.
// Each region is one outlined shape: c is its colour number, d its outline (SVG path), and lx, ly, lr is where its
// number is written and how big it can be. Shapes are listed in drawing order and do not overlap.

export function parsePicture(pic) {
  if (!Array.isArray(pic.regions) || pic.regions.length === 0) throw new Error(`Picture ${pic.id}: no shapes`);
  for (const r of pic.regions) {
    if (!(r.c >= 0 && r.c < pic.palette.length)) throw new Error(`Picture ${pic.id}: unknown colour ${r.c}`);
    if (typeof r.d !== "string") throw new Error(`Picture ${pic.id}: a shape has no outline`);
  }
  return { id: pic.id, name: pic.name, w: pic.w, h: pic.h, palette: pic.palette, regions: pic.regions };
}

export const newProgress = (g) => g.regions.map(() => false);

export const canFill = (g, p, i, color) => i >= 0 && i < g.regions.length && !p[i] && g.regions[i].c === color;

// Returns new progress, or the same object when nothing changes.
export function fill(g, p, i, color) {
  if (!canFill(g, p, i, color)) return p;
  const next = p.slice();
  next[i] = true;
  return next;
}

// How many shapes of each colour are still unpainted.
export function remaining(g, p) {
  const left = g.palette.map(() => 0);
  g.regions.forEach((r, i) => { if (!p[i]) left[r.c]++; });
  return left;
}

// Stay on the current colour while it has shapes left, otherwise the next colour that does. -1 when done.
export function nextColor(g, p, current) {
  const left = remaining(g, p);
  if (left[current] > 0) return current;
  for (let i = 1; i <= left.length; i++) {
    const k = (current + i) % left.length;
    if (left[k] > 0) return k;
  }
  return -1;
}

export const isComplete = (g, p) => p.every(Boolean);

export const percent = (g, p) => Math.floor((p.filter(Boolean).length / g.regions.length) * 100);
