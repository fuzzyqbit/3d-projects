// The light. (Adapted from Boarding Party's lighting.js.) Every fitting in a room (a gas lamp, a
// candle, a furnace mouth, a portal's glow) is a "lamp": a position, a colour and a power. A fixed
// pool of real lights follows the camera: the nearest lamps get point lights, the nearest few that
// can cast shadows get shadowed spot lights aimed down. Weights fade smoothly as lamps enter and
// leave the pool, so nothing pops; the pool never changes size, so no shader recompiles in play.
// Daylight through the hall's roof glazing (or a room's window) is one directional sun, always
// present (at zero when there is none), with a shadow map fitted to the room on high quality.
// Ambient light comes from an environment map made in code (PMREM of a small lit room) per
// "area": the hall, firelight, daylight, lamplight and the Vault. Fog gives the air some depth.
import * as THREE from 'three';
import { QUALITY } from './quality.js';

// Lamp powers in the room data are relative brightnesses; this sets them against the exposure.
const POWER = 0.15;

/** How often (every n frames) a shadowed spot's map is redrawn, for a camera at p. Pure. */
export function spotEvery(lamp, p) {
  const reach = lamp.range ?? 16;
  return Math.hypot(lamp.x - p.x, lamp.y - p.y, lamp.z - p.z) <= reach * 0.8 ? 2 : 6;
}

/**
 * How often (every n frames) the sun's shadow is redrawn. Pure. moved: the camera moved this frame
 * (the walker's own shadow is right under it: every frame, or it lags and steps behind his feet);
 * world: a world's sun, whose shadow box holds people walking and things turning (every other frame);
 * otherwise a room's still light (a few times a second).
 */
export function sunEvery({ moved = false, world = false } = {}) {
  return moved ? 1 : world ? 2 : 6;
}

/**
 * Which lamps the pool lights, and how strongly. Pure (tested in Boarding Party). Score is the
 * distance from the point of interest beyond a lamp's reach. Returns {points: [{lamp, k}],
 * spots: [{lamp, k}]} where k is the fraction of the lamp's power that light carries.
 */
export function pickLamps(lamps, x, y, z, nPoints, nSpots) {
  const scored = lamps.map((lamp) => ({ lamp, s: Math.max(0, Math.hypot(lamp.x - x, (lamp.y - y) * 0.5, lamp.z - z) - (lamp.reach ?? 0)) }));
  scored.sort((a, b) => a.s - b.s);
  const cut = scored.length > nPoints ? scored[nPoints].s : Infinity;
  const fade = (s) => (cut === Infinity ? 1 : Math.max(0, Math.min(1, (cut - s) / Math.max(2, cut * 0.35))));
  const shadowed = nSpots ? scored.filter((e) => e.lamp.shadow) : [];
  const cutS = shadowed.length > nSpots ? shadowed[nSpots].s : Infinity;
  const spotShare = (s) => (cutS === Infinity ? 1 : Math.max(0, Math.min(1, (cutS - s) / 1.5)));
  const spots = shadowed.slice(0, nSpots).map((e) => ({ lamp: e.lamp, k: spotShare(e.s) * fade(e.s) }));
  const inSpot = new Map(spots.map((e) => [e.lamp, spotShare(scored.find((o) => o.lamp === e.lamp).s)]));
  const points = scored.slice(0, nPoints).map((e) => ({ lamp: e.lamp, k: fade(e.s) * (1 - (inSpot.get(e.lamp) ?? 0)) }));
  return { points, spots };
}

