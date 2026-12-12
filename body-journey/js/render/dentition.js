// The mouth's hard and soft furniture that is not part of the wall: the ring of teeth just behind the lips (28 small teeth in
// two horseshoe arches, with pink gums to hold them), and the uvula that hangs from the roof of the mouth at its back. Real
// proportions (core/teeth.js): the whole ring is a few units long, not the length of the mouth. Two draw calls: all the
// enamel merged into one mesh, the gums and uvula into another.
//
// The enamel is a hair translucent: warm cream at the neck, ivory in the middle, a cool glassy blue-white at the biting edge, with a
// pale rim glow where it is seen edge-on and a faint warm glow through it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { archTeeth, crownPoint } from '../core/teeth.js';
import { createTissueMaterial, shade } from './tissue.js';

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const SEG = { high: [14, 9], low: [10, 7], pi: [8, 5] }; // [round, up] for one crown

/** One crown as an indexed grid with a single point at each end, vertex-coloured from neck to edge. */
function crownGeometry(tooth, [lonN, latN], tint) {
  const dims = { width: tooth.width, height: tooth.height, thick: tooth.thick };
  const pos = [], col = [], uv = [], idx = [];
  const colourAt = (v) => {
    // neck: warm cream; body: ivory; edge: cool, glassy blue-white (strongest on incisors and canines, where enamel is thin)
    const edge = Math.pow(v, 2.2) * (tooth.kind === 'molar' || tooth.kind === 'premolar' ? 0.55 : 1);
    const neck = Math.pow(1 - v, 3);
    return [0.95 - 0.05 * edge + 0.02 * neck, 0.92 + 0.04 * edge - 0.05 * neck, 0.82 + 0.15 * edge - 0.1 * neck].map((c, i) => Math.min(1, c * tint[i]));
  };
  const push = (p, v) => { pos.push(p[0], p[1], p[2]); col.push(...colourAt(v)); uv.push(0, 0); };
  push(crownPoint(tooth.kind, 0, 0, dims), 0);                                      // the point at the neck
  for (let i = 1; i < latN; i++) for (let j = 0; j < lonN; j++) push(crownPoint(tooth.kind, (j / lonN) * Math.PI * 2, i / latN, dims), i / latN);
  push(crownPoint(tooth.kind, 0, 1, dims), 1);                                      // the point at the biting edge
  const ring = (i) => 1 + (i - 1) * lonN;                                            // first vertex of ring i (1..latN-1)
  for (let j = 0; j < lonN; j++) {
    const a = j, b = (j + 1) % lonN;
    idx.push(0, ring(1) + b, ring(1) + a);                                           // fan at the neck
    for (let i = 1; i < latN - 1; i++) { const p = ring(i), q = ring(i + 1); idx.push(p + a, p + b, q + a, p + b, q + b, q + a); }
    const last = ring(latN - 1), tip = 1 + (latN - 1) * lonN;
    idx.push(tip, last + a, last + b);                                               // fan at the edge
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * buildDentition({tube, tier, tissue, add, rand}) adds the teeth and gums to the world and returns {teeth, gums} (the meshes).
 * `tube` is the world's tube (buildTube) so each tooth can stand on the wall where it really is.
 */
export function buildDentition({ tube, tier, tissue, add, rand }) {
  const seg = SEG[tier] ?? SEG.low;
  const teeth = archTeeth({ wallR: 2.9 });
  const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const enamel = [], gumCurves = [];

  for (const arch of ['upper', 'lower']) {
    // The arch's teeth from the left molars round the front to the right ones, standing on the wall where they belong.
    const row = teeth.filter((t) => t.arch === arch).sort((a, b) => a.x - b.x).map((t) => {
      let th = t.th, w;
      for (let k = 0; k < 3; k++) { // the wall is not a perfect circle: nudge the angle so the tooth stands at its sideways position
        w = tube.wall(t.s / tube.length, th);
        const sinA = Math.min(0.97, Math.abs(t.x) / Math.max(w.r, 1e-3)), a = Math.asin(sinA);
        th = arch === 'upper' ? Math.sign(t.x || 1) * a : (t.x >= 0 ? Math.PI - a : -Math.PI + a);
      }
      return { t, w, p: v3(w.pos), n: v3(w.n) };
    });
    row.forEach((e, i) => {
      const a = row[Math.max(0, i - 1)].p, b = row[Math.min(row.length - 1, i + 1)].p;
      X.copy(b).sub(a);
      Y.copy(e.n);
      X.addScaledVector(Y, -X.dot(Y)).normalize();
      Z.crossVectors(X, Y);
      const base = e.p.clone().addScaledVector(Y, 0.28); // the crown rises out of the gum
      m.makeBasis(X, Y, Z).setPosition(base);
      const jitter = 0.97 + rand() * 0.06;
      const g = crownGeometry(e.t, seg, [0.93 * jitter, 0.93 * jitter, 0.93 * jitter * (0.97 + rand() * 0.03)]);
      g.applyMatrix4(m);
      enamel.push(g);
    });
    // the gum: a pink ridge along the necks of the teeth, a little beyond the last molar at each end
    const pts = row.map((e) => e.p.clone().addScaledVector(e.n, 0.02));
    const first = pts[0].clone().add(pts[0].clone().sub(pts[1]).normalize().multiplyScalar(0.6));
    const last = pts[pts.length - 1].clone().add(pts[pts.length - 1].clone().sub(pts[pts.length - 2]).normalize().multiplyScalar(0.6));
    gumCurves.push(new THREE.CatmullRomCurve3([first, ...pts, last]));
  }

  const gumPieces = gumCurves.map((c) => shade(new THREE.TubeGeometry(c, seg[0] * 8, 0.46, seg[0] <= 8 ? 6 : 8, false), [0.72, 0.27, 0.35]));

  // The uvula: a soft teardrop hanging from the roof of the mouth, at the back, where the soft palate ends.
  const tU = 0.335;
  const uv = tube.wall(tU, 0);
  const lathe = new THREE.LatheGeometry([[0, 0], [0.18, 0], [0.32, 0.3], [0.37, 0.8], [0.3, 1.3], [0.14, 1.7], [0, 1.85]].map(([r, y]) => new THREE.Vector2(r, y)), 10);
  shade(lathe, [0.62, 0.2, 0.28]);
  m.makeBasis(...(() => { const y = v3(uv.n), x = v3(uv.frame.right).addScaledVector(y, -v3(uv.frame.right).dot(y)).normalize(); return [x, y, new THREE.Vector3().crossVectors(x, y)]; })()).setPosition(v3(uv.pos).addScaledVector(v3(uv.n), -0.12));
  lathe.scale(0.85, 0.66, 0.85);
  lathe.applyMatrix4(m);
  gumPieces.push(lathe);

  const toothMat = createTissueMaterial({ ...tissue.base, veins: 0, bump: 0.04, uvK: 0.3, gloss: 110, spec: 1.1, rimK: 1.0, rim: 0xcfe4ff, glowK: 0.35, glow: 0xffd2b4, lit: 0.95, breath: 0, wave: undefined });
  const gumMat = createTissueMaterial({ ...tissue.base, veins: 0.18, bump: 0.2, uvK: 0.5, gloss: 70, spec: 0.6, rimK: 0.5, rim: 0xff8484, lit: 0.85, breath: 0, wave: undefined });

  const teethMesh = new THREE.Mesh(mergeGeometries(enamel, false), toothMat);
  const gumMesh = new THREE.Mesh(mergeGeometries(gumPieces.map((g) => { g.deleteAttribute('aT'); return g; }), false), gumMat);
  for (const mesh of [teethMesh, gumMesh]) mesh.frustumCulled = false;
  add(gumMesh, gumMat);
  add(teethMesh, toothMat);
  return { teeth: teethMesh, gums: gumMesh };
}
