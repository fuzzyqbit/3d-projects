// Drawing a guided machine: every part's model (docs/js/art/parts.js) at its place, the ropes and
// chains along the solver's paths, the translucent ghost where the next part goes, and the run
// played back from the solver's bodies (gears turn, the beam rocks, water lifts), with the
// research's failure shown on the parts concerned. The fire, the melt, the river and the well are
// drawn from the process the guide keeps.
//
//   createMachineView(world, {quality, origin}) -> view
//     view.group                       add to the scene
//     view.sync()                      after any change to the world's items or joins
//     view.setGhost(ghost | null)      guide.js guideGhost(world)
//     view.setHighlight(ref | null)    the part the step wants (glows softly)
//     view.setHeld(ref | null)         the part in the inventor's hands
//     view.play(result) / stop()       run frames from guideRun
//     view.showFailure(result | null)  tint the parts a failure names
//     view.update(dt, t)               each frame
//     view.pick(raycaster) -> {ref, ghost?} | null
//     view.flyIn(ref, fromPose)        a part placed: it travels from the shelf to its place
//     view.dispose()
// Items carry their poses in the build's frame; `origin` places that frame in the room.
import * as THREE from 'three';
import { partModel, ROLE_SIZED } from '../art/parts.js';
import { familyMaterial, liquidMaterial } from '../art/materials.js';
import { buildGraph } from '../core/mech/graph.js';
import { solve } from '../core/mech/solve.js';
import { machine as runMachine } from '../core/runs.js';
import { hangFromArch, stakeOut, freeTail as ropeTail } from '../core/rope-paths.js';

const ROPE_KINDS = new Set(['rope', 'chain']);
const tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
const lerpPose = (a, b, u) => ({ pos: { x: a.pos.x + (b.pos.x - a.pos.x) * u, y: a.pos.y + (b.pos.y - a.pos.y) * u, z: a.pos.z + (b.pos.z - a.pos.z) * u }, quat: slerp(a.quat, b.quat, u) });
function slerp(a, b, u) { const q = new THREE.Quaternion(a.x, a.y, a.z, a.w); q.slerp(new THREE.Quaternion(b.x, b.y, b.z, b.w), u); return { x: q.x, y: q.y, z: q.z, w: q.w }; }
const ease = (u) => (u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u));

// Where an art model's own frame differs from the solver's (the mech frame), how to set it in.
// Parts that build to the role's own size (art/parts.js ROLE_SIZED: posts, frames, the crossbar and
// bob wall, the arch heads, the screw) go in as they are; a few older models the research gives
// other sizes than they were made to are still stretched to the solver's size on any axis far out.
function artFit(item, part, model) {
  const mech = part.mech;
  const out = { offset: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: new THREE.Vector3(1, 1, 1) };
  if (ROPE_KINDS.has(mech.kind) || ROLE_SIZED.has(part.defId)) return out;
  const box = new THREE.Box3().setFromObject(model.object3D);
  const s = box.getSize(new THREE.Vector3());
  const want = mech.size;
  for (const k of ['x', 'y', 'z']) {
    const r = want[k] / Math.max(1e-6, s[k]);
    if (r > 1.25 || r < 0.75) out.scale[k] = r;
  }
  return out;
}

/** The params a guided part's model is built from: the catalogue role's, then the build's own. */
export const roleParams = (part) => ({ ...(part.params || {}), ...(part.buildParams || {}) });

// A stand-in when a part has no model: a box of its solver size in a material that suits it.
function standIn(mech) {
  const m = String(mech.material || '');
  const fam = /iron|steel/.test(m) ? 'iron' : /bronze|brass|copper|tin/.test(m) ? 'cuprous' : /leather|hide/.test(m) ? 'leather' : /stone|masonry|granite|basalt|sandstone|brick/.test(m) ? 'stone' : /clay|mud|earth|pottery/.test(m) ? 'earth' : 'wood';
  const g = new THREE.BoxGeometry(mech.size.x, mech.size.y, mech.size.z);
  const mesh = new THREE.Mesh(g, familyMaterial(fam));
  mesh.castShadow = mesh.receiveShadow = true;
  return { object3D: mesh, movers: {}, moving: null, setGlow: null, liquids: {}, dispose() { g.dispose(); } };
}