// ── Environment maps: small rooms with glowing patches, blurred into reflections and ambient light.
function envScene(kind) {
  const s = new THREE.Scene();
  const basic = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.BackSide });
  const lit = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); s.add(o); return o; };
  if (kind === 'hall') {
    // A long timber hall: dark warm walls, a pale glazed roof, warm lamps down each side.
    box(30, 16, 50, 0, 8, 0, basic(0x2a2018));
    box(30, 0.2, 50, 0, 0.1, 0, lit(0x3a2a1c, 1));
    box(8, 0.2, 44, 0, 15.6, 0, lit(0xdfe6ee, 3.2));
    for (const x of [-12, 12]) for (const z of [-18, -9, 0, 9, 18]) box(0.6, 0.6, 0.6, x, 5, z, lit(0xffc27a, 6));
    for (const x of [-14.8, 14.8]) for (const z of [-15, 0, 15]) box(0.2, 5, 3, x, 3, z, lit(0x8a6a48, 0.7));
  } else if (kind === 'fire') {
    // A workroom with a fire at one end and daylight from above and the side: the fire is the
    // brightest thing in it, but the room's own colours, not the fire's, are most of what it sees.
    box(20, 8, 20, 0, 4, 0, basic(0x241c16));
    box(3, 2, 0.2, 0, 1.2, -9.8, lit(0xff7a28, 5));
    box(20, 0.2, 20, 0, 0.1, 0, lit(0x2e2218, 1));
    box(3, 0.2, 3, 4, 7.8, 0, lit(0xd8d4cc, 2.6));
    box(0.2, 3, 4, 9.8, 4, 2, lit(0xa8b4c4, 1.2));
  } else if (kind === 'day') {
    box(30, 14, 30, 0, 7, 0, basic(0x6a5640));
    box(30, 0.2, 30, 0, 0.1, 0, lit(0xb89a6a, 1.6));
    box(12, 0.2, 12, 0, 13.8, 0, lit(0xf4f0e8, 5));
    box(0.2, 6, 14, -14.8, 5, 0, lit(0x9ab8e0, 3));
  } else if (kind === 'vault') {
    // The Collectors' Vault: a dark hall of polished plate under a black sky, a slot of cold light
    // overhead, seams of violet light along the walls and one low down; nothing warm in it.
    box(40, 18, 40, 0, 9, 0, basic(0x0d0e16));
    box(40, 0.2, 40, 0, 0.1, 0, lit(0x10121a, 1));
    box(5, 0.2, 26, 0, 17.6, 0, lit(0xaebcff, 2.4));
    for (const x of [-19.8, 19.8]) { box(0.2, 0.5, 36, x, 8.6, 0, lit(0x7a44ff, 7)); box(0.2, 0.25, 36, x, 1.0, 0, lit(0x7a44ff, 4)); }
    for (const z of [-19.8, 19.8]) box(30, 0.5, 0.2, 0, 8.6, z, lit(0x7a44ff, 6));
  } else {
    // lamplight: a panelled room with a few warm points.
    box(16, 6, 16, 0, 3, 0, basic(0x1e160e));
    box(16, 0.2, 16, 0, 0.1, 0, lit(0x2a1c10, 1));
    for (const [x, z] of [[-4, -4], [4, 3], [0, 5]]) box(0.4, 0.4, 0.4, x, 2.4, z, lit(0xffb060, 7));
    box(0.2, 2, 3, 7.8, 3, 0, lit(0x6a7890, 0.8));
  }
  return s;
}
export const AREAS = {
  hall: { color: 0x1d1712, density: 0.012, env: 0.55 },
  fire: { color: 0x1a100a, density: 0.022, env: 0.4 },
  day: { color: 0x8a7860, density: 0.006, env: 0.75 },
  lamp: { color: 0x130e09, density: 0.02, env: 0.5 },
  vault: { color: 0x0c0a17, density: 0.006, env: 0.5 },
};

/**
 * The bounce light a figure picks up from a room: the hue of the room's sky and floor mixed, at a
 * strength nearly the same in every room (a little more where the room's fill is strong), so a
 * figure against a lamp or a window keeps its shape everywhere without glowing anywhere. Linear
 * RGB, into `out`; hemi is the HemisphereLight (its colours and intensity).
 */
export const FILL = { strength: 0.1, perHemi: 0.03, max: 0.15 };
export function fillFor(out, hemi) {
  out.copy(hemi.color).lerp(hemi.groundColor, 0.45);
  const peak = Math.max(out.r, out.g, out.b, 1e-4);
  const k = Math.min(FILL.max, FILL.strength + FILL.perHemi * Math.min(hemi.intensity, 1.5));
  return out.multiplyScalar(k / peak);
}

/**
 * Shadow settings. Depth bias is kept small and most of the offset is normal bias, which slides
 * the lookup along the surface normal: enough to clear a shadow-map texel on a curved surface (no
 * acne), little enough that a foot or a bench leg still meets its shadow (no peter-panning). The
 * shadow cameras' depth ranges are fitted tight (a spot's to its reach, the sun's to the room) so
 * the depth bias stands for millimetres, not centimetres.
 */
export const SHADOW = Object.freeze({
  spot: Object.freeze({ bias: -0.0002, normalBias: 0.025, radius: 3, near: 0.2 }),
  sun: Object.freeze({ bias: -0.00025, normalBias: 0.02, radius: 2, size: 2048 }),
});
/**
 * Where the sun sits and the depth its shadow camera spans for a room: dir (normalised, pointing
 * down), the room's horizontal half-size `half` and the height `top` the tallest caster reaches.
 * Returns {back, near, far}: the sun is `back` metres behind the room's middle along -dir.
 */
export function sunDepth(dir, half, top = 14) {
  const across = (Math.abs(dir.x) + Math.abs(dir.z)) * half * Math.SQRT2;
  const back = across + top * Math.abs(dir.y) + 2;
  return { back, near: 0.5, far: back + across + 1.5 };
}

