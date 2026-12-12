// The chemist's beam balance: a brass beam on a pillar, two pans hung on cords, and a long needle
// that stands upright when the pans balance. To weigh, the vessel goes on the left pan and brass
// weights on the right; the beam swings, its swings die away, and the needle settles at the
// middle mark. The reading (the lab's own grams) is written on a paper tag hung from the pillar.
import * as THREE from 'three';
import { brass, brassDark, wood, woodBox, paper } from './glass.js';

const ARM = 0.17, DROP = 0.2;

// Brass weights, largest first, as a box of weights held them (grams).
const SET = [500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1];
export function weightsFor(g) {
  const out = [];
  let left = Math.round(g * 10) / 10;
  for (const w of SET) while (left + 1e-6 >= w && out.length < 9) { out.push(w); left = Math.round((left - w) * 10) / 10; }
  return out;
}

function tagTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return { c, t };
}
function writeTag(tag, text) {
  const g = tag.c.getContext('2d');
  g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = 'rgba(90,60,30,0.35)'; g.lineWidth = 3; g.strokeRect(6, 6, 244, 116);
  g.fillStyle = '#2a1a0c'; g.font = 'italic 52px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 66);
  tag.t.needsUpdate = true;
}

/** createBalance() -> {group, panPos(side, out), weigh(grams), clear(), update(dt), dispose()}. Origin: the middle of its base. */
export function createBalance() {
  const group = new THREE.Group();
  group.name = 'balance';
  group.add(woodBox(wood(), 0.42, 0.03, 0.16, 0, 0, 0));
  const H = 0.44;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.014, H, 12), brass());
  pillar.position.y = 0.03 + H / 2; group.add(pillar);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.02, 16), brass()); foot.position.y = 0.04; group.add(foot);
  // The scale the needle reads against: a small brass arc on the pillar, above the pivot.
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.0016, 4, 24, Math.PI * 0.28), brassDark());
  arc.rotation.z = Math.PI / 2 - Math.PI * 0.14; arc.position.set(0, 0.03 + H + 0.012, -0.006); group.add(arc);
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.012, 0.002), brassDark()); mark.position.set(0, 0.03 + H + 0.012 + 0.085, -0.006); group.add(mark);
  // The beam: tapered brass, swinging about the pivot at the pillar's top.
  const beam = new THREE.Group();
  beam.position.y = 0.03 + H + 0.012;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(ARM * 2, 0.008, 0.006), brass());
  const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 16).rotateX(Math.PI / 2), brass());
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.1, 0.0016).translate(0, 0.05, 0), brassDark());
  needle.position.z = -0.002;
  beam.add(bar, boss, needle);
  for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), brass()); k.position.x = s * ARM; beam.add(k); }
  group.add(beam);
  // Pans on three cords each.
  const pans = {};
  for (const side of ['left', 'right']) {
    const p = new THREE.Group();
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.008, 28), brassDark());
    p.add(dish);
    const cordMat = new THREE.LineBasicMaterial({ color: 0x3a2a18 });
    const pts = [];
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 0.058, 0.004, Math.sin(a) * 0.058), new THREE.Vector3(0, DROP, 0)); }
    p.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), cordMat));
    group.add(p);
    pans[side] = { g: p, s: side === 'left' ? -1 : 1 };
  }
  // The weights on the right pan.
  const wGeo = new THREE.CylinderGeometry(1, 1, 1, 16);
  const weights = new THREE.InstancedMesh(wGeo, brass(), 9);
  weights.count = 0;
  weights.frustumCulled = false;
  pans.right.g.add(weights);
  // The paper tag.
  const tag = tagTexture();
  writeTag(tag, '');
  const tagMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.035), new THREE.MeshStandardMaterial({ map: tag.t, roughness: 0.9, side: THREE.DoubleSide }));
  tagMesh.position.set(0.02, 0.2, 0.016); tagMesh.rotation.z = -0.06; tagMesh.visible = false;
  group.add(tagMesh);

  let angle = 0, vel = 0, rest = 0;
  const m4 = new THREE.Matrix4();
  function place() {
    beam.rotation.z = angle;
    for (const p of Object.values(pans)) {
      p.g.position.set(Math.cos(angle) * ARM * p.s, beam.position.y + Math.sin(angle) * ARM * p.s - DROP, 0);
    }
  }
  place();
  return {
    group,
    /** Where a thing stands on a pan (local), following the swing. */
    panPos(side, out = new THREE.Vector3()) { return out.copy(pans[side].g.position).add(new THREE.Vector3(0, 0.004, 0)); },
    weigh(grams, { swing = 0.16 } = {}) {
      const list = weightsFor(grams);
      let y = 0.004;
      weights.count = list.length;
      list.forEach((w, i) => {
        const r = 0.006 + Math.cbrt(w) * 0.0042, h = r * 1.3;
        const x = list.length > 4 ? ((i % 3) - 1) * 0.026 : 0, z = list.length > 4 ? (Math.floor(i / 3) - 1) * 0.02 : 0;
        if (list.length <= 4) { m4.makeScale(r, h, r).setPosition(0, y + h / 2, 0); y += h; } else m4.makeScale(r, h, r).setPosition(x, 0.004 + h / 2, z);
        weights.setMatrixAt(i, m4);
      });
      weights.instanceMatrix.needsUpdate = true;
      writeTag(tag, `${grams >= 100 ? grams.toFixed(1) : grams.toFixed(2)} g`);
      tagMesh.visible = true;
      // The vessel goes on first: the left pan drops, then the weights bring it back to level.
      vel = 0; angle = swing; rest = 0;
    },
    clear() { weights.count = 0; tagMesh.visible = false; },
    get settled() { return Math.abs(angle - rest) < 0.004 && Math.abs(vel) < 0.01; },
    update(dt) {
      dt = Math.min(dt, 0.05);
      // A lightly damped pendulum about its balance point.
      const acc = -(angle - rest) * 26 - vel * 1.1;
      vel += acc * dt; angle += vel * dt;
      place();
    },
    dispose() { wGeo.dispose(); weights.dispose(); tag.t.dispose(); tagMesh.material.dispose(); tagMesh.geometry.dispose(); },
  };
}
