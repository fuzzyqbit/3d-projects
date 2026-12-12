// The mission kit: what the Collectors leave in a world, and what marks a find and a healing.
// A mission's own art module (render/missions/<id>.js) dresses its world with these and with
// whatever of its own it needs; the kit only ever adds to a world (the plan's ruling 8).
//
// The Collectors' things are of one make, and meant to look wrong wherever they stand: sleek
// near-black casings with thin seams of cold violet light (the trim of their suits, art/collector.js),
// no wood, no rope, no rust. The time-guard's own marks are brass (a tag on each find) and the soft
// blue-white of the stun blaster (the ripple when a place heals). All original designs, made in code.
//
// Every prop is {group, update(t), setState('present' | 'found' | 'healed', instant?), state, gone,
// dispose()}, built standing at its group's origin on y = 0, a metre a unit, its front toward +z:
//   present  as the Collectors left it
//   found    the same, with a brass tag on a pin beside it (it faces whoever looks: face(camera))
//   healed   it fades out over HEAL_SECS and is `gone` (a board given a `truth` is set right instead)
// and has setScan(k 0..1) (its seams brighten as the scanner closes on it), setWrong(on) and tagAt.
//
// PURPLE FINDS (the owner's ruling). Every thing that does not belong, of the Collectors' make or of
// the place's own stone, wood and paper, shows violet in the agent's sight until he has found it:
// its lit surfaces are washed with the Collectors' violet and glow a little of themselves, so it is
// violet by day and at night (setWrong: the dressing says which props are finds), and a beacon
// stands at it, a low ring of violet light on the ground round it and a column of light over it
// that is seen from far off. Both brighten as the scanner closes, and both go when the thing is
// found (the brass tag takes over) and when the place heals. A board's lettering is washed under
// its ink, not over it, and the column begins above the thing, so writing can still be read.
// createMissionDress keeps a mission's props by anomaly and runs them; dressByRecord builds one
// from the kit keys in a mission record (`prop: 'lockCrate' | 'futureDevice:pump' | ...`).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from './paint.js';

/** The Collectors' violet (their trim's), the time-guard's brass, and the blue-white of a healing. */
export const KIT_TRIM = 0x7a44ff, KIT_BRASS = 0xb48c4a, KIT_HEAL = 0xa8e6ff;
/** How long the Collectors' things take to fade when a place heals (seconds). */
export const HEAL_SECS = 2;
export const DEVICE_KINDS = Object.freeze(['pump', 'motor', 'blower', 'clamp', 'collar', 'drone']);
export const SIGN_STYLES = Object.freeze(['stone', 'plank', 'notice', 'slate']);
/** How far off a mission's props are still drawn, by quality (metres). */
export const DRESS_FAR = Object.freeze({ high: 150, low: 80 });
/** The wash of a thing not yet found: how far its own colours go to violet, how much violet light of its own it has, and how much more with the scanner on it. */
export const WASH = Object.freeze({ tint: 0.7, glow: 0.42, scan: 0.6 });
/**
 * The beacon at a thing not yet found (metres): a ring of light `ring` in radius and `band` high on
 * the ground round it, and a column `tall` high beginning `over` above the thing; `scan`: how much
 * brighter with the scanner on it; `secs`: how long it takes to go when the thing is found.
 */
export const BEACON = Object.freeze({ ring: 1.15, band: 0.32, over: 0.9, tall: 10, r: 0.3, opacity: 0.62, scan: 0.6, secs: 0.6 });
const VIOLET = new THREE.Color(KIT_TRIM);
/** The Collectors' violet, as bright as a light of another colour was. */
const violetOf = (c) => VIOLET.clone().multiplyScalar(Math.max(c.r, c.g, c.b));
const CASE = 0x0e0d13, PI = Math.PI, TAU = PI * 2;