export function createLighting(scene, renderer, quality = 'high') {
  const Q = QUALITY[quality];
  renderer.shadowMap.enabled = Q.spots > 0;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envs = {};
  for (const k of Object.keys(AREAS)) {
    const es = envScene(k);
    envs[k] = pmrem.fromScene(es, 0.04).texture;
    es.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  pmrem.dispose();
  scene.fog = new THREE.FogExp2(AREAS.hall.color, AREAS.hall.density);

  const group = new THREE.Group();
  group.name = 'light-pool';
  scene.add(group);
  const points = [], spots = [];
  for (let i = 0; i < Q.points; i++) { const l = new THREE.PointLight(0xffffff, 0, 12, 2); group.add(l); points.push(l); }
  for (let i = 0; i < Q.spots; i++) {
    const l = new THREE.SpotLight(0xffffff, 0, 16, 1.15, 0.4, 2);
    l.castShadow = true;
    l.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
    l.shadow.bias = SHADOW.spot.bias; l.shadow.normalBias = SHADOW.spot.normalBias; l.shadow.radius = SHADOW.spot.radius;
    l.shadow.camera.near = SHADOW.spot.near;
    group.add(l, l.target); spots.push(l);
  }
  // The sun (or sky) through the roof: always there, so shaders never change when it goes.
  const sun = new THREE.DirectionalLight(0xfff0dc, 0);
  sun.castShadow = Q.spots > 0;
  if (sun.castShadow) {
    sun.shadow.mapSize.set(SHADOW.sun.size, SHADOW.sun.size);
    sun.shadow.bias = SHADOW.sun.bias; sun.shadow.normalBias = SHADOW.sun.normalBias; sun.shadow.radius = SHADOW.sun.radius;
  }
  group.add(sun, sun.target);
  // A faint sky fill from above and the floor's bounce from below.
  const hemi = new THREE.HemisphereLight(0x9aa6b4, 0x3a2a1c, 0.12);
  group.add(hemi);

  let lamps = [], area = null, frame = 0;
  // A world's sun: its shadow box follows the camera (follow: metres either way), snapped to a grid so it does not shimmer.
  let follow = null;
  const sunAt = new THREE.Vector3(Infinity, 0, Infinity);
  const fill = new THREE.Color();
  const spotLamp = new Array(spots.length).fill(null);
  const fwd = new THREE.Vector3(), focus = new THREE.Vector3(), camWas = new THREE.Vector3(Infinity, 0, 0);
  const seen = new WeakSet();

  function setArea(a) {
    if (a === area || !AREAS[a]) return;
    area = a;
    scene.environment = envs[a];
    scene.environmentIntensity = AREAS[a].env;
    scene.fog.color.setHex(AREAS[a].color);
    scene.fog.density = AREAS[a].density;
  }
  /** Shadow casting and receiving for every lit, opaque mesh added to the scene. */
  function markCasters() {
    if (!Q.spots) return;
    for (const o of scene.children) {
      if (seen.has(o)) continue;
      seen.add(o);
      o.traverse((m) => {
        if (!m.isMesh || m.userData.noShadow) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        if (!mats.every((x) => (x.isMeshStandardMaterial || x.isMeshLambertMaterial) && !x.transparent)) return;
        m.receiveShadow = true;
        if (!m.userData.noCast) m.castShadow = true;
      });
    }
  }

  const out = {
    quality, Q, envs, sun, hemi,
    /** For checking: redraw the sun's shadow every n frames regardless (null: as sunEvery says). */
    sunEvery: null,
    /**
     * A room's light: lamps [{x, y, z, color, power, range?, reach?, shadow?, drop?, angle?, aim?}],
     * area (hall | fire | day | lamp), sun {dir: [x, y, z] pointing down at the floor, color,
     * intensity, box: [x0, z0, x1, z1] the room, height? its tallest point}, hemi {sky, ground, intensity}.
     */
    setRoom({ lamps: list = [], area: a = 'hall', sun: sn = null, hemi: hm = null, fog = null } = {}) {
      lamps = list;
      area = null; setArea(a);
      if (fog) { scene.fog.color.setHex(fog.color); scene.fog.density = fog.density; }
      follow = sn?.follow ? { half: sn.follow, dir: new THREE.Vector3(...sn.dir).normalize(), top: (sn.height ?? 14) + 4 } : null;
      sunAt.set(Infinity, 0, Infinity);
      for (const o of scene.children) seen.delete(o);
      if (sn && follow) {
        const dep = sunDepth(follow.dir, follow.half, follow.top);
        sun.color.setHex(sn.color ?? 0xfff0dc);
        sun.intensity = sn.intensity ?? 2;
        Object.assign(sun.shadow.camera, { left: -follow.half, right: follow.half, top: follow.half, bottom: -follow.half, near: dep.near, far: dep.far });
        sun.shadow.camera.updateProjectionMatrix();
        follow.back = dep.back;
      } else if (sn) {
        const [x0, z0, x1, z1] = sn.box ?? [-20, -20, 20, 20];
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, half = Math.max(x1 - x0, z1 - z0) / 2 + 2;
        const d = new THREE.Vector3(...sn.dir).normalize();
        const dep = sunDepth(d, half, (sn.height ?? 10) + 4);
        sun.position.set(cx - d.x * dep.back, -d.y * dep.back, cz - d.z * dep.back);
        sun.target.position.set(cx, 0, cz);
        sun.target.updateMatrixWorld();
        sun.color.setHex(sn.color ?? 0xfff0dc);
        sun.intensity = sn.intensity ?? 2;
        Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: dep.near, far: dep.far });
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.needsUpdate = true;
      } else sun.intensity = 0;
      if (hm) { hemi.color.setHex(hm.sky); hemi.groundColor.setHex(hm.ground); hemi.intensity = hm.intensity; }
      else { hemi.color.setHex(0x9aa6b4); hemi.groundColor.setHex(0x3a2a1c); hemi.intensity = 0.12; }
      fillFor(fill, hemi);
    },
    /** The bounce light a person in this room picks up from its walls and air (the inventor's fill and rim). */
    fill,
    /** Once a frame: move the pool to the lamps the camera looks at. flicker(lamp, t) -> 0..1.5. */
    update(camera, time = 0) {
      markCasters();
      const p = camera.position;
      camera.getWorldDirection(fwd);
      focus.copy(p).addScaledVector(fwd, 4);
      const pick = pickLamps(lamps, focus.x, focus.y, focus.z, points.length, spots.length);
      const flick = (lamp) => (lamp.flicker ? 1 + lamp.flicker * (Math.sin(time * 13.1 + lamp.x * 3) * 0.5 + Math.sin(time * 7.3 + lamp.z * 5) * 0.35 + Math.sin(time * 23.7) * 0.15) : 1);
      points.forEach((l, i) => {
        const e = pick.points[i];
        if (!e || e.k <= 0.001) { l.intensity = 0; return; }
        l.position.set(e.lamp.x, e.lamp.y, e.lamp.z);
        l.color.setHex(e.lamp.color);
        l.intensity = e.lamp.power * e.k * POWER * flick(e.lamp);
        l.distance = e.lamp.range ?? 12;
      });
      frame++;
      spots.forEach((l, i) => {
        const e = pick.spots[i];
        l.shadow.autoUpdate = false;
        if (!e || e.k <= 0.001) { l.intensity = 0; spotLamp[i] = null; return; }
        // Its shadow is redrawn every other frame while the camera is within the lamp's light (the
        // walker's own shadow moves with him there); from outside it, only a few times a second.
        const n = spotEvery(e.lamp, p);
        if (spotLamp[i] !== e.lamp || (frame + i + (n > 2 ? 1 + i : 0)) % n === 0) l.shadow.needsUpdate = true;
        spotLamp[i] = e.lamp;
        const { x, y, z } = e.lamp;
        l.position.set(x, y - (e.lamp.drop ?? 0.3), z);
        l.target.position.set(x + (e.lamp.aim?.x ?? 0), y - 5, z + (e.lamp.aim?.z ?? 0));
        l.target.updateMatrixWorld();
        l.color.setHex(e.lamp.color);
        l.intensity = e.lamp.power * e.k * POWER * flick(e.lamp);
        l.distance = e.lamp.range ?? 16;
        l.angle = Math.min(1.35, (e.lamp.angle ?? 1.15) + 0.1);
        l.shadow.camera.far = Math.min(l.distance, (e.lamp.y ?? 4) + 6);
      });
      // A world's sun keeps its shadow box round the walker: moved in 4 m steps, just ahead of the camera.
      if (follow) {
        const G = 4, cx = Math.round((p.x + fwd.x * follow.half * 0.45) / G) * G, cz = Math.round((p.z + fwd.z * follow.half * 0.45) / G) * G;
        if (cx !== sunAt.x || cz !== sunAt.z) {
          sunAt.set(cx, 0, cz);
          const d = follow.dir, y = Math.max(0, p.y - 1.6);
          sun.position.set(cx - d.x * follow.back, y - d.y * follow.back, cz - d.z * follow.back);
          sun.target.position.set(cx, y, cz);
          sun.target.updateMatrixWorld();
          sun.shadow.needsUpdate = true;
        }
      }
      // The sun's shadow changes when the scene does: every frame while the camera (and so the walker)
      // moves, every other frame in a world (its people), a few times a second in a still room.
      const moved = camWas.distanceToSquared(p) > 1e-6;
      camWas.copy(p);
      const n = out.sunEvery ?? sunEvery({ moved, world: !!follow });
      if (sun.castShadow) { sun.shadow.autoUpdate = false; if (frame % n === 0) sun.shadow.needsUpdate = true; }
    },
    get area() { return area; },
  };
  return out;
}
