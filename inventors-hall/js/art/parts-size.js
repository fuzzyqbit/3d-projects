// Reading sizes out of the parts catalogue (docs/data/parts.json). Most catalogue sizes are
// strings written for people ("0.05-0.6 m diameter, 0.3-6 m long; default 0.15 m x 1.5 m",
// "about 30-40 cm across (est)", "21 in", "153 ft (46.6 m)"), so they are read like this:
//
// - The part's `params` win when they give a number in metres (diameter_m, length_m, size_m...),
//   and so do a guided invention's role params passed to partModel (opts.params).
// - Otherwise the size string: the clause after "default" if there is one, else the whole string.
// - A range ("30-40 cm") is read as its middle. Units: m, cm, mm, in, ft; "7 ft 10 in" adds up.
//   "20 x 8 x 4 cm" gives each number the unit at the end. A parenthesis repeating the size in
//   other units ("153 ft (46.6 m)") is ignored when the size outside it has a unit.
// - Counts ("40 cogs", "10 staves", "2 sheaves of 0.25 m") and litres ("10 L") are read alike.
// - Strings with no number ("matches its cylinder", "fits its pipe", "-", "") take their size from
//   the part they fit, as each part's entry says, and are marked as derived.
// Pure: no three.js, so the game and the tests can read sizes without building anything.

const UNIT = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048 };
const NUM = '(\\d+(?:\\.\\d+)?)';
const RANGE = `${NUM}(?:\\s*(?:-|–|to)\\s*${NUM})?`;

/** Midpoint of a number or a [lo, hi] range. */
export const mid = (v) => (Array.isArray(v) ? (v[0] + v[v.length - 1]) / 2 : v);

function compound(str) {
  // "7 ft 10 in" → metres written as "2.3876 m".
  return str.replace(new RegExp(`${NUM}\\s*ft\\s*${NUM}\\s*in\\b`, 'g'), (_, f, i) => `${(Number(f) * 0.3048 + Number(i) * 0.0254).toFixed(4)} m`);
}
function outsideParens(str) { return str.replace(/\([^)]*\)/g, ' '); }

/** Every length in a string, in metres, in order: [{v, lo, hi}] (v is the middle of a range). */
export function lengths(str) {
  if (typeof str !== 'string') return [];
  let s = compound(str);
  const read = (t) => {
    const out = [];
    // "20 x 8 x 4 cm": the unit belongs to every number.
    const dimRe = new RegExp(`${NUM}\\s*x\\s*${NUM}(?:\\s*x\\s*${NUM})?\\s*(mm|cm|m)\\b`, 'g');
    const taken = [];
    for (const m of t.matchAll(dimRe)) {
      const u = UNIT[m[4]];
      for (const n of [m[1], m[2], m[3]]) if (n) out.push({ v: Number(n) * u, lo: Number(n) * u, hi: Number(n) * u, at: m.index });
      taken.push([m.index, m.index + m[0].length]);
    }
    const re = new RegExp(`${RANGE}\\s*(mm|cm|m|in|ft)\\b`, 'g');
    for (const m of t.matchAll(re)) {
      if (taken.some(([a, b]) => m.index >= a && m.index < b)) continue;
      const u = UNIT[m[3]], lo = Number(m[1]) * u, hi = (m[2] ? Number(m[2]) : Number(m[1])) * u;
      out.push({ v: (lo + hi) / 2, lo, hi, at: m.index });
    }
    return out.sort((a, b) => a.at - b.at);
  };
  const outside = read(outsideParens(s));
  return outside.length ? outside : read(s);
}

/** The clause after "default", or the whole string. */
export function defaultClause(str) {
  if (typeof str !== 'string') return '';
  const i = str.toLowerCase().indexOf('default');
  if (i < 0) return str;
  return str.slice(i + 7).split(';')[0];
}

/** The first length in a size string (its default clause first), in metres, or null. */
export function parseLength(str) {
  const d = lengths(defaultClause(str));
  if (d.length) return d[0].v;
  const all = lengths(str);
  return all.length ? all[0].v : null;
}
/** All the lengths of the default clause (or the whole string). */
export const defaultLengths = (str) => { const d = lengths(defaultClause(str)); return d.length ? d.map((x) => x.v) : lengths(str).map((x) => x.v); };

/** A count before one of the words ("40 cogs"), from the default clause first. */
export function parseCount(str, words) {
  const w = words.join('|');
  for (const t of [defaultClause(str), str]) {
    const m = typeof t === 'string' && t.match(new RegExp(`(\\d+)\\s*(?:${w})\\b`));
    if (m) return Number(m[1]);
  }
  return null;
}
/** Litres ("5-20 L; default 10 L" → 10). */
export function parseLitres(str) {
  for (const t of [defaultClause(str), str]) {
    const m = typeof t === 'string' && t.match(new RegExp(`${RANGE}\\s*L\\b`));
    if (m) return m[2] ? (Number(m[1]) + Number(m[2])) / 2 : Number(m[1]);
  }
  return null;
}
/** A number from params (midpoint of a range), or the fallback. */
export function param(P, key, fallback) {
  const v = P?.[key];
  if (typeof v === 'number') return v;
  if (Array.isArray(v) && v.every((x) => typeof x === 'number')) return mid(v);
  return fallback;
}

/** A join's key: its kind, plus who it is with ("socket (with pipe-left: spout)" → "socket:pipe-left"). */
export function joinKey(str) {
  const m = String(str).match(/^([^()]+?)\s*(?:\((.*)\))?\s*$/);
  if (!m) return String(str).trim();
  const kind = m[1].trim();
  const w = m[2]?.match(/^with ([\w-]+)/);
  return w ? `${kind}:${w[1]}` : kind;
}
