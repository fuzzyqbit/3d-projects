// Boyle's air pump (1660, built by Hooke) and Boyle's J-tube (1662).
//
// The pump: a brass barrel in an oak frame, its piston worked by a rack and a handle, under a big
// glass receiver with a brass stopcock in its lid. Inside, whatever Boyle tried: a lamb's bladder
// tied off with a little air (it swells as the air around it is drawn out), a lit candle (it dims
// and goes out), a ticking watch on a thread (its ticking grows faint), or a Torricelli tube of quicksilver
// cemented through the lid (its column falls towards the dish). Letting the air back in hisses.
//
// The J-tube: a tall glass tube bent into a J on a board, the short leg sealed. Quicksilver in the
// bend traps 12 inches of air (48 quarter-inch spaces); pour more into the long leg and the air
// shortens to 1/p of its space while the long leg stands (p − 1) × 29⅛ inches higher (Boyle's
// barometer that day). Built at full size: at four atmospheres the long leg is over 7 feet tall.
import * as THREE from 'three';
import { ORDER, glassPair, glassMeshes, shellGeometry, brass, brassDark, wood, woodDark, woodBox, mercuryMat, paper, cloth, iron } from './glass.js';
import { rng } from '../paint.js';

const INCH = 0.0254;
export const BAROMETER_IN = 29 + 2 / 16; // Boyle's reading the day of the J-tube trials

function wrinkled(seed) {
  const g = new THREE.SphereGeometry(1, 32, 20);
  const p = g.attributes.position, r = rng(seed);
  const base = new Float32Array(p.array);
  const bumps = Array.from({ length: 14 }, () => [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, 0.2 + r() * 0.3]);
  return { g, base, bumps };
}