export function createMachineView(world, { origin = { x: 0, y: 0, z: 0 } } = {}) {
  const group = new THREE.Group();
  group.name = 'machine';
  group.position.set(origin.x, origin.y, origin.z);
  const inv = world.guide.inv;
  const partOf = (ref) => inv.parts.find((p) => p.ref === ref);
  const views = new Map(); // ref -> {holder, model, fit, item, part, rope?}
  const ropeLines = new Map(); // ref -> mesh
  const ropeMat = familyMaterial('fibre');
  const chainMat = familyMaterial('iron');
  let ghost = null, ghostRef = null, highlight = null, held = null, playing = null, failure = null, staticRopes = {};
  const flights = new Map();
  const extras = buildExtras(inv, group);

  for (const item of world.items) {
    const part = partOf(item.id);
    if (!part) continue;
    let model;
    try { model = partModel(part.defId, { params: item.params ?? roleParams(part), ref: part.ref }); } catch { model = standIn(part.mech); }
    const holder = new THREE.Group();
    holder.name = `part-${item.id}`;
    const inner = new THREE.Group();
    const fit = artFit(item, part, model);
    inner.position.copy(fit.offset);
    inner.quaternion.copy(fit.quat);
    inner.scale.copy(fit.scale);
    inner.add(model.object3D);
    holder.add(inner);
    holder.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.ref = item.id; } });
    group.add(holder);
    views.set(item.id, { holder, inner, model, fit, item, part, rope: ROPE_KINDS.has(part.mech.kind), spin: 0, base: null });
  }

  // ── Ropes and chains along their paths ──────────────────────────────────────────────────────
  function ropePoints() {
    // A static solve of the build as it stands gives each attached rope's path.
    try {
      const ctx = { world, inv, defs: world.defs };
      const m = runMachine(ctx, {});
      const r = solve(m.graph, { sources: [] }, 0);
      return r.ropes || {};
    } catch { return {}; }
  }
  function drawRope(ref, pts) {
    const v = views.get(ref);
    let mesh = ropeLines.get(ref);
    // Tied at one end only (a hauling rope): from where it is tied, its free end running on.
    if ((!pts || pts.length < 2) && v?.item.placed && freeTail(ref)) {
      const ties = world.joins.filter((j) => j.joint === 'rope-attach' && (j.a === ref || j.b === ref));
      const j = ties.length === 1 ? ties[0] : null, ov = j && views.get(j.a === ref ? j.b : j.a), port = j && (j.a === ref ? j.bPort : j.aPort);
      const q = ov?.part.mech.ports?.find((x) => x.name === port);
      if (q) {
        const at = new THREE.Vector3(q.pos.x, q.pos.y, q.pos.z).applyQuaternion(ov.holder.quaternion).add(ov.holder.position);
        pts = [{ x: at.x, y: at.y, z: at.z }, { x: at.x + 0.3, y: at.y - 0.05, z: at.z }];
      }
    }
    if (!pts || pts.length < 2) { if (mesh) mesh.visible = false; if (v) v.holder.visible = !v.item.hidden && (v.item.placed || v.item.shelf != null || v.item.id === held); return; } // a coil on the shelf until it is tied
    const r = Math.max(0.006, (v?.part.mech.diameter_m ?? 0.02) / 2);
    const chain = v?.part.mech.kind === 'chain';
    // A guy staked out on the ground, and a chain from an arch head along its face (core/rope-paths.js).
    if (v && world.joins.some((j) => j.joint === 'rope-attach' && (j.a === ref || j.b === ref) && (j.a === 'ground' || j.b === 'ground'))) pts = stakeOut(pts, v.part.pose.pos);
    for (const j of world.joins) {
      if (j.joint !== 'rope-attach' || (j.a !== ref && j.b !== ref)) continue;
      const av = views.get(j.a === ref ? j.b : j.a);
      if (av?.part.defId === 'arch-head') pts = hangFromArch(pts, av.holder.position, av.part);
    }
    const list = pts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    // A free end hangs on: a hauling rope runs on to its crew, a tackle's tail falls away.
    const free = freeTail(ref);
    if (free) list.push(list[list.length - 1].clone().add(free));
    const path = new THREE.CurvePath();
    for (let i = 0; i + 1 < list.length; i++) path.add(new THREE.LineCurve3(list[i], list[i + 1]));
    const len = path.getLength();
    const geo = new THREE.TubeGeometry(path, Math.max(2, Math.min(200, Math.ceil(len / 0.25))), chain ? r * 1.6 : r, chain ? 4 : 6, false);
    if (!mesh) {
      mesh = new THREE.Mesh(geo, chain ? chainMat : ropeMat);
      mesh.castShadow = true;
      mesh.userData.ref = ref;
      group.add(mesh);
      ropeLines.set(ref, mesh);
    } else { mesh.geometry.dispose(); mesh.geometry = geo; }
    mesh.visible = true;
    if (v) v.holder.visible = false; // the coil is laid out along its path
  }
  function freeTail(ref) {
    const t = ropeTail(ref, world.joins);
    return t ? new THREE.Vector3(t.x, t.y, t.z) : null;
  }

  // ── Poses ──────────────────────────────────────────────────────────────────────────────────
  function place(v, pose, scale = 1) {
    v.holder.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
    v.holder.quaternion.set(pose.quat.x, pose.quat.y, pose.quat.z, pose.quat.w);
    v.holder.scale.setScalar(scale);
  }
  function sync() {
    for (const v of views.values()) {
      const it = v.item;
      const show = !it.hidden && (it.placed || it.shelf != null || it.id === held);
      v.holder.visible = show;
      if (!flights.has(it.id)) place(v, { pos: it.pos, quat: it.quat }, it.placed ? 1 : it.shelfScale ?? 1);
      v.spin = 0;
    }
    staticRopes = ropePoints();
    for (const [ref, v] of views) if (v.rope) drawRope(ref, v.item.placed ? staticRopes[ref]?.points : null);
    applyHighlight();
    extras.sync(world);
  }

  // ── The ghost ──────────────────────────────────────────────────────────────────────────────
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.22, depthWrite: false });
  const ghostEdge = new THREE.LineBasicMaterial({ color: 0xffe9bf, transparent: true, opacity: 0.55 });
  function clearGhost() {
    if (!ghost) return;
    group.remove(ghost);
    ghost.traverse((o) => { if (o.geometry && o.userData.ghostOwn) o.geometry.dispose(); });
    ghost = null; ghostRef = null;
  }
  function setGhost(g) {
    clearGhost();
    if (!g || g.kind === 'act') return;
    const v = views.get(g.ref);
    if (!v) return;
    const holder = new THREE.Group();
    holder.name = 'ghost';
    if (v.rope) {
      // A rope's ghost: its path once tied, from a solve with this step's joins added.
      const pts = ghostRopePath(g);
      if (pts) {
        const path = new THREE.CurvePath();
        for (let i = 0; i + 1 < pts.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(pts[i].x, pts[i].y, pts[i].z), new THREE.Vector3(pts[i + 1].x, pts[i + 1].y, pts[i + 1].z)));
        const m = new THREE.Mesh(new THREE.TubeGeometry(path, 40, 0.03, 6, false), ghostMat);
        m.userData.ghostOwn = true; m.userData.ghost = true; m.userData.ref = g.ref;
        holder.add(m);
      }
    }
    if (!holder.children.length) {
      // Copies of the part's meshes (sharing their shapes) in the ghost's glass.
      v.holder.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(v.holder.matrixWorld).invert();
      v.inner.traverse((o) => {
        if (!o.isMesh) return;
        const m = new THREE.Mesh(o.geometry, ghostMat);
        m.matrixAutoUpdate = false;
        m.matrix.multiplyMatrices(inv, o.matrixWorld);
        m.userData.ghost = true; m.userData.ref = g.ref;
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 30), ghostEdge);
        e.userData.ghostOwn = true;
        m.add(e);
        holder.add(m);
      });
      holder.position.set(g.pos.x, g.pos.y, g.pos.z);
      holder.quaternion.set(g.quat.x, g.quat.y, g.quat.z, g.quat.w);
    }
    ghost = holder; ghostRef = g.ref;
    group.add(ghost);
  }
  function ghostRopePath(g) {
    // The rope as it will run once the build is done: this step's joins and the later steps'
    // joins that tie it on (a rope tied only at the beam would lie anyhow; tied to its bucket too,
    // it hangs as it will), with the parts those later steps bring in at their places.
    const it = views.get(g.ref).item;
    const was = it.placed, joins = world.joins, lent = [];
    try {
      const ctx = { world, inv, defs: world.defs };
      it.placed = true;
      const later = [];
      const steps = world.guide?.inv?.steps ?? [];
      for (let i = (world.guide?.step ?? 0) + 1; i < steps.length; i++) {
        for (const j of steps[i].joins || []) {
          if (j.a !== g.ref && j.b !== g.ref) continue;
          if (j.joint !== 'rope-attach' && j.joint !== 'rope-over') continue;
          const other = world.items.find((q) => q.id === (j.a === g.ref ? j.b : j.a));
          if (other && !other.placed) {
            const part = inv.parts.find((p) => p.ref === other.id);
            if (!part) continue;
            lent.push({ item: other, placed: other.placed, pos: other.pos, quat: other.quat });
            other.placed = true; other.pos = { ...part.pose.pos }; other.quat = { ...part.pose.quat };
          }
          later.push(j);
        }
      }
      world.joins = [...joins, ...(g.joins || []), ...later].map((j, i) => ({ ...j, id: j.id ?? `ghost${i}` }));
      const m = runMachine(ctx, {});
      const r = solve(m.graph, { sources: [] }, 0);
      let pts = r.ropes?.[g.ref]?.points;
      if (!pts || pts.length < 2) return null;
      // A guy is staked out on the ground, as it will be drawn once tied.
      if (world.joins.some((j) => j.joint === 'rope-attach' && (j.a === g.ref || j.b === g.ref) && (j.a === 'ground' || j.b === 'ground'))) pts = stakeOut(pts, views.get(g.ref).part.pose.pos);
      return pts;
    } catch { return null; } finally {
      it.placed = was; world.joins = joins;
      for (const l of lent) { l.item.placed = l.placed; l.item.pos = l.pos; l.item.quat = l.quat; }
    }
  }

  // ── Highlight, held, failure ───────────────────────────────────────────────────────────────
  const glowCache = new WeakMap();
  function tint(v, colour, k) {
    v.holder.traverse((o) => {
      if (!o.isMesh || o.userData.ghost) return;
      if (!glowCache.has(o)) glowCache.set(o, o.material);
      const base = glowCache.get(o);
      if (!colour) { o.material = base; return; }
      const key = `${colour}:${k.toFixed(2)}`;
      if (o.userData.tintKey === key && o.material !== base) return;
      const m = base.clone();
      if (m.emissive) { m.emissive = new THREE.Color(colour); m.emissiveIntensity = k; }
      o.material = m; o.userData.tintKey = key;
    });
  }
  function applyHighlight() {
    for (const [ref, v] of views) {
      const bad = failure && failure.includes(ref);
      if (bad) continue;
      tint(v, ref === highlight || ref === held ? 0xffb860 : null, ref === held ? 0.35 : 0.22);
    }
  }

  // ── Playback ───────────────────────────────────────────────────────────────────────────────
  function play(result) {
    playing = result && result.frames?.length ? { frames: result.frames, t: 0, speed: result.times?.speed ?? 1, result } : null;
    showFailure(result && !result.ok ? result : null);
  }
  function stop() { playing = null; sync(); }
  function showFailure(result) {
    const ids = result ? [...new Set([...(result.failure?.partIds || []), ...(result.problems || []).flatMap((p) => p.partIds || [])])].filter((id) => views.has(id)) : [];
    failure = ids.length ? ids : null;
    for (const [ref, v] of views) if (!failure?.includes(ref)) tint(v, null, 0);
    applyHighlight();
  }

  function frameAt(frames, t) {
    const T = frames[frames.length - 1].t;
    const tt = T > 0 ? t % (T + 1.5) : 0; // a pause at the end before it plays again
    let i = 0;
    while (i + 1 < frames.length && frames[i + 1].t <= tt) i++;
    const a = frames[i], b = frames[Math.min(i + 1, frames.length - 1)];
    const u = b.t > a.t ? Math.min(1, Math.max(0, (tt - a.t) / (b.t - a.t))) : 0;
    return { a, b, u, tt, i };
  }

  function update(dt, time) {
    // Flights from the shelf.
    for (const [ref, f] of flights) {
      f.t += dt / f.dur;
      const v = views.get(ref);
      const u = ease(f.t);
      const p = lerpPose(f.from, f.to, u);
      p.pos.y += Math.sin(Math.PI * Math.min(1, f.t)) * f.arc;
      place(v, p, f.s0 + (1 - f.s0) * u);
      if (f.t >= 1) { flights.delete(ref); place(v, f.to, 1); }
    }
    if (playing && playing.frames.length) {
      playing.t += dt * playing.speed;
      const { a, b, u } = frameAt(playing.frames, playing.t);
      playing.now = a;
      if (a.bodies) {
        for (const [ref, v] of views) {
          const A = a.bodies[ref], B = b.bodies[ref] || A;
          if (!A || v.rope) continue;
          place(v, lerpPose(A, B, u));
        }
        for (const [ref, v] of views) if (v.rope) drawRope(ref, (u < 0.5 ? a : b).ropes?.[ref]?.points ?? staticRopes[ref]?.points);
        // Sheaves in their blocks turn with the rope running through them.
        for (const v of views.values()) if (v.model.moving?.kind === 'spin' && v.part.mech.kind === 'block') {
          const rope = Object.values(a.ropes || {})[0];
          v.spin += dt * playing.speed * (rope?.taut ? 2 : 0);
          v.model.moving.set(v.spin);
        }
      }
      extras.frame(a, b, u, playing, world, views);
    } else extras.idle(world, views, time, dt);
    // A soft pulse on the wanted part and on the failed ones.
    const k = 0.18 + 0.14 * Math.sin(time * 4);
    if (highlight && views.has(highlight) && highlight !== held && !failure?.includes(highlight)) tint(views.get(highlight), 0xffb860, k);
    if (failure) for (const ref of failure) tint(views.get(ref), 0xff3a20, 0.35 + 0.3 * Math.sin(time * 5));
    if (ghost) ghost.traverse((o) => { if (o.isMesh && o.material === ghostMat) ghostMat.opacity = 0.16 + 0.1 * Math.sin(time * 3); });
  }

  function flyIn(ref, from, dur = 0.7) {
    const v = views.get(ref);
    if (!v) return;
    const to = { pos: { ...v.item.pos }, quat: { ...v.item.quat } };
    const d = Math.hypot(to.pos.x - from.pos.x, to.pos.y - from.pos.y, to.pos.z - from.pos.z);
    flights.set(ref, { from, to, t: 0, dur: Math.min(1.4, dur + d * 0.04), arc: Math.min(1.2, 0.15 + d * 0.12), s0: from.scale ?? 1 });
  }

  const ray = new THREE.Raycaster();
  function pick(raycaster) {
    const targets = [];
    if (ghost) targets.push(ghost);
    for (const v of views.values()) if (v.holder.visible) targets.push(v.holder);
    for (const m of ropeLines.values()) if (m.visible) targets.push(m);
    const hits = raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      let o = h.object;
      while (o && o.userData.ref == null) o = o.parent;
      if (!o) continue;
      return { ref: o.userData.ref, ghost: !!h.object.userData.ghost || isInside(ghost, h.object), point: h.point };
    }
    return null;
  }
  const isInside = (root, o) => { if (!root) return false; while (o) { if (o === root) return true; o = o.parent; } return false; };

  function dispose() {
    clearGhost();
    for (const v of views.values()) v.model.dispose?.();
    for (const m of ropeLines.values()) m.geometry.dispose();
    extras.dispose();
    ghostMat.dispose(); ghostEdge.dispose();
    group.removeFromParent();
  }

  sync();
  return {
    group, views, sync, play, stop, update, pick, flyIn, dispose, showFailure,
    setGhost, setHighlight(ref) { highlight = ref; applyHighlight(); }, setHeld(ref) { held = ref; applyHighlight(); },
    get playing() { return !!playing; }, get ghostRef() { return ghostRef; }, ray,
    /** The ghost's box in the world (for a click that lands just beside a thin ghost), or null. */
    ghostBox() { if (!ghost) return null; ghost.updateMatrixWorld(true); return new THREE.Box3().setFromObject(ghost); },
    /** The frame showing now while the run plays (its bodies and ropes), else null. */
    get frame() { return playing?.now ?? null; },
    bounds() {
      const b = new THREE.Box3();
      for (const v of views.values()) if (v.item.placed || v.item.given) b.expandByObject(v.holder);
      return b;
    },
  };
}