// ── What is alive: every geometry, material and texture the kit makes is counted until disposed.
const live = { geometries: 0, materials: 0, textures: 0 };
/** How many of the kit's geometries, materials and textures have not been disposed (a leak check). */
export const kitLive = () => ({ ...live });
function track(x) {
  const kind = x.isBufferGeometry ? 'geometries' : x.isMaterial ? 'materials' : 'textures';
  live[kind]++;
  const off = () => { live[kind]--; x.removeEventListener('dispose', off); };
  x.addEventListener('dispose', off);
  return x;
}

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r0, r1, h, seg = 12, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z);
const torus = (r, tube, seg = 20, arc = TAU, ts = 6) => new THREE.TorusGeometry(r, tube, ts, seg, arc);
const flat = (g) => g.rotateX(-PI / 2); // a ring or a plane laid on the ground
/** A soft round falloff, bright at the middle, nothing at the rim. */
function softDot(n = 32) {
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.min(1, Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2)), a = (1 - r) * (1 - r);
    data.set([255, 255, 255, Math.round(255 * a)], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** Light that is strongest at its foot and gone at its head (up a cylinder's side). */
function upFade(n = 32) {
  const data = new Uint8Array(n * 4);
  for (let y = 0; y < n; y++) data.set([255, 255, 255, Math.round(255 * (1 - y / (n - 1)) ** 0.6)], y * 4);
  const t = new THREE.DataTexture(data, 1, n, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** Fine lines of light, running up a wall of the cage. */
function scanLines(n = 32) {
  const data = new Uint8Array(n * 4);
  for (let y = 0; y < n; y++) { const a = y % 8 === 0 ? 255 : y % 8 === 1 ? 120 : 46; data.set([255, 255, 255, a], y * 4); }
  const t = new THREE.DataTexture(data, 1, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

/**
 * The frame every prop is built on: lists of geometry by material (merged into a mesh each when
 * done), materials that pulse, the brass tag, and the fading away. Exported for a mission's own prop
 * that has nothing of the Collectors' make to start from (a thing of the place's own stone and
 * wood: only the scanner's violet says it is wrong): put(material, geometry) with its M.solid(...),
 * then finish().
 */
export function propBase(name, { theirs = true, tagAt = [0.6, 0, 0.5], glow = KIT_TRIM } = {}) {
  const group = new THREE.Group(), body = new THREE.Group();
  group.name = name; body.name = 'body';
  group.add(body);
  const own = [], mats = [], glows = [], parts = new Map(), ticks = [];
  const keep = (x) => { own.push(track(x)); return x; };
  const mat = (m) => {
    keep(m);
    const lit = !!m.isMeshStandardMaterial; // what the violet wash is laid on (its own colour is kept to go back to)
    if (lit && m.map && !m.emissiveMap) m.emissiveMap = m.map; // a lettered face glows as it is lettered: ink stays darker than ground
    mats.push({ m, opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite, lit, color: m.color.clone() });
    return m;
  };
  const M = {
    /** The casing: near black, smooth, a little metallic. */
    dark: () => M._dark ?? (M._dark = mat(new THREE.MeshStandardMaterial({ color: CASE, roughness: 0.3, metalness: 0.6 }))),
    /** A seam of light: unlit, over 1 so it blooms where the page has bloom. `pulse(t)` scales it. */
    glow: (color = glow, pulse = null, k = 1.7) => { const m = mat(new THREE.MeshBasicMaterial({ color })); mats[mats.length - 1].glow = true; m.color.multiplyScalar(k); glows.push({ m, base: m.color.clone(), violet: violetOf(m.color), pulse }); return m; },
    /** Light in the air: additive, see-through, never hiding what is behind it. */
    haze: (color = glow, opacity = 0.1, map = null, pulse = null) => {
      const m = mat(new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      const rec = mats[mats.length - 1];
      if (pulse) ticks.push((t) => { rec.opacity = opacity * pulse(t); });
      return m;
    },
    /** Light standing in the air that shows by day as well as at night: see-through and unlit, but not additive (violet against a pale wall or a bright sky too). It brightens with the scanner. */
    veil: (color = glow, opacity = 0.5, map = null, pulse = null, scanK = 0, k = 1) => {
      const m = new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false });
      m.color.multiplyScalar(k); m.userData.air = true;
      mat(m);
      const rec = mats[mats.length - 1];
      ticks.push((t) => { rec.opacity = Math.min(1, opacity * (pulse ? pulse(t) : 1) * (1 + scanK * scan)); });
      return m;
    },
    solid: (color, rough = 0.85, metal = 0, map = null) => mat(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map })),
  };
  /** Geometry to be merged into one mesh of `material` (in `into`, the body by default). */
  const put = (material, geo, into = body) => {
    let byMat = parts.get(into); if (!byMat) parts.set(into, byMat = new Map());
    let list = byMat.get(material); if (!list) byMat.set(material, list = []);
    list.push(geo);
    return geo;
  };
  const sub = (nm, parent = body) => { const g = new THREE.Group(); g.name = nm; parent.add(g); return g; };
  /** Merge what was put: one mesh a material a group. */
  const finish = () => {
    for (const [into, byMat] of parts) for (const [material, list] of byMat) {
      const g = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (list.length > 1) for (const q of list) q.dispose();
      const mesh = new THREE.Mesh(keep(g), material);
      const air = material.blending === THREE.AdditiveBlending || !!material.userData.air;
      mesh.castShadow = !air && !material.isMeshBasicMaterial; mesh.receiveShadow = !air && !material.isMeshBasicMaterial;
      if (air) { mesh.renderOrder = 2; mesh.userData.noShadow = true; }
      into.add(mesh);
    }
    parts.clear();
    return prop;
  };

  // The brass tag of a find: a pin in the ground with a round tag at its head. Made when first needed.
  let tag = null, scan = 0, healAt = null, fade = 0, disposed = false, wrong = false, washed = 0;
  // The violet of a thing not yet found: on every lit surface, while it is a find and still only `present`.
  const wash = () => {
    const k = wrong && prop.state === 'present' ? WASH.glow + WASH.scan * scan : 0;
    if (k === washed) return;
    washed = k;
    for (const r of mats) {
      if (r.glow) continue; // (a seam's colour is set every frame: see update)
      r.m.color.copy(r.color);
      if (!r.lit) { if (k > 0) r.m.color.copy(violetOf(r.color)); continue; } // light in the air: the Collectors' violet, as bright as it was
      if (k > 0) r.m.color.lerp(VIOLET, WASH.tint);
      r.m.emissive.copy(VIOLET); r.m.emissiveIntensity = k;
    }
  };
  const makeTag = () => {
    tag = new THREE.Group(); tag.name = 'brass-tag';
    const g = mergeGeometries([cyl(0.008, 0.005, 0.86, 5, 0, 0.43, 0), new THREE.CylinderGeometry(0.075, 0.075, 0.012, 18).rotateX(PI / 2).translate(0, 0.95, 0), torus(0.075, 0.009, 18).translate(0, 0.95, 0), torus(0.018, 0.005, 8).translate(0, 0.875, 0)], false);
    const m = new THREE.MeshStandardMaterial({ color: KIT_BRASS, roughness: 0.42, metalness: 0.55 });
    own.push(track(g), track(m));
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true;
    tag.add(mesh);
    tag.position.set(...prop.tagAt);
    group.add(tag);
  };
  const setFade = (k) => {
    fade = k;
    for (const r of mats) {
      const see = k > 0 || r.transparent;
      if (r.m.transparent !== see) { r.m.transparent = see; r.m.needsUpdate = true; }
      r.m.opacity = r.opacity * (1 - k);
      r.m.depthWrite = k > 0 ? false : r.depthWrite;
    }
    body.visible = k < 1;
  };
  const prop = {
    group, body, theirs, tagAt, state: 'present', gone: false, stays: false,
    M, put, sub, keep, mat, finish, ticks,
    /** 'present' | 'found' | 'healed'. Healed fades over HEAL_SECS from the next update (at once with `instant`). */
    setState(state, instant = false) {
      if (disposed || !['present', 'found', 'healed'].includes(state)) return prop;
      prop.state = state;
      wash();
      if (state === 'found' && !tag) makeTag();
      if (tag) tag.visible = state === 'found';
      if (state === 'healed') {
        if (prop.onHealed) { prop.onHealed(true); return prop; } // set right, not taken away
        healAt = instant ? -Infinity : null; prop.healing = true;
        if (instant) { setFade(1); prop.gone = true; }
      } else {
        prop.onHealed?.(false);
        prop.healing = false; prop.gone = false; healAt = null;
        if (fade > 0) setFade(0);
      }
      return prop;
    },
    /** The scanner closing on it: 0..1. */
    setScan(k) { scan = Math.max(0, Math.min(1, k || 0)); wash(); },
    /** It is one of the things that do not belong (the dressing says so of every prop kept under an anomaly's id): violet until it is found. */
    setWrong(on = true) { wrong = !!on; wash(); return prop; },
    /** Turn the tag to whoever looks. */
    face(camera) {
      if (!tag || !tag.visible || !camera) return;
      const c = camera.position ?? camera;
      tag.rotation.y = Math.atan2(c.x - group.position.x, c.z - group.position.z) - group.rotation.y;
    },
    update(t) {
      if (disposed) return;
      if (prop.healing && !prop.gone) {
        if (healAt === null) healAt = t;
        const k = Math.min(1, Math.max(0, (t - healAt) / (prop.healSecs ?? HEAL_SECS)));
        setFade(k);
        if (k >= 1) prop.gone = true;
      }
      if (prop.gone) return;
      for (const f of ticks) f(t);
      for (const g of glows) g.m.color.copy(washed > 0 ? g.violet : g.base).multiplyScalar((g.pulse ? g.pulse(t) : 1) * (1 + 0.9 * scan));
      if (fade > 0 || ticks.length) for (const r of mats) r.m.opacity = r.opacity * (1 - fade);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const x of own) x.dispose();
      own.length = 0;
      group.removeFromParent();
    },
  };
  return prop;
}
const hum = (rate, depth = 0.25, ph = 0) => (t) => 1 - depth + depth * Math.sin(t * rate + ph);

/** A dark crate with a glowing lock: what the Collectors pack stolen things in. Front toward +z. */
export function lockCrate({ w = 0.9, h = 0.6, d = 0.6, glow = KIT_TRIM } = {}) {
  const P = propBase('lock-crate', { tagAt: [w / 2 + 0.16, 0, d / 2 + 0.12], glow });
  const dark = P.M.dark(), seam = P.M.glow(glow, hum(1.3, 0.12)), lock = P.M.glow(glow, hum(2.6, 0.3), 2.1);
  P.put(dark, box(w, h * 0.7, d, 0, h * 0.35 + 0.02, 0));
  P.put(dark, box(w, h * 0.28, d, 0, h * 0.86 + 0.02, 0)); // the lid, a hair's breadth above the seam
  P.put(seam, box(w - 0.012, 0.012, d - 0.012, 0, h * 0.71 + 0.02, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.put(dark, box(0.05, h + 0.012, 0.05, sx * (w / 2 - 0.016), h / 2 + 0.02, sz * (d / 2 - 0.016)));
  for (const sx of [-1, 1]) {
    P.put(dark, box(0.02, 0.03, d * 0.42, sx * (w / 2 + 0.03), h * 0.52, 0));
    for (const sz of [-1, 1]) P.put(dark, box(0.04, 0.03, 0.02, sx * (w / 2 + 0.012), h * 0.52, sz * d * 0.2));
    P.put(dark, box(w * 0.16, 0.02, d * 0.9, sx * w * 0.3, 0.01, 0)); // runners: it stands a finger off the ground
  }
  // the lock: a plate on the front, a ring of light with a bar across it, and its glow on the air
  const z = d / 2;
  P.put(dark, box(0.19, 0.24, 0.022, 0, h * 0.7, z + 0.011));
  P.put(lock, torus(0.055, 0.008, 20).translate(0, h * 0.7 + 0.02, z + 0.024));
  P.put(lock, box(0.012, 0.085, 0.008, 0, h * 0.7 + 0.02, z + 0.024));
  P.put(lock, box(0.07, 0.008, 0.006, 0, h * 0.7 - 0.075, z + 0.024));
  const dot = P.keep(softDot());
  P.put(P.M.haze(glow, 0.5, dot, hum(2.6, 0.3)), new THREE.PlaneGeometry(0.62, 0.62).translate(0, h * 0.7 + 0.02, z + 0.03));
  return P.finish();
}

/** A cage of light round a real thing the Collectors mean to take: four emitter posts, walls of scanning light. */
export function extractionFrame({ w = 3, h = 4, d = 3, opensAfter = null } = {}) {
  const P = propBase('extraction-frame', { tagAt: [w / 2 + 0.3, 0, d / 2 + 0.3] });
  const dark = P.M.dark(), post = P.M.glow(KIT_TRIM, hum(1.7, 0.15)), lines = P.keep(scanLines());
  lines.repeat.set(1, h * 2.2);
  const light = P.sub('light'), rail = P.M.glow(KIT_TRIM, hum(1.7, 0.2), 1.9), wall = P.M.haze(KIT_TRIM, 0.16, lines), sweep = P.M.glow(0xb9a2ff, null, 1.5);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * w / 2, z = sz * d / 2;
    P.put(dark, cyl(0.17, 0.2, 0.09, 10, x, 0.045, z));
    P.put(dark, cyl(0.04, 0.055, h, 8, x, h / 2, z));
    for (const y of [0.35, h * 0.5, h - 0.25]) P.put(dark, cyl(0.065, 0.065, 0.07, 8, x, y, z));
    P.put(post, cyl(0.022, 0.022, h * 0.84, 5, x - sx * 0.05, h * 0.5, z - sz * 0.05)); // a seam of light up the inner side
    P.put(post, cyl(0.05, 0.03, 0.08, 8, x, h + 0.04, z));
  }
  for (const s of [-1, 1]) {
    P.put(rail, box(w, 0.02, 0.02, 0, h, s * d / 2), light); P.put(rail, box(0.02, 0.02, d, s * w / 2, h, 0), light);
    P.put(wall, new THREE.PlaneGeometry(w, h).translate(0, h / 2, s * d / 2), light);
    P.put(wall, new THREE.PlaneGeometry(d, h).rotateY(PI / 2).translate(s * w / 2, h / 2, 0), light);
  }
  // the scanning band that climbs and falls, reading the thing inside
  const band = P.sub('band', light);
  for (const s of [-1, 1]) { P.put(sweep, box(w, 0.035, 0.012, 0, 0, s * d / 2), band); P.put(sweep, box(0.012, 0.035, d, s * w / 2, 0, 0), band); }
  let open = false, k = 0, last = null;
  P.ticks.push((t) => {
    const dt = last === null ? 0 : Math.min(0.2, Math.max(0, t - last)); last = t;
    k = open ? Math.min(1, k + dt / 0.9) : Math.max(0, k - dt / 0.9);
    light.visible = k < 1;
    light.scale.y = Math.max(0.001, 1 - k); // the walls drop into the ground
    lines.offset.y = -t * 0.35;
    band.position.y = h * (0.5 + 0.44 * Math.sin(t * 0.7));
  });
  P.opensAfter = opensAfter;
  /** The cage opens (the thing inside is free) or closes. */
  P.setOpen = (on = true) => { open = !!on; };
  P.onEncounterWon = (id) => { if (P.opensAfter && id === P.opensAfter) open = true; };
  return P.finish();
}

/**
 * One of the Collectors' machines, about `size` metres: a 'pump' (its hose runs off toward -z), a
 * 'motor', a 'blower' (it blows toward +x), a 'clamp' (its jaws round a beam along x at the
 * origin), a 'collar' (a ring lying round a post, a pipe or a boiler at the origin) or a 'drone'
 * (hovering at head height, watching).
 */
export function futureDevice(kind = 'pump', size = 1) {
  if (!DEVICE_KINDS.includes(kind)) return null;
  const P = propBase(`future-${kind}`, { tagAt: [0.55 * size, 0, 0.45 * size] });
  P.body.scale.setScalar(size);
  const dark = P.M.dark();
  if (kind === 'pump') {
    const ring = P.M.glow(KIT_TRIM, hum(11, 0.18), 1.9), lamp = P.M.glow(KIT_TRIM, hum(2.2, 0.4));
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; P.put(dark, cyl(0.035, 0.05, 0.1, 6, 0.26 * Math.cos(a), 0.05, 0.26 * Math.sin(a))); }
    const drum = P.sub('drum');
    P.put(dark, cyl(0.3, 0.33, 0.5, 20, 0, 0.35, 0), drum);
    P.put(dark, cyl(0.22, 0.3, 0.07, 20, 0, 0.635, 0), drum); // a flat stepped cap, with the works' housing on it
    P.put(dark, box(0.26, 0.1, 0.2, 0, 0.72, 0), drum);
    P.put(ring, torus(0.312, 0.011, 28).rotateX(PI / 2).translate(0, 0.5, 0), drum);
    P.put(ring, torus(0.328, 0.008, 28).rotateX(PI / 2).translate(0, 0.2, 0), drum);
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; P.put(ring, box(0.012, 0.2, 0.012, 0.318 * Math.sin(a), 0.35, 0.318 * Math.cos(a)), drum); }
    P.put(lamp, box(0.16, 0.012, 0.012, 0, 0.745, 0.102), drum);
    // the intake: a ribbed hose from the drum's side down and away along the ground (toward the water)
    const hose = new THREE.CatmullRomCurve3([[0, 0.3, -0.3], [0, 0.26, -0.55], [0.06, 0.07, -0.9], [-0.05, 0.05, -1.5], [0.04, 0.05, -2.1], [0, 0.02, -2.6]].map((p) => new THREE.Vector3(...p)));
    P.put(dark, new THREE.TubeGeometry(hose, 40, 0.05, 6));
    for (let i = 1; i < 9; i++) { const p = hose.getPoint(i / 9), d = hose.getTangent(i / 9); const g = torus(0.056, 0.01, 8, TAU, 4); g.lookAt(d); P.put(dark, g.translate(p.x, p.y, p.z)); }
    P.put(dark, cyl(0.07, 0.06, 0.12, 8).rotateX(PI / 2).translate(0, 0.3, -0.32), drum);
    // the outlet: a short spout with a lip of light
    P.put(dark, cyl(0.075, 0.075, 0.3, 10).rotateZ(PI / 2).translate(0.43, 0.3, 0), drum);
    P.put(dark, cyl(0.075, 0.075, 0.16, 10, 0.55, 0.24, 0), drum); // turned down at its end, over the channel
    P.put(dark, new THREE.SphereGeometry(0.078, 10, 8).translate(0.55, 0.3, 0), drum);
    P.put(ring, torus(0.078, 0.008, 14).rotateX(PI / 2).translate(0.55, 0.16, 0), drum);
    P.ticks.push((t) => { drum.position.y = 0.0025 * Math.sin(t * 46); }); // it hums
  } else if (kind === 'motor') {
    const ring = P.M.glow(KIT_TRIM, hum(7, 0.15), 1.9);
    P.put(dark, box(0.6, 0.06, 0.4, 0, 0.03, 0));
    for (const s of [-1, 1]) P.put(dark, box(0.05, 0.2, 0.34, s * 0.18, 0.15, 0));
    P.put(dark, cyl(0.2, 0.2, 0.52, 18).rotateZ(PI / 2).translate(0, 0.32, 0));
    for (const x of [-0.16, -0.05, 0.06]) P.put(dark, torus(0.205, 0.014, 20).rotateY(PI / 2).translate(x, 0.32, 0));
    P.put(ring, torus(0.2, 0.008, 22).rotateY(PI / 2).translate(0.2, 0.32, 0));
    P.put(dark, cyl(0.035, 0.035, 0.2, 8).rotateZ(PI / 2).translate(0.36, 0.32, 0));
    const rotor = P.sub('rotor');
    rotor.position.set(0.47, 0.32, 0);
    P.put(dark, cyl(0.15, 0.15, 0.03, 16).rotateZ(PI / 2), rotor);
    P.put(ring, torus(0.13, 0.008, 18).rotateY(PI / 2).translate(0.018, 0, 0), rotor);
    for (let i = 0; i < 3; i++) P.put(ring, box(0.008, 0.012, 0.24).rotateX(i * PI / 3).translate(0.018, 0, 0), rotor);
    P.ticks.push((t) => { rotor.rotation.x = t * 9; });
  } else if (kind === 'blower') {
    const ring = P.M.glow(KIT_TRIM, hum(5, 0.2), 1.9);
    P.put(dark, box(0.5, 0.5, 0.36, 0, 0.31, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.put(dark, cyl(0.03, 0.04, 0.07, 6, sx * 0.2, 0.035, sz * 0.13));
    P.put(dark, torus(0.17, 0.025, 22).translate(0, 0.33, 0.185));
    P.put(ring, torus(0.14, 0.007, 22).translate(0, 0.33, 0.19));
    P.put(dark, cyl(0.07, 0.14, 0.42, 12).rotateZ(-PI / 2).translate(0.44, 0.3, 0)); // the nozzle
    P.put(ring, torus(0.072, 0.007, 14).rotateY(PI / 2).translate(0.65, 0.3, 0));
    P.put(ring, box(0.3, 0.008, 0.006, 0, 0.53, 0.181));
    const fan = P.sub('fan');
    fan.position.set(0, 0.33, 0.17);
    for (let i = 0; i < 3; i++) P.put(dark, box(0.26, 0.05, 0.008).rotateX(0.5).rotateZ(i * PI / 3), fan);
    P.ticks.push((t) => { fan.rotation.z = t * 14; });
  } else if (kind === 'clamp') {
    const ring = P.M.glow(KIT_TRIM, hum(1.6, 0.25), 1.9);
    for (const s of [-1, 1]) {
      P.put(dark, torus(0.14, 0.03, 12, PI * 0.92, 6).rotateZ(s > 0 ? PI * 0.04 : PI * 1.04).rotateY(PI / 2)); // a jaw over the beam, a jaw under
      P.put(dark, box(0.12, 0.05, 0.05, 0, s * 0.15, 0.0));
    }
    P.put(dark, box(0.16, 0.36, 0.07, 0, 0, -0.17)); // the spine and the hinge
    P.put(ring, box(0.02, 0.3, 0.008, 0, 0, -0.21));
    P.put(dark, cyl(0.025, 0.025, 0.4, 8, 0, 0, 0.17)); // the bolt that shuts it
    P.put(ring, cyl(0.032, 0.032, 0.03, 8, 0, 0.2, 0.17));
    P.put(ring, cyl(0.032, 0.032, 0.03, 8, 0, -0.2, 0.17));
    P.tagAt[0] = 0.4 * size; P.tagAt[2] = 0.4 * size;
  } else if (kind === 'collar') {
    const band = P.M.glow(KIT_TRIM, hum(1.4, 0.2), 1.6);
    P.put(dark, torus(0.3, 0.05, 28, TAU, 8).rotateX(PI / 2));
    P.put(band, torus(0.252, 0.008, 28).rotateX(PI / 2));
    P.put(dark, box(0.14, 0.13, 0.1, 0, 0, 0.33)); // the clasp
    P.put(band, box(0.09, 0.012, 0.006, 0, 0, 0.382));
    const studs = P.sub('studs');
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) * TAU / 6, m = P.M.glow(KIT_TRIM, (t) => 0.35 + 0.65 * Math.max(0, Math.sin(t * 3 - a)) ** 3, 2.0);
      P.put(m, new THREE.SphereGeometry(0.02, 6, 4).translate(0.352 * Math.sin(a), 0, 0.352 * Math.cos(a)), studs);
    }
    P.tagAt[0] = 0.5 * size; P.tagAt[2] = 0.5 * size;
  } else {
    // a drone: a small pod hanging in the air with a ring round it and one eye, a faint cone of light under it
    const ring = P.M.glow(KIT_TRIM, hum(3, 0.2), 1.9), eye = P.M.glow(0xb9a2ff, hum(0.9, 0.3), 2.2), hover = P.sub('hover');
    P.put(dark, new THREE.SphereGeometry(0.17, 16, 10).scale(1, 0.62, 1), hover);
    P.put(dark, torus(0.3, 0.018, 28, TAU, 6).rotateX(PI / 2), hover);
    for (let i = 0; i < 3; i++) P.put(dark, box(0.012, 0.012, 0.14, 0, 0, 0.235).rotateY(i * TAU / 3), hover);
    P.put(ring, torus(0.3, 0.006, 28, TAU, 4).rotateX(PI / 2).translate(0, 0.02, 0), hover);
    P.put(eye, new THREE.SphereGeometry(0.04, 10, 8).translate(0, -0.03, 0.15), hover);
    const dot = P.keep(softDot());
    P.put(P.M.haze(KIT_TRIM, 0.09, null, hum(0.9, 0.3)), new THREE.ConeGeometry(0.55, 1.5, 16, 1, true).translate(0, -0.78, 0), hover);
    P.put(P.M.haze(KIT_TRIM, 0.22, dot, hum(0.9, 0.3)), flat(new THREE.PlaneGeometry(1.5, 1.5)).translate(0, 0.03 / size, 0));
    P.ticks.push((t) => { hover.position.y = (1.75 + 0.07 * Math.sin(t * 1.1)) / size; hover.rotation.y = t * 0.4; });
    hover.position.y = 1.75 / size;
  }
  return P.finish();
}

// ── Writing: a board, a slab, a bill or a slate, lettered as its age lettered things.
const SIGNS = {
  // cut capitals on pale stone (a Roman harbour)
  stone: { ground: '#cfc6b2', ink: '#5a4f42', edge: 0x9e9684, font: '600 {s}px "Trajan Pro", "Times New Roman", Times, serif', caps: true, spacing: 0.12, rough: 0.9 },
  // paint on a wooden board
  plank: { ground: '#7a5a38', ink: '#1c130c', edge: 0x4c3620, font: '700 {s}px Georgia, "Times New Roman", serif', caps: false, spacing: 0.02, rough: 0.85 },
  // a printed bill pasted up (the 1660s)
  notice: { ground: '#e6dcc0', ink: '#1a1612', edge: 0x5a4630, font: '{s}px "Hoefler Text", "Baskerville", Georgia, serif', caps: false, spacing: 0.01, rough: 0.95, rule: true },
  // chalk on a slate (a mine's tally)
  slate: { ground: '#2c3034', ink: '#dcd8cc', edge: 0x6a5238, font: '{s}px "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive', caps: false, spacing: 0.02, rough: 0.7 },
};
function paintSign(g, W, H, text, st) {
  g.fillStyle = st.ground; g.fillRect(0, 0, W, H);
  // the wear of the thing: grain, stains, chalk dust
  for (let i = 0; i < 90; i++) {
    const x = ((i * 97) % 101) / 101 * W, y = ((i * 57) % 89) / 89 * H;
    g.globalAlpha = 0.05; g.fillStyle = i % 2 ? '#000' : '#fff';
    g.fillRect(x, y, st === SIGNS.plank ? W * 0.3 : 6 + (i % 7) * 5, st === SIGNS.plank ? 1.5 : 2 + (i % 5));
  }
  g.globalAlpha = 1;
  const lines0 = String(st.caps ? text.toUpperCase() : text).split('\n');
  // wrap to the board, then size the letters to fill it
  let size = Math.floor(H * 0.3), lines = [];
  for (let pass = 0; pass < 8; pass++) {
    g.font = st.font.replace('{s}', size);
    lines = [];
    for (const raw of lines0) {
      let line = '';
      for (const word of raw.split(/\s+/)) {
        const tryLine = line ? `${line} ${word}` : word;
        if (line && g.measureText(tryLine).width * (1 + st.spacing) > W * 0.86) { lines.push(line); line = word; } else line = tryLine;
      }
      lines.push(line);
    }
    if (lines.length * size * 1.25 <= H * 0.84 && lines.every((l) => g.measureText(l).width * (1 + st.spacing) <= W * 0.9)) break;
    size = Math.floor(size * 0.84);
  }
  g.fillStyle = st.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = `${(size * st.spacing).toFixed(1)}px`;
  const y0 = H / 2 - (lines.length - 1) * size * 0.625;
  lines.forEach((l, i) => {
    if (st === SIGNS.stone) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillText(l, W / 2 + 1.5, y0 + i * size * 1.25 + 1.5); g.fillStyle = st.ink; } // the cut's lit edge
    g.fillText(l, W / 2, y0 + i * size * 1.25);
  });
  if (st.rule) { g.fillRect(W * 0.12, H * 0.07, W * 0.76, 2); g.fillRect(W * 0.12, H * 0.93 - 2, W * 0.76, 2); }
}
/**
 * Writing put up in a world: {w, h (metres), text, style: 'stone' | 'plank' | 'notice' | 'slate',
 * truth?, post? (the height of two posts under it; none: it hangs at the group's origin, to be set
 * against a wall, its face toward +z)}. With `truth` (what it really said) the board is the
 * place's own with its writing altered: healed, it reads the truth again and stays. Without, it is
 * the Collectors' and fades like the rest.
 */
