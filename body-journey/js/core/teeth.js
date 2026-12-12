// The teeth: where each one stands and what shape its crown is. Pure maths (no three.js), so it is tested in node.
// One unit is about a centimetre: an upper central incisor is 0.85 wide, a molar 1.0, and the whole ring of 28 teeth
// (14 above, 14 below: two incisors, a canine, two premolars and two molars a side) fits in the first few units behind the
// lips. Each arch is a horseshoe: the incisors across the front, the molars round the side and further back.
//
// The arch is the curve S = S0 + K x^2 (s: how far back along the mouth, x: sideways from the midline), and the teeth are laid
// along it edge to edge by arc length. A tooth stands on the wall of the tube at (s, th): th is the angle round the tube from
// "up" (growing toward the right), so the upper arch has th near 0 and the lower one near PI.

/** The set (kind, crown width, crown height, thickness front to back), from the midline outward. */
const SET = {
  upper: [['incisor', 0.85, 1.05, 0.62], ['incisor', 0.66, 0.95, 0.58], ['canine', 0.78, 1.12, 0.8], ['premolar', 0.7, 0.8, 0.9], ['premolar', 0.68, 0.78, 0.9], ['molar', 1.0, 0.72, 1.0], ['molar', 0.98, 0.7, 1.0]],
  lower: [['incisor', 0.5, 0.95, 0.55], ['incisor', 0.56, 0.98, 0.6], ['canine', 0.7, 1.05, 0.75], ['premolar', 0.7, 0.8, 0.85], ['premolar', 0.72, 0.78, 0.9], ['molar', 1.08, 0.72, 1.0], ['molar', 1.06, 0.7, 1.0]],
};
const FRONT = { upper: 1.5, lower: 1.9 }; // s of the front of each arch (the upper teeth overbite the lower)
const CURVE = 0.62;                       // how sharply the arch bends back: S = front + CURVE x^2
const GAP = 0.03;                         // a hair between neighbours

/** No tooth reaches further back than this (units of s from the lips); a test holds the ring to it. */
export const TEETH_REACH = 7.4;

/** The distance along the arch from the midline to sideways position x. */
const arcTo = (x) => { const a = 2 * CURVE; return 0.5 * (x * Math.sqrt(1 + a * a * x * x) + Math.asinh(a * x) / a); };
/** The sideways position at arc length c (bisection: arcTo only grows). */
function xAt(c) {
  let lo = 0, hi = 8;
  for (let i = 0; i < 48; i++) { const mid = (lo + hi) / 2; if (arcTo(mid) < c) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/**
 * archTeeth({wallR}) -> [{arch: 'upper'|'lower', side: -1|1, index: 0..6 (from the midline), kind, width, height, thick, s, x, th}].
 * wallR is about how far the wall is from the middle of the tube there; it turns the sideways position into the angle th.
 */
export function archTeeth({ wallR = 2.9 } = {}) {
  const out = [];
  for (const arch of ['upper', 'lower']) {
    for (const side of [-1, 1]) {
      let c = GAP / 2;
      SET[arch].forEach(([kind, width, height, thick], index) => {
        const mid = c + width / 2, x = xAt(mid);
        const sinTh = Math.min(0.97, x / Math.max(wallR, 1e-3));
        const ang = Math.asin(sinTh);
        out.push({
          arch, side, index, kind, width, height, thick,
          s: FRONT[arch] + CURVE * x * x,
          x: side * x,
          th: arch === 'upper' ? side * ang : (side === 1 ? Math.PI - ang : -Math.PI + ang),
        });
        c += width + GAP;
      });
    }
  }
  return out;
}

const smooth01 = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/**
 * A point on a tooth crown. The crown is a rounded block (a superellipsoid) standing on y = 0 (the gum) with its biting
 * surface at y = height. lon is the angle round it (0..2PI), v the height fraction (0 gum, 1 tip), dims {width, height, thick}.
 * x runs along the arch, z across it. Incisors thin to a cutting edge, canines narrow to a point, premolars and molars have cusps.
 */
export function crownPoint(kind, lon, v, { width, height, thick }) {
  const vv = Math.min(1, Math.max(0, v));
  const e = 2 * vv - 1;
  // outline of the block in height: 0 at both ends, full across the middle, with a squarish shoulder
  const prof = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(e), 2.6)), 1 / 2.6);
  const c = Math.cos(lon), s = Math.sin(lon);
  // a superellipse in cross-section (exponent 3): fuller than an ellipse, like a tooth
  const k = Math.pow(Math.abs(c) ** 3 + Math.abs(s) ** 3, -1 / 3);
  let rx = (width / 2) * prof * k * c, rz = (thick / 2) * prof * k * s;
  let y = vv * height;
  if (kind === 'incisor') {
    rz *= 0.5 + 0.5 * (1 - vv * vv);              // thin cutting edge
    rx *= 0.82 + 0.18 * Math.min(1, vv * 1.4);    // a touch wider at the edge than the neck
  } else if (kind === 'canine') {
    rx *= 1 - 0.72 * Math.pow(vv, 1.4);           // narrows to a point
    rz *= 1 - 0.45 * Math.pow(vv, 1.4);
  } else if (kind === 'premolar') {
    y += 0.07 * height * Math.cos((2 * Math.PI * rx) / width) * smooth01((vv - 0.7) / 0.3);
  } else {
    y += 0.07 * height * Math.cos((2 * Math.PI * rx) / width) * Math.cos((2 * Math.PI * rz) / thick) * smooth01((vv - 0.7) / 0.3);
  }
  return [rx, Math.max(0, y), rz];
}