/** createAirPump() -> {group, set(inside), pump(), letIn(), update(dt, t), candleTip, stopcock, dispose()}. Origin: its base on the bench. */
export function createAirPump() {
  const group = new THREE.Group();
  group.name = 'boyle-air-pump';
  // The frame: two oak uprights and a rail, standing on the bench.
  const W = 0.34;
  group.add(woodBox(woodDark(), W, 0.04, 0.2, 0, 0, 0));
  group.add(woodBox(woodDark(), 0.04, 0.34, 0.05, -W / 2 + 0.03, 0.04, 0), woodBox(woodDark(), 0.04, 0.34, 0.05, W / 2 - 0.03, 0.04, 0));
  group.add(woodBox(woodDark(), W, 0.04, 0.12, 0, 0.36, 0));
  // The brass barrel and its rack.
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 24), brass());
  barrel.position.set(0, 0.045 + 0.15, 0); group.add(barrel);
  for (const y of [0.06, 0.33]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.004, 6, 24).rotateX(Math.PI / 2), brassDark()); ring.position.set(0, y, 0); group.add(ring); }
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.22, 0.01), iron());
  rack.position.set(0, 0.03, 0.045); group.add(rack);
  // The handle: a crank on the frame's front.
  const crank = new THREE.Group();
  crank.position.set(0, 0.2, 0.11);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 16).rotateX(Math.PI / 2), iron());
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.01), iron()); arm.position.x = 0.08;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.06, 10).rotateX(Math.PI / 2), wood()); grip.position.set(0.16, 0, 0.03);
  crank.add(hub, arm, grip);
  group.add(crank);
  // The plate the receiver stands on, and the receiver: a great glass globe with a neck at the top.
  const plateY = 0.4;
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.016, 32), brass());
  plate.position.y = plateY + 0.008; group.add(plate);
  const R = 0.17, y0 = plateY + 0.016, cy = R * 0.75, TOP = 0.33;
  // The inner surface from the rim on the plate, round the globe, up the neck.
  const pts = [];
  const a0 = Math.asin(-cy / R), a1 = Math.acos(0.04 / R);
  for (let k = 0; k <= 28; k++) { const a = a0 + (k / 28) * (a1 - a0); pts.push([Math.cos(a) * R, cy + Math.sin(a) * R]); }
  pts.push([0.04, TOP]);
  const pair = glassPair({ tint: 0xe0ece4, edge: 0.5, base: 0.05 });
  const receiver = glassMeshes(ringShell(pts, 0.003), pair);
  receiver.position.y = y0; group.add(receiver);
  // The lid and stopcock at the top of the neck.
  const lidY = y0 + TOP;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 24), brass()); lid.position.y = lidY + 0.01; group.add(lid);
  const cock = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 10).rotateZ(Math.PI / 2), brass()); cock.position.set(0, lidY + 0.035, 0); group.add(cock);
  const key = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), brassDark()); key.position.set(0, lidY + 0.05, 0); group.add(key);

  // What can go inside.
  const inside = new THREE.Group(); inside.position.y = y0; group.add(inside);
  // The bladder: a pale, wrinkled sac tied at its neck.
  const bl = wrinkled(9);
  const bladderMat = new THREE.MeshPhysicalMaterial({ color: 0xa8805c, roughness: 0.48, sheen: 0.25, sheenColor: 0xd8b090, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const bladder = new THREE.Mesh(bl.g, bladderMat);
  bladder.position.y = 0.072;
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.002, 6, 12).rotateX(Math.PI / 2), cloth()); tie.position.y = 0.11;
  const bladderG = new THREE.Group(); bladderG.add(bladder, tie); inside.add(bladderG);
  // The candle on a little stand.
  const candleG = new THREE.Group();
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.09, 12), new THREE.MeshStandardMaterial({ color: 0xeee4cc, roughness: 0.6 }));
  candle.position.y = 0.045; candleG.add(candle);
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.008, 4), new THREE.MeshStandardMaterial({ color: 0x1a1208 })); wick.position.y = 0.094; candleG.add(wick);
  inside.add(candleG);
  // The watch on a thread.
  const watchG = new THREE.Group();
  const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.01, 24).rotateX(Math.PI / 2), brass());
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.021, 24), new THREE.MeshStandardMaterial({ color: 0xf0e8d8, roughness: 0.5 })); face.position.z = 0.0052;
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.016, 0.001).translate(0, 0.007, 0), blackish()); hand.position.z = 0.006;
  watchG.add(watch, face, hand);
  watchG.position.y = 0.15;
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.0004, 0.0004, TOP - 0.175, 4), cloth()); thread.position.y = 0.175 + (TOP - 0.175) / 2;
  const watchAll = new THREE.Group(); watchAll.add(watchG, thread); inside.add(watchAll);
  // The Torricelli tube: a dish of quicksilver and a tall tube through the lid, 29 inches of quicksilver standing in it.
  const tubeG = new THREE.Group();
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.02, 24), brassDark()); dish.position.y = 0.01;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.041, 24).rotateX(-Math.PI / 2), mercuryMat()); pool.position.y = 0.019;
  const tubeLen = 0.86;
  const tube = glassMeshes(new THREE.CylinderGeometry(0.006, 0.006, tubeLen, 12, 1, true), glassPair({ tint: 0xe4efe6, edge: 0.8 }));
  tube.position.y = 0.012 + tubeLen / 2;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 10).translate(0, 0.5, 0), mercuryMat()); column.position.y = 0.012;
  tubeG.add(dish, pool, tube, column);
  inside.add(tubeG);

  const parts = { bladder: bladderG, candle: candleG, watch: watchAll, tube: tubeG };
  let what = 'bladder', swell = 0, swellWant = 0, colH = BAROMETER_IN * INCH, colWant = colH, strokes = 0, crankA = 0, hiss = 0;
  const candleTip = new THREE.Vector3(0, y0 + 0.098, 0);
  const shape = () => {
    // The bladder fills out: wrinkles smooth away as it swells.
    const p = bl.g.attributes.position;
    const sz = 0.034 + swell * 0.03;
    for (let i = 0; i < p.count; i++) {
      const x = bl.base[i * 3], y = bl.base[i * 3 + 1], z = bl.base[i * 3 + 2];
      let w = 0;
      for (const [bx, by, bz, s] of bl.bumps) w += Math.max(0, x * bx + y * by + z * bz - 0.6) * s;
      const sag = (1 - swell * 0.82) * (0.18 * Math.max(0, y) + w * 0.6 + Math.sin(x * 9 + z * 7) * 0.05);
      const k = 1 - sag;
      p.setXYZ(i, x * k, y * k * (0.85 + swell * 0.15), z * k);
    }
    p.needsUpdate = true; bl.g.computeVertexNormals();
    bladder.scale.setScalar(sz);
  };
  shape();
  return {
    group, receiver, pair,
    candleTip, stopcock: new THREE.Vector3(0, lidY + 0.05, 0), centre: new THREE.Vector3(0, y0 + cy, 0),
    set(id) { what = id; for (const [k, g] of Object.entries(parts)) g.visible = k === id; },
    get what() { return what; },
    /** Work the pump (a few strokes). */
    pump() { strokes = 6; if (what === 'bladder') swellWant = 1; if (what === 'tube') colWant = 0.012; },
    /** Open the stopcock. */
    letIn() { hiss = 1; swellWant = 0; colWant = BAROMETER_IN * INCH; },
    get busy() { return strokes > 0 || Math.abs(swell - swellWant) > 0.01 || Math.abs(colH - colWant) > 0.002; },
    get hiss() { return hiss; },
    update(dt, t) {
      if (strokes > 0) {
        crankA += dt * Math.PI * 2 * 1.2;
        if (crankA > Math.PI * 2) { crankA -= Math.PI * 2; strokes--; }
        crank.rotation.z = crankA;
        rack.position.y = 0.03 + Math.sin(crankA) * 0.03;
      }
      // Each stroke takes a share of what is left: quick at first, then slower.
      const k = strokes > 0 ? 1 - Math.exp(-dt * 0.9) : 1 - Math.exp(-dt * (swellWant < swell ? 4 : 0.9));
      if (Math.abs(swell - swellWant) > 0.001) { swell += (swellWant - swell) * k; shape(); }
      const kc = 1 - Math.exp(-dt * (colWant > colH ? 6 : 0.7));
      colH += (colWant - colH) * kc;
      column.scale.y = Math.max(0.001, colH);
      hand.rotation.z = -Math.floor(t) * (Math.PI / 30);
      hiss = Math.max(0, hiss - dt);
    },
    dispose() { bl.g.dispose(); bladderMat.dispose(); },
  };
}
/** A lathe of a wall with thickness t from an open profile (no centre point): outside up, inside down. */
function ringShell(pts, t, seg = 56) {
  const out = pts.map(([r, y]) => new THREE.Vector2(r + t, y));
  const inn = pts.map(([r, y]) => new THREE.Vector2(r, y)).reverse();
  const g = new THREE.LatheGeometry([...out, ...inn, out[0].clone()], seg);
  g.computeVertexNormals();
  return g;
}
function blackish() { return new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 }); }