export function signBoard({ w = 1.2, h = 0.7, text = '', style = 'plank', truth = null, post = 0 } = {}) {
  const st = SIGNS[style] ?? SIGNS.plank, y = post > 0 ? post + h / 2 : 0;
  const P = propBase('sign-board', { theirs: truth === null, tagAt: [w / 2 + 0.14, post > 0 ? 0 : -h / 2 - 0.9, 0.12] });
  const px = 256, W = Math.max(64, Math.round(px * w / Math.max(w, h))), H = Math.max(64, Math.round(px * h / Math.max(w, h)));
  P.text = text;
  const tex = P.keep(canvasTexture(W, (g) => paintSign(g, W, H, text, st), { wrap: false, h: H }));
  const repaint = (now) => { if (P.text === now) return; P.text = now; const c = tex.image; const g = c?.getContext?.('2d'); if (g) { paintSign(g, W, H, now, st); tex.needsUpdate = true; } };
  P.put(P.M.solid(0xffffff, st.rough, 0, tex), new THREE.PlaneGeometry(w, h).translate(0, y, 0.021));
  const edge = P.M.solid(st.edge, 0.85);
  P.put(edge, box(w + (style === 'notice' ? 0 : 0.05), h + (style === 'notice' ? 0 : 0.05), style === 'notice' ? 0.012 : 0.04, 0, y, style === 'notice' ? 0.012 : 0));
  if (post > 0) for (const s of [-1, 1]) P.put(edge, box(0.07, post + h, 0.07, s * (w / 2 - 0.08), (post + h) / 2, -0.055));
  if (truth !== null) { P.stays = true; P.onHealed = (on) => repaint(on ? truth : text); }
  return P.finish();
}

