// Mission 6's dressing, in the world `vault` (see index.js; createMissionDress is
// render/mission-kit.js's). Almost everything the mission shows is the world's own (the cases, the
// plinths, the engine, the stations: render/worlds/vault.js), so this module adds little and works
// the world's handles (on the userData of the group named `vault-moving`):
//   the labels      what the Collectors wrote on each case's plate, in their own lettering
//                   (render/world-kit/vault-kit.js), one small plate a case; a label goes dark when
//                   its thing goes home (right or wrong: what it said is put right on the screen
//                   and in the casebook, not on the plate)
//   a return        setFound(id): the thing leaves its case (`sendHome`) in a short flash of the
//                   time-guard's own blue-white light with the kit's ripple round the plinth, and
//                   the engine is loaded a tenth further (`setEngine({load})`)
//   the Curator     hold(pos, yaw): held at last, it kneels where it was stunned (the art's
//                   `captured`) while the engine is shut down, and is flashed home with the rest
//   the stations    station(id): a station worked dims
//   the end         setHealed(true): the engine stands (`setEngine({stopped})`), the Curator flashes
//                   out, the rifts close; then fold(k), k from 0 to 1 as the page counts it: the
//                   Vault folds out of time. Tall creases of light stand up beyond the galleries
//                   and close on the engine, turning as they come; the far city and the rift
//                   overhead are drawn in after them (the world's `vault-city` and `vault-rift`,
//                   shrunk about the engine); a column of light swells where they meet; and the
//                   page whites the last of it out and goes home
// Everything is given back when the dressing is thrown away (the built place is kept and used
// again): every thing in its case, the engine unloaded and running.
import * as THREE from 'three';
import { createMissionDress, healRipple, placeOn, HEAL_SECS } from '../mission-kit.js';
import { collectorsLettering, collectorsMark } from '../world-kit/vault-kit.js';
import { collector } from '../../art/collector.js';
import { CASES, CASE, STATIONS, ENGINE } from '../../worlds/vault.js';

const HAS_DOM = typeof document !== 'undefined' && typeof document.createElement === 'function';
const ROW_W = 512, ROW_H = 164;
/** How long a thing's flash home lasts, and how long the Curator's own figure waits for the fight's to go (render/actor-pose.js HELD_FOR). */
export const FLASH_SECS = 0.7, HOLD_AFTER = 7.8, FLASH_OUT = 0.6;
/** The fold: how many creases, how far out they stand up (beyond the galleries), how tall they are. */
export const FOLD = Object.freeze({ creases: 12, from: 150, to: 4, tall: 320, foot: -40 });

/** The labels' atlas: a row a label, two lines in the Collectors' capitals with their mark. Null where there is no canvas. */
function labelAtlas(labels) {
  if (!HAS_DOM) return null;
  const cv = document.createElement('canvas');
  if (!cv.getContext) return null;
  const H = 2 ** Math.ceil(Math.log2(labels.length * ROW_H));
  cv.width = ROW_W; cv.height = H;
  const g = cv.getContext('2d');
  if (!g?.fillRect) return null;
  labels.forEach((text, i) => {
    const y0 = i * ROW_H, lines = String(text).split('\n');
    g.fillStyle = '#0b0c14'; g.fillRect(0, y0, ROW_W, ROW_H);
    collectorsMark(g, 34, y0 + 36, 13, '#b9a4ff');
    lines.slice(0, 2).forEach((line, k) => {
      let size = k === 0 && lines.length > 1 ? 40 : 34;
      g.font = `300 ${size}px sans-serif`;
      const need = (g.measureText?.(line)?.width ?? line.length * size * 0.6) + size * 0.3 * (line.length - 1);
      if (need > ROW_W - 84) size *= (ROW_W - 84) / need;
      collectorsLettering(g, line, 62, y0 + (lines.length > 1 ? 44 + k * 62 : 82), size, { left: true, color: k === 0 ? '#efe8ff' : '#c4b2ff', weight: k === 0 ? 400 : 300 });
    });
    g.fillStyle = '#9d7dff'; g.fillRect(20, y0 + ROW_H - 14, ROW_W - 40, 2);
  });
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return { texture, uv: (i) => [0, 1 - ((i + 1) * ROW_H) / H, 1, 1 - (i * ROW_H) / H], dispose() { texture.dispose(); cv.width = cv.height = 1; } };
}