/**
 * createJTube() -> {group, setAtm(p), update(dt), dispose()}. Origin: the foot of its board on the
 * floor. The tube's bend is near the foot; the short sealed leg is 12 inches of air above it.
 */
export function createJTube() {
  const group = new THREE.Group();
  group.name = 'j-tube';
  const BOARD_H = 2.75, bendY = 0.22;
  group.add(woodBox(woodDark(), 0.32, 0.06, 0.24, 0, 0, 0.02));
  // The tall board, marked in inches up the long leg and in quarter inches by the short leg.
  const c = document.createElement('canvas'); c.width = 256; c.height = 2048;
  const g = c.getContext('2d');
  g.fillStyle = '#d9c8a4'; g.fillRect(0, 0, 256, 2048);
  g.strokeStyle = '#3a2610'; g.fillStyle = '#3a2610'; g.font = '22px Georgia';
  const pxPerM = 2048 / BOARD_H;
  for (let i = 0; i <= 100; i++) {
    const y = 2048 - (bendY + i * INCH) * pxPerM;
    if (y < 0) break;
    g.lineWidth = i % 12 === 0 ? 3 : 1.5;
    g.beginPath(); g.moveTo(150, y); g.lineTo(i % 6 === 0 ? 200 : 180, y); g.stroke();
    if (i % 12 === 0) g.fillText(String(i), 205, y + 8);
  }
  for (let s = 0; s <= 48; s++) {
    const y = 2048 - (bendY + s * INCH / 4) * pxPerM;
    g.lineWidth = s % 4 === 0 ? 2 : 1; g.beginPath(); g.moveTo(40, y); g.lineTo(s % 4 === 0 ? 70 : 58, y); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.26, BOARD_H, 0.03), [wood(), wood(), wood(), wood(), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), wood()]);
  board.position.set(0, 0.06 + BOARD_H / 2, -0.03); group.add(board);
  // The tube: two legs and the bend.
  const sx = -0.08, lx = 0.04, r = 0.006;
  const shortTop = bendY + 12 * INCH + 0.02;
  const glass = glassPair({ tint: 0xe4efe6, edge: 0.8 });
  const legS = glassMeshes(new THREE.CylinderGeometry(r, r, shortTop - bendY, 12, 1, true), glass); legS.position.set(sx, 0.06 + bendY + (shortTop - bendY) / 2, 0.005);
  const capS = glassMeshes(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass); capS.position.set(sx, 0.06 + shortTop, 0.005);
  const longTop = BOARD_H - 0.05;
  const legL = glassMeshes(new THREE.CylinderGeometry(r, r, longTop - bendY, 12, 1, true), glass); legL.position.set(lx, 0.06 + bendY + (longTop - bendY) / 2, 0.005);
  const bend = glassMeshes(new THREE.TorusGeometry((lx - sx) / 2, r, 10, 16, Math.PI).rotateZ(Math.PI), glass); bend.position.set((sx + lx) / 2, 0.06 + bendY, 0.005);
  group.add(legS, capS, legL, bend);
  // The quicksilver: in the bend, up the short leg, up the long leg.
  const hgMat = mercuryMat();
  const hgBend = new THREE.Mesh(new THREE.TorusGeometry((lx - sx) / 2, r * 0.8, 8, 16, Math.PI).rotateZ(Math.PI), hgMat); hgBend.position.copy(bend.position);
  const hgS = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 1, 10).translate(0, 0.5, 0), hgMat); hgS.position.set(sx, 0.06 + bendY, 0.005);
  const hgL = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 1, 10).translate(0, 0.5, 0), hgMat); hgL.position.set(lx, 0.06 + bendY, 0.005);
  group.add(hgBend, hgS, hgL);
  const airLen0 = 12 * INCH, base = 0.01;
  let p = 1, shown = 1;
  const place = () => {
    const air = airLen0 / shown;
    const sTop = base + (airLen0 - air);
    const diff = (shown - 1) * BAROMETER_IN * INCH;
    hgS.scale.y = Math.max(0.001, sTop); hgL.scale.y = Math.max(0.001, sTop + diff);
  };
  place();
  return {
    group,
    pourAt: new THREE.Vector3(lx, 0.06 + longTop + 0.02, 0.005),
    setAtm(atm) { p = atm; },
    get busy() { return Math.abs(shown - p) > 0.002; },
    update(dt) {
      if (Math.abs(shown - p) > 1e-4) { shown += (p - shown) * (1 - Math.exp(-dt * (p < shown ? 5 : 1.2))); place(); }
    },
    dispose() { tex.dispose(); board.material[4].dispose(); board.geometry.dispose(); },
  };
}