/** The outline of something gone: a wound in the place where a real thing stood, w by d on the ground and `h` high. */
export function timeScar({ w = 2, d = 1.2, h = 1 } = {}) {
  const P = propBase('time-scar', { tagAt: [w / 2 + 0.25, 0, d / 2 + 0.2], glow: 0xcbbcff });
  const edge = P.M.glow(0xcbbcff, hum(2.3, 0.3), 1.3), L = Math.min(0.4, w * 0.3, d * 0.3);
  // corner brackets on the ground, and at the height of what stood there
  for (const y of [0.02, h]) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * w / 2, z = sz * d / 2, t = y > 0.1 ? 0.016 : 0.03;
    P.put(edge, box(L, t, t, x - sx * L / 2, y, z)); P.put(edge, box(t, t, L, x, y, z - sz * L / 2));
    if (y < 0.1) P.put(edge, box(0.012, Math.min(0.3, h * 0.3), 0.012, x, Math.min(0.15, h * 0.15), z));
  }
  // where it stood: the air still holds its shape, faintly, and the ground is bare and dark under it
  const dot = P.keep(softDot());
  P.put(P.M.haze(0xcbbcff, 0.04, null, (t) => 0.7 + 0.3 * Math.sin(t * 1.3) * Math.sin(t * 0.37)), box(w, h, d, 0, h / 2 + 0.01, 0));
  P.put(P.M.haze(0xcbbcff, 0.22, dot, hum(0.8, 0.25)), flat(new THREE.PlaneGeometry(w * 1.5, d * 1.5)).translate(0, 0.03, 0));
  const bare = P.mat(new THREE.MeshBasicMaterial({ color: 0x0c0a10, transparent: true, opacity: 0.3, depthWrite: false, map: dot }));
  P.put(bare, flat(new THREE.PlaneGeometry(w * 1.25, d * 1.25)).translate(0, 0.012, 0));
  return P.finish();
}