/** Mission 6's dressing: dressMission(group, room, def, quality) -> createMissionDress(...), with the Vault's own handles. */
export function dressMission(group, room, def, quality = 'high') {
  const dress = createMissionDress(group, room, def, { quality });
  const moving = group?.getObjectByName?.('vault-moving') ?? null, H = moving?.userData ?? {};
  const things = (def?.anomalies ?? []).filter((a) => a.kind === 'return'), of = things.length || 1;
  const caseOf = Object.fromEntries(CASES.map((c) => [c.id, c]));
  const own = [], home = new Set();
  const keep = (x) => { own.push(x); return x; };
  const root = new THREE.Group();
  root.name = 'vault-dress';
  dress.root.add(root);

  // ── The labels: a lit plate lying on each case's blank one.
  const atlas = labelAtlas(things.map((a) => a.label?.text ?? ''));
  const labelMat = keep(atlas
    ? new THREE.MeshBasicMaterial({ map: atlas.texture, toneMapped: false })
    : new THREE.MeshBasicMaterial({ color: 0x1a1830 }));
  const labels = {};
  things.forEach((a, i) => {
    const c = caseOf[a.id];
    if (!c) return;
    const g = keep(new THREE.PlaneGeometry(CASE.label.w * 0.94, CASE.label.h * 0.86));
    if (atlas) { const [u0, v0, u1, v1] = atlas.uv(i), uv = g.attributes.uv; uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0); }
    const m = new THREE.Mesh(g, labelMat);
    m.name = `label-${a.id}`;
    m.rotation.order = 'YXZ';
    m.rotation.set(-CASE.label.tilt, c.label.ry, 0);
    // proud of the blank plate by a hair, along the plate's own normal
    const n = new THREE.Vector3(0, 0, 1).applyEuler(m.rotation);
    m.position.set(c.label.at[0] + n.x * 0.02, c.label.at[1] + n.y * 0.02, c.label.at[2] + n.z * 0.02);
    m.userData.noShadow = true;
    root.add(m);
    labels[a.id] = m;
  });

  // ── A return: the flash in the glass, the ripple round the plinth, the engine's load.
  const flashGeo = keep(new THREE.SphereGeometry(0.5, 14, 10)), flashes = [], ripples = [];
  let started = false, now = 0, healed = false;
  const load = () => H.setEngine?.({ load: home.size / of, stopped: healed });
  function flashAt(c) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xdff0ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const m = new THREE.Mesh(flashGeo, mat);
    m.position.set(c.x, (c.tall ? CASE.tallFoot + CASE.tallGlass * 0.5 : CASE.foot + CASE.glass * 0.5), c.z);
    m.userData.noShadow = true; m.renderOrder = 3;
    root.add(m);
    flashes.push({ m, mat, t0: now });
    const rp = placeOn(dress.ground, healRipple({ reach: 3.2 }), c.x, c.z);
    root.add(rp.group); rp.play(now);
    ripples.push(rp);
  }
  const setFound = dress.setFound;
  dress.setFound = (id) => {
    setFound(id);
    const c = caseOf[id];
    if (!c || home.has(id)) return;
    home.add(id);
    H.sendHome?.(id, true);
    if (labels[id]) labels[id].visible = false;
    if (started && !healed) flashAt(c);
    load();
  };
  /** The things gone home (for checks). */
  dress.home = home;
  dress.labels = labels;

  // ── The stations: one worked goes dim (a dark cap over its lit top).
  const capGeo = keep(new THREE.BoxGeometry(1, 1, 1)), capMat = keep(new THREE.MeshStandardMaterial({ color: 0x0c0d14, roughness: 0.5, metalness: 0.4 }));
  const caps = {};
  dress.station = (id) => {
    const q = STATIONS.find((s) => s.id === id);
    if (!q || caps[id]) return;
    const m = new THREE.Mesh(capGeo, capMat);
    m.name = `station-done-${id}`;
    m.scale.set(q.w * 0.9, 0.05, q.d * 0.8);
    m.position.set(q.x, q.h + 0.03, q.z);
    m.rotation.y = q.ry;
    root.add(m);
    caps[id] = m;
  };

  // ── The Curator, held: on its knees where it was stunned, until the Vault goes.
  let held = null; // {fig, at (time it shows), out (time its flash-out began) | null}
  dress.hold = (pos, yaw = 0, { wait = HOLD_AFTER } = {}) => {
    if (held || healed || !pos) return;
    const fig = collector('curator');
    fig.object3D.position.set(pos.x ?? pos[0], pos.y ?? dress.ground.heightAt(pos.x ?? pos[0], pos.z ?? pos[1]), pos.z ?? pos[1]);
    fig.object3D.rotation.y = yaw;
    fig.object3D.visible = false;
    fig.setLit(1); // as every Collector is in the Vault (worlds/vault.js collectorsLit)
    fig.setPose('captured', 9);
    root.add(fig.object3D);
    held = { fig, at: started ? now + wait : -1, out: null };
  };
  Object.defineProperty(dress, 'held', { get: () => held?.fig ?? null });

  // ── The fold: the Vault drawn in on its engine as it leaves time.
  const city = group?.getObjectByName?.('vault-city') ?? null, halo = group?.getObjectByName?.('vault-rift') ?? null;
  const haloY = halo?.position.y ?? 0, [ex, ez] = ENGINE.centre;
  let folding = 0, foldable = false, fold = null;
  function buildFold() {
    const g = new THREE.Group();
    g.name = 'vault-fold';
    g.position.set(ex, 0, ez);
    const geo = keep(new THREE.PlaneGeometry(1, 1));
    const mat = keep(new THREE.MeshBasicMaterial({ color: 0xb79cff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const creases = [];
    for (let i = 0; i < FOLD.creases; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.name = 'crease'; m.userData.noShadow = true; m.frustumCulled = false; m.renderOrder = 2;
      g.add(m); creases.push(m);
    }
    const colMat = keep(new THREE.MeshBasicMaterial({ color: 0xf1ecff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const column = new THREE.Mesh(keep(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true)), colMat);
    column.name = 'fold-column'; column.userData.noShadow = true; column.frustumCulled = false; column.renderOrder = 2;
    column.position.y = FOLD.foot + FOLD.tall / 2;
    g.add(column);
    root.add(g);
    return { g, mat, creases, column, colMat };
  }
  /** The Vault folding out of time, k from 0 (the engine has just stopped) to 1 (gone). It never unfolds; nothing folds until the engine stands. */
  dress.fold = (k) => {
    if (!foldable) return;
    k = Math.max(0, Math.min(1, +k || 0));
    if (k <= folding) return;
    folding = k;
    fold ??= buildFold();
    const e = k * k * (3 - 2 * k), R = FOLD.to + (FOLD.from - FOLD.to) * (1 - k) ** 1.6, w = 2 + 9 * (1 - k);
    fold.creases.forEach((m, i) => {
      const a = (i / FOLD.creases) * Math.PI * 2 + k * 2.2 + (i % 2) * 0.11;
      m.position.set(Math.cos(a) * R, FOLD.foot + FOLD.tall / 2, Math.sin(a) * R);
      m.rotation.y = Math.PI / 2 - a + (i % 2 ? 0.5 : -0.5) * (1 - k); // each a leaf of the fold, shutting flat as it closes
      m.scale.set(w, FOLD.tall, 1);
    });
    fold.mat.opacity = Math.min(1, k * 6) * (0.22 + 0.5 * k);
    const cr = 0.8 + 9 * k * k;
    fold.column.scale.set(cr, FOLD.tall, cr);
    fold.colMat.opacity = 0.12 + 0.88 * e;
    if (city) { const sc = 1 - 0.9 * e; city.scale.setScalar(sc); city.position.set(ex * (1 - sc), 0, ez * (1 - sc)); }
    if (halo) { const hs = 1 - 0.94 * e; halo.scale.set(hs, 1, hs); halo.position.y = haloY - (haloY - 36) * e; }
  };
  Object.defineProperty(dress, 'folding', { get: () => folding });
  const unfold = () => {
    folding = 0; foldable = false;
    if (city) { city.scale.setScalar(1); city.position.set(0, 0, 0); }
    if (halo) { halo.scale.set(1, 1, 1); halo.position.y = haloY; }
    if (fold) { fold.g.removeFromParent(); fold = null; }
  };

  const setHealed = dress.setHealed, update = dress.update, dispose = dress.dispose;
  dress.setHealed = (on, instant) => {
    setHealed(on, instant);
    healed = !!on;
    if (healed && !instant) foldable = true; else unfold(); // (already gone when it was dressed: nothing to draw)
    if (healed && held && held.out === null) held.out = instant ? -Infinity : now;
    load();
  };
  dress.update = (t, camera, ...rest) => {
    update(t, camera, ...rest);
    now = t; started = true;
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i], k = (t - f.t0) / FLASH_SECS;
      if (k >= 1) { root.remove(f.m); f.mat.dispose(); flashes.splice(i, 1); continue; }
      const s = 0.4 + 2.2 * k;
      f.m.scale.set(s, s * 1.3, s);
      f.mat.opacity = 0.95 * (1 - k) ** 1.6;
    }
    for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].update(t); if (ripples[i].done) { root.remove(ripples[i].group); ripples[i].dispose(); ripples.splice(i, 1); } }
    if (held) {
      const h = held;
      if (h.out !== null) {
        const k = t - h.out;
        if (k >= FLASH_OUT) { root.remove(h.fig.object3D); h.fig.dispose(); held = null; } else { h.fig.object3D.visible = true; h.fig.setPose('flashOut', k); }
      } else if (t >= h.at) {
        h.fig.object3D.visible = true;
        h.fig.setPose('captured', 9 + t);
        if (camera) h.fig.object3D.update?.(camera);
      }
    }
  };
  dress.dispose = () => {
    for (const f of flashes) f.mat.dispose();
    for (const rp of ripples) rp.dispose();
    flashes.length = 0; ripples.length = 0;
    if (held) { held.fig.dispose(); held = null; }
    unfold();
    for (const id of home) H.sendHome?.(id, false);
    home.clear();
    H.setEngine?.({ load: 0, stopped: false });
    root.removeFromParent();
    for (const x of own) x.dispose();
    atlas?.dispose();
    dispose();
  };
  load();
  return dress;
}
export { HEAL_SECS };
