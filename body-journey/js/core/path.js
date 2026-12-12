// A smooth path through a list of 3-D points (uniform Catmull-Rom), read by arc length: at(t) is the point a fraction t of
// the way along its LENGTH, so a ship moved at constant speed in t really moves at constant speed. t is clamped to [0,1]
// (NaN counts as 0), so no progress value can overshoot the ends or give NaN. Pure maths: no three.js.

const SAMPLES = 48; // table samples per segment

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);

/** makePath(points: [x,y,z][]) -> {length, at(t) -> {pos: [x,y,z], dir: [x,y,z] (unit)}} */
export function makePath(points) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('makePath needs at least two points');
  const P = points.map((p) => [p[0], p[1], p[2]]);
  const n = P.length - 1; // segments
  // The ends are straight: a phantom point beyond each end mirrors its neighbour.
  const ctrl = (i) => (i < 0 ? sub(P[0].map((c) => c * 2), P[1]) : i > n ? sub(P[n].map((c) => c * 2), P[n - 1]) : P[i]);

  const coeffs = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl(i - 1), p1 = P[i], p2 = P[i + 1], p3 = ctrl(i + 2);
    coeffs.push([0, 1, 2].map((k) => ({
      a: 2 * p1[k], b: p2[k] - p0[k],
      c: 2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k], d: -p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k],
    })));
  }
  const evalAt = (i, u) => coeffs[i].map((q) => 0.5 * (q.a + q.b * u + q.c * u * u + q.d * u * u * u));
  const deriv = (i, u) => coeffs[i].map((q) => 0.5 * (q.b + 2 * q.c * u + 3 * q.d * u * u));

  // Arc-length table: cumulative length at each sample, and the (segment, u) it sits at.
  const table = [{ s: 0, i: 0, u: 0 }];
  let total = 0, prev = evalAt(0, 0);
  for (let i = 0; i < n; i++) {
    for (let j = 1; j <= SAMPLES; j++) {
      const u = j / SAMPLES, p = evalAt(i, u);
      total += len(sub(p, prev));
      table.push({ s: total, i, u });
      prev = p;
    }
  }

  const chord = sub(P[n], P[0]);
  const fallbackDir = len(chord) > 1e-9 ? chord.map((c) => c / len(chord)) : [0, 0, -1];

  function at(t) {
    const f = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : t === Infinity ? 1 : 0;
    const want = f * total;
    // Binary search the table for the interval holding `want`.
    let lo = 0, hi = table.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (table[mid].s <= want) lo = mid; else hi = mid; }
    const A = table[lo], B = table[hi];
    const k = B.s > A.s ? (want - A.s) / (B.s - A.s) : 0;
    // Where in the curve: each sample sits at g = segment + u, so interpolate g (this also crosses a segment boundary).
    const g = Math.min(n, Math.max(0, (A.i + A.u) + ((B.i + B.u) - (A.i + A.u)) * k));
    const seg = Math.min(n - 1, Math.floor(g)), u = g - seg;
    const pos = evalAt(seg, u);
    const d = deriv(seg, u), dl = len(d);
    const dir = dl > 1e-9 && Number.isFinite(dl) ? d.map((c) => c / dl) : fallbackDir;
    return { pos, dir };
  }

  return { length: total, at };
}