/**
 * The beacon at a thing not yet found: a low ring of violet light on the ground round it and a
 * column of light over it, one mesh. It stands at its group's origin on the ground; `up` is how high
 * above the ground the thing itself is (the column begins BEACON.over above that, so it never
 * stands between the eye and a plaque or a notice). setState('healed') puts it out in BEACON.secs.
 */
export function beacon({ up = 0 } = {}) {
  const B = BEACON, P = propBase('beacon', { theirs: false });
  const light = P.M.veil(KIT_TRIM, B.opacity, P.keep(upFade()), hum(2.1, 0.15), B.scan, 1.5), y0 = Math.max(0, up) + B.over;
  P.put(light, new THREE.CylinderGeometry(B.ring, B.ring, B.band, 40, 1, true).translate(0, B.band / 2, 0));
  P.put(light, new THREE.CylinderGeometry(B.r * 2.2, B.r, B.tall, 10, 1, true).translate(0, y0 + B.tall / 2, 0));
  P.healSecs = B.secs;
  return P.finish();
}

/** A rift standing open where the Collectors come through: a tall thin oval of violet light, about 2r high. face(camera) turns it. */
export function rift(r = 1.2) {
  const P = propBase('rift', { tagAt: [r * 0.6, 0, 0] });
  const dot = P.keep(softDot()), flick = (t) => 0.78 + 0.16 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 23.1);
  const oval = P.sub('oval');
  P.put(P.M.haze(KIT_TRIM, 0.85, dot, flick), new THREE.PlaneGeometry(1.1 * r, 2.3 * r).translate(0, 1.2 * r, 0), oval);
  P.put(P.M.haze(0xe6dcff, 0.9, dot, flick), new THREE.PlaneGeometry(0.28 * r, 1.9 * r).translate(0, 1.2 * r, 0.01), oval);
  P.put(P.M.haze(KIT_TRIM, 0.45, dot, hum(1.9, 0.3)), flat(new THREE.PlaneGeometry(2.2 * r, 2.2 * r)).translate(0, 0.04, 0));
  P.ticks.push((t) => { oval.scale.x = 1 + 0.07 * Math.sin(t * 3.1); });
  const face = P.face;
  P.face = (camera) => { face(camera); if (!camera) return; const c = camera.position ?? camera; oval.rotation.y = Math.atan2(c.x - P.group.position.x, c.z - P.group.position.z) - P.group.rotation.y; };
  return P.finish();
}