// ── What the process draws: fire, melt, water ──────────────────────────────────────────────────
function buildExtras(inv, group) {
  const id = inv.id;
  const water = inv.build?.water;
  const objs = [];
  const add = (o) => { group.add(o); objs.push(o); return o; };
  let fireLight = null, flow = null, well = null, river = null, spill = null;
  const waterMat = liquidMaterial('water');
  const muddy = liquidMaterial('water', '#6a5a3c');
  if (id === 'pot-bellows-hearth' || id === 'bronze-axe-casting' || id.includes('engine')) {
    fireLight = add(new THREE.PointLight(0xff7a30, 0, 6, 2));
    fireLight.position.set(id.includes('engine') ? -3.5 : 0, id.includes('engine') ? 0.6 : 0.35, id.includes('engine') ? 0.8 : 0.1);
  }
  if (water && water.kind !== 'well' && water.x0 != null) {
    // The river, under the bank on its side of the build.
    const w = (water.x1 - water.x0), g = new THREE.PlaneGeometry(w, 30);
    g.rotateX(-Math.PI / 2);
    river = add(new THREE.Mesh(g, waterMat));
    river.visible = false; // the stage (or the room) draws the river; the machine only knows its level
    river.position.set((water.x0 + water.x1) / 2, water.y, 0);
  }
  if (water && water.z0 != null && id === 'vitruvian-water-mill') {
    const g = new THREE.PlaneGeometry(0.42, water.z1 - water.z0);
    g.rotateX(-Math.PI / 2);
    river = add(new THREE.Mesh(g, waterMat));
    river.position.set(-0.6, water.y + 0.12, 0.2);
  }
  if (water?.kind === 'well') {
    // The water in the well, rising and falling with the river.
    const g = new THREE.BoxGeometry(water.x1 - water.x0, 1, water.z1 - water.z0);
    g.translate(0, -0.5, 0);
    well = add(new THREE.Mesh(g, muddy));
    well.position.set((water.x0 + water.x1) / 2, water.zeroY, (water.z0 + water.z1) / 2);
  }
  if (id === 'archimedes-screw' || id === 'shaduf' || id.includes('engine')) {
    // A spill of water where the machine delivers it.
    const g = new THREE.CylinderGeometry(0.06, 0.1, 1, 12, 1, true);
    g.translate(0, -0.5, 0);
    const streamMat = new THREE.MeshPhysicalMaterial({ color: 0xb8d0d4, roughness: 0.08, transparent: true, opacity: 0.72, emissive: 0x203034, side: THREE.DoubleSide, depthWrite: false });
    spill = add(new THREE.Mesh(g, streamMat));
    spill.visible = false;
  }
  void flow;
  const glow = (views, refs, v) => { for (const r of refs) views.get(r)?.model.setGlow?.(v); };
  // A part's liquid filled to a fraction (only rebuilt when it changes by a few percent).
  const fills = new Map();
  const fill = (views, ref, name, frac) => {
    const L = views.get(ref)?.model.liquids?.[name];
    if (!L?.setVolume) return;
    const k = `${ref}:${name}`, f = Math.max(0, Math.min(1, frac));
    if (fills.has(k) && Math.abs(fills.get(k) - f) < 0.03) return;
    fills.set(k, f);
    L.setVolume(L.capacity_mL * f);
  };
  return {
    sync(world) {
      const p = world.guide.proc;
      if (well && p.nile) well.scale.y = Math.max(0.001, p.nile.well_m + 0.02);
    },
    idle(world, views, time) {
      const p = world.guide.proc;
      if (p.hearth) {
        const T = p.hearth.T, u = Math.max(0, Math.min(1, (T - 500) / 800));
        glow(views, ['charcoal', 'hearth'], u);
        if (fireLight) fireLight.intensity = u * (1.1 + 0.3 * Math.sin(time * 13) * Math.sin(time * 7.3));
        // The leathers rise and fall in turn while the bellows are worked.
        const rate = p.bellows ? p.pumping || 0 : 0;
        for (const [ref, ph] of [['leather-left', 0], ['leather-right', Math.PI]]) {
          const mv = views.get(ref)?.model.moving;
          if (mv && views.get(ref).item.placed) mv.set(rate > 0 ? 0.06 + 0.06 * Math.sin(time * Math.PI * 2 * rate + ph) : 0);
        }
      }
      if (p.casting) {
        const c = p.casting;
        fill(views, 'crucible', 'melt', c.poured ? 0 : 0.6 * c.crucible.melted);
        views.get('crucible')?.model.setGlow?.(Math.max(0, Math.min(1, (c.crucible.T - 600) / 600)));
        if (c.metal) glow(views, ['mould-a', 'mould-b'], Math.max(0, Math.min(1, (c.metal.T - 500) / 600)));
      }
      if (p.boiler && fireLight) fireLight.intensity = world.guide.proc.boiler.water ? 0.9 + 0.2 * Math.sin(time * 11) : 0.4;
      if (p.boiler) glow(views, ['firebox'], 0.7);
      if (well && p.nile) well.scale.y = Math.max(0.001, p.nile.well_m + 0.02);
      for (const [ref, name, f] of [['channel', 'water', 0.3], ['race', 'water', 0.5], ['cistern', 'water', 0.7], ['cold-cistern', 'water', 0.75], ['hot-well', 'water', 0.4]]) if (views.get(ref)?.item.placed) fill(views, ref, name, f);
    },
    frame(a, b, u, playing, world, views) {
      const p = world.guide.proc;
      if (p.hearth && a.T != null) {
        const T = a.T + (b.T - a.T) * u, k = Math.max(0, Math.min(1, (T - 500) / 800));
        glow(views, ['charcoal', 'hearth'], k);
        if (fireLight) fireLight.intensity = k * 1.2;
        const rate = a.pumping || 0;
        for (const [ref, ph] of [['leather-left', 0], ['leather-right', Math.PI]]) views.get(ref)?.model.moving?.set(0.06 + 0.06 * Math.sin(playing.t * Math.PI * 2 * rate / 30 * 30 + ph));
      }
      if (well && a.level_m != null) well.scale.y = Math.max(0.001, a.level_m + (b.level_m - a.level_m) * u + 0.02);
      if (spill) {
        const r = playing.result;
        let on = false;
        if (world.guide.inv.id === 'archimedes-screw' && r.ok) { const up = views.get('core'); if (up) { const q = new THREE.Quaternion(up.holder.quaternion.x, up.holder.quaternion.y, up.holder.quaternion.z, up.holder.quaternion.w); tmpV.set(2.5, -0.1, 0).applyQuaternion(q).add(up.holder.position); spill.position.copy(tmpV); spill.scale.set(1.2, 0.9, 1.2); on = true; } }
        if (world.guide.inv.id === 'shaduf') { const bk = views.get('bucket'); if (bk && a.filling) { spill.position.set(bk.holder.position.x, bk.holder.position.y + 0.4, 0); on = false; } }
        if (world.guide.inv.id.includes('engine') && r.ok) { spill.position.set(3.5 + 0.4, 0.9, 0.3); spill.scale.set(1.4, 0.9, 1.4); on = a.phase === 'power'; }
        spill.visible = on;
      }
      if (p.boiler) glow(views, ['firebox'], 0.85);
      if (fireLight && p.boiler) fireLight.intensity = 1;
      // The bucket full of water on the way up.
      if (views.get('bucket')) fill(views, 'bucket', 'water', a.filling || (a.bodies?.bucket && b.bodies?.bucket && b.bodies.bucket.pos.y > a.bodies.bucket.pos.y + 1e-5) ? 0.85 : 0);
      void tmpQ; void tmpV2;
    },
    dispose() { for (const o of objs) { o.removeFromParent(); o.geometry?.dispose?.(); } },
  };
}