/**
 * The ripple of a place healing: rings of blue-white light running out over the ground from a
 * soft glow, once. play(t0?) starts it (at the next update without t0); `done` when it is over.
 */
export function healRipple({ reach = 7 } = {}) {
  const P = propBase('heal-ripple', { theirs: false });
  const SECS = HEAL_SECS + 1, dot = P.keep(softDot());
  const rings = [0, 0.28].map((delay) => {
    const g = P.sub('ring'), m = P.M.haze(KIT_HEAL, 0.5);
    P.put(m, flat(new THREE.RingGeometry(0.965, 1, 56)).translate(0, 0.06, 0), g);
    return { g, m, delay };
  });
  const glowM = P.M.haze(KIT_HEAL, 0.5, dot), core = P.sub('core');
  P.put(glowM, flat(new THREE.PlaneGeometry(2, 2)).translate(0, 0.05, 0), core);
  let t0 = null, playing = false;
  P.body.visible = false;
  P.done = false;
  P.play = (at = null) => { t0 = at; playing = true; P.done = false; };
  P.setState = () => P; // it is the time-guard's: nothing of the Collectors' to tag or to heal
  P.update = (t) => {
    if (!playing) return;
    if (t0 === null) t0 = t;
    const k = (t - t0) / SECS;
    if (k >= 1) { playing = false; P.done = true; P.body.visible = false; return; }
    P.body.visible = k >= 0;
    for (const r of rings) {
      const u = Math.max(0, Math.min(1, (k - r.delay) / (1 - r.delay))), e = 1 - (1 - u) ** 2.2;
      r.g.scale.set(0.3 + reach * e, 1, 0.3 + reach * e);
      r.m.opacity = u <= 0 ? 0 : 0.5 * (1 - u) ** 1.3;
    }
    const s = 1.2 + reach * 0.55 * Math.min(1, k * 1.6);
    core.scale.set(s, 1, s);
    glowM.opacity = 0.4 * Math.sin(Math.PI * Math.min(1, k * 1.25)) ** 0.8;
  };
  return P.finish();
}

/** Stand a prop on the ground at (x, z), turned ry about the upright. Returns the prop. */
export function placeOn(ground, prop, x, z, ry = 0) {
  prop.group.position.set(x, ground?.heightAt ? ground.heightAt(x, z) : 0, z);
  prop.group.rotation.y = ry;
  return prop;
}

/** A kit prop by its key in a mission record (`prop: 'lockCrate' | 'extractionFrame' | 'futureDevice:<kind>' | 'signBoard' | 'timeScar' | 'rift'`), or null (`'own'`: the mission's art module makes it). */
export function kitProp(key, opts = {}) {
  const [name, kind] = String(key ?? '').split(':');
  if (name === 'lockCrate') return lockCrate(opts);
  if (name === 'extractionFrame') return extractionFrame(opts);
  if (name === 'futureDevice') return futureDevice(kind ?? 'pump', opts.size ?? 1);
  if (name === 'signBoard') return signBoard(opts);
  if (name === 'timeScar') return timeScar(opts);
  if (name === 'rift') return rift(opts.r ?? 1.2);
  return null;
}

/**
 * A mission's dressing in its world: {root, add(anomalyId, prop), props(id), beacon(id), setFound(id),
 * setHealed(on, instant?), update(t, camera, player, scanner), encounter(id, 'rifts' | 'won'),
 * setVisible(on), shown(), rifts, ripples, healed, dispose()}.
 * Every anomaly of the record has a beacon from the first (at its `look`, on the ground under it),
 * whoever makes its prop, and every prop added under an anomaly's id is washed violet (setWrong),
 * until that anomaly is found or the place heals.
 * group: what it is mounted on (the place's group); room: the world's room (its ground is
 * room.world.ground); def: the mission record; healed: the world was healed before (nothing of the
 * Collectors' is shown from the first frame).
 * scanner: {strength 0..1, id | null} (mission/anomalies.js scannerSignal): that anomaly's seams, wash and beacon brighten.
 */
export function createMissionDress(group, room, def, { quality = 'high', healed: healedBefore = false } = {}) {
  const root = new THREE.Group();
  root.name = 'mission-dress';
  group.add(root);
  const ground = room?.world?.ground ?? { heightAt: () => 0 };
  const all = [], found = new Set(), rifts = [], ripples = [];
  let healed = !!healedBefore, rippled = 0, lastT = 0;
  const far = DRESS_FAR[quality] ?? DRESS_FAR.high;
  const stateOf = (id) => (found.has(id) ? 'found' : 'present');
  // The beacons: one an anomaly, kept apart from the props (they are the scanner's, not the Collectors': `shown` never counts them).
  const beacons = new Map(); // anomaly id -> [beacon, ...] (one, unless the thing stands in several places)
  const lit = (id) => !healed && !found.has(id);
  const standBeacons = (id, points) => {
    for (const b of beacons.get(id) ?? []) b.dispose();
    beacons.set(id, points.map(([x, y, z]) => {
      const b = placeOn(ground, beacon({ up: y - ground.heightAt(x, z) }), x, z);
      root.add(b.group);
      if (!lit(id)) b.setState('healed', true);
      return b;
    }));
  };
  for (const a of def?.anomalies ?? []) {
    const x = a?.look?.[0] ?? a?.at?.[0], z = a?.look?.[2] ?? a?.at?.[1];
    if (a?.id != null && Number.isFinite(x) && Number.isFinite(z) && !beacons.has(a.id)) standBeacons(a.id, [[x, a.look?.[1] ?? -Infinity, z]]);
  }
  const dress = {
    root, ground,
    /** Keep a prop under an anomaly's id (several may share one; null: set dressing that is nobody's find). Returns the prop. */
    add(id, prop) {
      if (!prop) return null;
      all.push({ id: id ?? null, prop });
      root.add(prop.group);
      prop.setWrong?.(id != null);
      if (healed) prop.setState('healed', true); else if (id != null && found.has(id)) prop.setState('found');
      return prop;
    },
    props: (id) => all.filter((e) => e.id === id).map((e) => e.prop),
    /** The beacon at an anomaly (a kit prop: lit while that anomaly is not found and the place not healed), or null; beacons(id): all of them. */
    beacon: (id) => beacons.get(id)?.[0] ?? null,
    beacons: (id) => [...(beacons.get(id) ?? [])],
    /** A thing that stands in several places (two plates by two doors) has a beacon at each, not one between them: points [[x, y, z], ...], y the thing's own height. */
    placeBeacons(id, points) { if (beacons.has(id) && points?.length) standBeacons(id, points); },
    /** The player has marked this anomaly: its props take the brass tag. */
    setFound(id) {
      if (id == null) return;
      found.add(id);
      if (!healed) for (const e of all) if (e.id === id) e.prop.setState('found');
      for (const b of beacons.get(id) ?? []) b.setState('healed');
    },
    /** The timeline heals: everything of the Collectors' fades in HEAL_SECS under a ripple (at once, with no ripple, with `instant`). Off: as it was (a replay). */
    setHealed(on, instant = false) {
      healed = !!on;
      for (const e of all) e.prop.setState(healed ? 'healed' : stateOf(e.id), instant);
      for (const r of rifts) r.prop.setState('healed', instant);
      for (const [id, list] of beacons) for (const b of list) { if (lit(id)) b.setState('present'); else b.setState('healed', instant || found.has(id)); }
      if (healed && !instant) {
        const seenAt = new Set();
        for (const e of all) {
          const key = e.id ?? e.prop;
          if (seenAt.has(key)) continue;
          seenAt.add(key);
          const p = e.prop.group.position, rp = placeOn(ground, healRipple(), p.x, p.z);
          root.add(rp.group); rp.play(lastT + 0.12 * ripples.length);
          ripples.push(rp); rippled++;
        }
      }
      if (!healed) { for (const rp of ripples) rp.dispose(); ripples.length = 0; }
    },
    /** Once a frame. camera: THREE's; player: {x, y, z} or null. */
    update(t, camera = null, player = null, scanner = null) {
      lastT = t;
      const eye = camera?.position ?? player ?? null;
      for (const e of all) {
        const p = e.prop, g = p.group;
        // far off, a prop is not drawn (but a healing one still runs to its end)
        g.visible = !eye || p.healing || Math.hypot(eye.x - g.position.x, eye.z - g.position.z) < far;
        p.setScan?.(scanner && e.id != null && scanner.id === e.id ? scanner.strength : 0);
        p.update?.(t);
        if (g.visible) p.face?.(camera ?? player);
      }
      for (const [id, list] of beacons) for (const b of list) {
        b.group.visible = !b.gone && (!eye || Math.hypot(eye.x - b.group.position.x, eye.z - b.group.position.z) < far);
        b.setScan(scanner && scanner.id === id ? scanner.strength : 0);
        b.update(t);
      }
      for (let i = rifts.length - 1; i >= 0; i--) {
        const r = rifts[i];
        r.prop.update(t); r.prop.face(camera ?? player);
        if (r.prop.gone) { r.prop.dispose(); rifts.splice(i, 1); }
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].update(t);
        if (ripples[i].done) { ripples[i].dispose(); ripples.splice(i, 1); }
      }
    },
    /** A fight: 'rifts' stands a rift at each place the record's encounter lets Collectors in; 'won' closes them (and opens a cage that waits on this fight). */
    encounter(id, what) {
      const enc = (def?.encounters ?? []).find((e) => e.id === id);
      if (what === 'rifts') {
        if (!enc || healed || rifts.some((r) => r.enc === id)) return;
        for (const [x, z] of enc.rifts ?? []) { const p = placeOn(ground, rift(1.2), x, z); root.add(p.group); rifts.push({ enc: id, prop: p }); }
      } else if (what === 'won') {
        for (const r of rifts) if (r.enc === id) { r.prop.healSecs = 0.8; r.prop.setState('healed'); }
        for (const e of all) e.prop.onEncounterWon?.(id);
      }
    },
    /** Out of sight while the player is at a bench or in a yard (the props keep their state). */
    setVisible(on) { root.visible = !!on; },
    /** How many of the Collectors' things can still be seen (0 when healed, or hidden). */
    shown() { return root.visible ? all.filter((e) => !e.prop.gone && !(e.prop.stays && e.prop.state === 'healed')).length + rifts.filter((r) => !r.prop.gone).length : 0; },
    get rifts() { return rifts.map((r) => r.prop); },
    /** How many ripples have run (for checks). */
    get ripples() { return rippled; },
    get healed() { return healed; },
    dispose() {
      for (const e of all) e.prop.dispose();
      for (const r of rifts) r.prop.dispose();
      for (const rp of ripples) rp.dispose();
      for (const list of beacons.values()) for (const b of list) b.dispose();
      all.length = 0; rifts.length = 0; ripples.length = 0; beacons.clear();
      root.removeFromParent();
    },
  };
  return dress;
}

/**
 * The plain dressing of a mission record: each anomaly whose `prop` is a kit key gets that prop,
 * standing on the ground under its `look` point (turned by its `ry`, sized by its `propOptions`).
 * A mission's own art module starts from this (or from createMissionDress) and adds its own.
 */
export function dressByRecord(group, room, def, opts = {}) {
  const dress = createMissionDress(group, room, def, opts);
  for (const a of def?.anomalies ?? []) {
    const o = { ...(a.prop === 'extractionFrame' && a.look ? { h: Math.max(3, a.look[1] * 1.9) } : {}), ...(a.propOptions ?? {}) };
    const p = kitProp(a.prop, o);
    if (!p) continue;
    const at = a.look ? [a.look[0], a.look[2]] : a.at;
    dress.add(a.id, placeOn(dress.ground, p, at[0], at[1], a.ry ?? 0));
  }
  return dress;
}
