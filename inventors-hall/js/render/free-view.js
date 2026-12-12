// Drawing the free workshop's build: every placed part's model (art/parts.js) at its place, ropes
// along the solver's paths, the part in hand where it would go (glowing green when it snaps), the
// rope being threaded, parts with problems pulsing red, and the power drawn: a worker at the crank
// or hauling, walkers in the treadwheel, a weight on the rope, the race under a water wheel, the
// wind through the sails, the fire under the boiler. The machine moves from the solver's frames.
//
//   createFreeView(S, {origin}) -> view
//     view.group                         add to the scene
//     view.sync()                        after any change to S.world or S.sources
//     view.setHeld(item|null, target)    the part in hand and where it would go (aim()'s target)
//     view.setThread(points, cursor)     a rope being threaded: the points so far, and the pointer
//     view.setHover(id|null, ok?)        the part under the pointer (ok false: it will not take it)
//     view.setProblems(ids|null)         parts named by the run's problems
//     view.showFrame(frame|null)         the solver's frame (null: as built)
//     view.update(dt, t)
//     view.pick(raycaster) -> {id, point} | null
//     view.bounds() -> THREE.Box3 (build frame)
//     view.dispose()
// Everything is in the build's frame; `origin` places it in the room.
import * as THREE from 'three';
import { partModel, loadParts } from '../art/parts.js';
import { familyMaterial, liquidMaterial } from '../art/materials.js';
import { inventor } from '../art/inventor.js';
import { standing } from '../core/freebuild.js';

const TAU = Math.PI * 2;
const X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
const v3 = (p) => new THREE.Vector3(p.x, p.y, p.z);
const q4 = (q) => new THREE.Quaternion(q.x, q.y, q.z, q.w);

// Where a model's frame differs from the solver's size by much (a part sized by a role), stretch it.
function fitTo(model, size) {
  const box = new THREE.Box3().setFromObject(model.object3D);
  const s = box.getSize(new THREE.Vector3());
  const out = new THREE.Vector3(1, 1, 1);
  for (const k of ['x', 'y', 'z']) { const r = size[k] / Math.max(1e-6, s[k]); if (r > 1.3 || r < 0.7) out[k] = r; }
  return out;
}
function standIn(def) {
  const g = new THREE.BoxGeometry(def.size.x, def.size.y, def.size.z);
  const m = new THREE.Mesh(g, familyMaterial(/iron/.test(def.material || '') ? 'iron' : /stone|granite|basalt/.test(def.material || '') ? 'stone' : 'wood'));
  return { object3D: m, moving: null, dispose() { g.dispose(); } };
}

export function createFreeView(S, { origin = { x: 0, y: 0, z: 0 } } = {}) {
  const group = new THREE.Group();
  group.name = 'free-build';
  group.position.set(origin.x, origin.y, origin.z);
  const views = new Map(); // id -> {holder, model, key, rope}
  const ropes = new Map(); // id -> mesh
  const dress = new Map(); // source id -> {obj, kind, update}
  const ropeMat = familyMaterial('fibre'), chainMat = familyMaterial('iron');
  let frame = null, still = null, held = null, heldView = null, problems = null, hover = null, hoverOk = true;
  const glows = new WeakMap();
  let ready = false;
  loadParts().then(() => { ready = true; sync(); }).catch(() => { ready = true; sync(); });

  // ── Parts ──────────────────────────────────────────────────────────────────────────────────
  function makeView(item) {
    const e = S.store.entries.get(item.defId), def = S.defs[item.defId];
    let model;
    try { model = partModel(e?.partId ?? item.defId, { params: e?.params }); } catch { model = standIn(def); }
    const holder = new THREE.Group();
    const inner = new THREE.Group();
    inner.scale.copy(fitTo(model, def.size));
    inner.add(model.object3D);
    holder.add(inner);
    holder.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.freeId = item.id; } });
    return { holder, inner, model, key: item.defId, rope: def.kind === 'rope' || def.kind === 'chain', def };
  }
  function sync() {
    if (!ready) return;
    const ids = new Set(S.world.items.map((i) => i.id));
    for (const [id, v] of views) if (!ids.has(id) || v.key !== S.world.items.find((i) => i.id === id)?.defId) { v.holder.removeFromParent(); v.model.dispose?.(); views.delete(id); }
    for (const it of S.world.items) {
      if (!views.has(it.id)) { const v = makeView(it); views.set(it.id, v); group.add(v.holder); }
    }
    for (const [id, m] of ropes) if (!ids.has(id)) { m.removeFromParent(); m.geometry.dispose(); ropes.delete(id); }
    syncCrossbars();
    still = standing(S);
    applyFrame(frame || still);
    syncDress();
    applyTints();
  }
  function applyFrame(f) {
    for (const it of S.world.items) {
      const v = views.get(it.id);
      if (!v) continue;
      const b = f?.bodies?.[it.id];
      if (v.rope) { v.holder.visible = false; drawRope(it.id, f?.ropes?.[it.id]?.points ?? still?.ropes?.[it.id]?.points, f); continue; }
      v.holder.visible = true;
      const p = b?.pos ?? it.pos, q = b?.quat ?? it.quat;
      v.holder.position.set(p.x, p.y, p.z);
      v.holder.quaternion.set(q.x, q.y, q.z, q.w);
    }
  }

  // A frame's middle hook hangs from a cross-timber with an iron eye (the frame's own model has
  // only its rails): drawn where something hangs there.
  const bars = new Map();
  const ironMat = familyMaterial('iron');
  function syncCrossbars() {
    const want = new Map();
    for (const j of S.world.joins) for (const [id, port] of [[j.a, j.aPort], [j.b, j.bPort]]) {
      const it = S.world.items.find((i) => i.id === id);
      if (!it || S.defs[it.defId]?.kind !== 'frame' || !/^hook/.test(port || '')) continue;
      want.set(`${id}:${port}`, it);
    }
    for (const [k, b] of bars) if (!want.has(k)) { b.removeFromParent(); b.traverse((o) => o.geometry?.dispose()); bars.delete(k); }
    for (const [k, it] of want) {
      if (bars.has(k)) continue;
      const def = S.defs[it.defId];
      const g = new THREE.Group();
      const t = 0.14;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(t, t, def.size.z - 0.02), timberMat);
      beam.position.set(0, def.size.y / 2 - t / 2, 0);
      const eye = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 8, 20), ironMat);
      eye.position.set(0, def.size.y / 2 - t - 0.03, 0);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.01, 0.1), ironMat);
      plate.position.set(0, def.size.y / 2 - t - 0.004, 0);
      for (const m of [beam, eye, plate]) { m.castShadow = m.receiveShadow = true; g.add(m); }
      const v = views.get(it.id);
      (v ? v.holder : group).add(g);
      bars.set(k, g);
    }
  }

  // ── Ropes ──────────────────────────────────────────────────────────────────────────────────
  function tailOf(id) {
    // A free end: to the worker's hands, the hanging weight, or hanging loose.
    const src = S.sources.find((s) => s.at === id && s.end);
    if (src?.kind === 'worker') {
      // The fall runs down and out to the hauler, standing clear of the machine on the camera's side.
      const c = machineCentre();
      const last = still?.ropes?.[id]?.points?.at(-1);
      const out = last ? new THREE.Vector3(last.x - c.x, 0, last.z - c.z) : new THREE.Vector3();
      if (out.lengthSq() < 0.04) out.set(-0.85, 0, 0.55);
      out.normalize();
      const drop = last ? Math.max(0, last.y - 1.05) : 0.8;
      const d = new THREE.Vector3(out.x * 1.25, -drop, out.z * 1.25);
      return { dir: d.clone().normalize(), len: d.length(), to: 'hands', out };
    }
    if (src?.kind === 'weight') return { dir: new THREE.Vector3(0, -1, 0), len: 1.0, to: 'weight' };
    const joins = S.world.joins.filter((j) => j.a === id);
    const tied = joins.filter((j) => j.joint === 'rope-attach').length;
    if (joins.some((j) => j.joint === 'rope-over') && tied < 2) return { dir: new THREE.Vector3(0.15, -1, 0.1).normalize(), len: 0.9, to: null };
    return null;
  }
  const tails = new Map(); // rope id -> world end of its free tail (build frame)
  const tailDirs = new Map();
  function machineCentre() {
    const c = new THREE.Vector3();
    let n = 0;
    for (const it of S.world.items) { const d = S.defs[it.defId]; if (d && d.kind !== 'rope' && d.kind !== 'chain') { c.add(v3(it.pos)); n++; } }
    return n ? c.multiplyScalar(1 / n) : c;
  }
  function drawRope(id, pts, f) {
    let mesh = ropes.get(id);
    if (!pts || pts.length < 1) { if (mesh) mesh.visible = false; return; }
    const list = pts.map(v3);
    const tail = tailOf(id);
    if (tail) {
      const hauled = f?.ropes?.[id]?.haul ?? 0;
      const end = tail.to === 'hands' ? list[list.length - 1].clone().addScaledVector(tail.dir, tail.len) : list[list.length - 1].clone().addScaledVector(tail.dir, Math.max(0.15, tail.len + hauled));
      if (tail.to === 'hands') { end.y = Math.max(0.95, Math.min(end.y, list[list.length - 1].y - 0.15)); tailDirs.set(id, tail.out); }
      list.push(end);
      tails.set(id, end.clone());
    } else tails.delete(id);
    if (list.length < 2) { if (mesh) mesh.visible = false; return; }
    const def = S.defs[S.world.items.find((i) => i.id === id)?.defId];
    const r = Math.max(0.007, (def?.diameter_m ?? 0.019) / 2);
    const chain = def?.kind === 'chain';
    const path = new THREE.CurvePath();
    for (let i = 0; i + 1 < list.length; i++) if (list[i].distanceTo(list[i + 1]) > 1e-4) path.add(new THREE.LineCurve3(list[i], list[i + 1]));
    if (!path.curves.length) { if (mesh) mesh.visible = false; return; }
    const geo = new THREE.TubeGeometry(path, Math.max(4, Math.min(240, Math.ceil(path.getLength() / 0.08))), chain ? r * 1.6 : r, 6, false);
    if (!mesh) {
      mesh = new THREE.Mesh(geo, chain ? chainMat : ropeMat);
      mesh.castShadow = true;
      mesh.userData.freeId = id;
      group.add(mesh);
      ropes.set(id, mesh);
    } else { mesh.geometry.dispose(); mesh.geometry = geo; }
    mesh.visible = true;
  }

  // ── The part in hand, and the rope being threaded ─────────────────────────────────────────
  const snapRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 8, 40), new THREE.MeshBasicMaterial({ color: 0x9cf07a, transparent: true, opacity: 0.85, depthTest: false }));
  snapRing.renderOrder = 10;
  snapRing.visible = false;
  group.add(snapRing);
  function setHeld(item, target) {
    if (!item || item.source) {
      if (heldView) { heldView.holder.removeFromParent(); heldView.model.dispose?.(); heldView = null; }
      held = null; snapRing.visible = false;
      return;
    }
    if (!heldView || held?.id !== item.id || heldView.key !== item.defId) {
      if (heldView) { heldView.holder.removeFromParent(); heldView.model.dispose?.(); }
      if (!ready) return;
      heldView = makeView(item);
      heldView.holder.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData.freeId = null; o.userData.held = true; } });
      group.add(heldView.holder);
    }
    held = item;
    const show = !!target;
    heldView.holder.visible = show;
    if (!show) { snapRing.visible = false; return; }
    heldView.holder.position.copy(v3(target.pos));
    heldView.holder.quaternion.copy(q4(target.quat || item.quat));
    const snap = target.kind === 'snap';
    tint(heldView, snap ? 0x7ad060 : 0xffc070, snap ? 0.5 : 0.28, 0.82);
    snapRing.visible = snap;
    if (snap) {
      const other = S.world.items.find((i) => i.id === target.targetId);
      const port = other && target.port ? portWorldOf(other, target.port) : null;
      if (port) { snapRing.position.copy(port.pos); snapRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), port.axis); }
      else snapRing.visible = false;
    }
  }
  function portWorldOf(item, name) {
    const def = S.defs[item.defId];
    let P = (def.ports || []).find((p) => p.name === name);
    if (!P && name.startsWith('at:')) P = { pos: { x: Number(name.slice(3)), y: 0, z: 0 }, axis: { x: 1, y: 0, z: 0 } };
    if (!P) return null;
    const q = q4(item.quat);
    return { pos: v3(P.pos).applyQuaternion(q).add(v3(item.pos)), axis: v3(P.axis).applyQuaternion(q).normalize() };
  }
  // A ring where a rope would be tied (amber) or run over a sheave (green).
  const ropeRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.009, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.9, depthTest: false }));
  ropeRing.renderOrder = 11;
  ropeRing.visible = false;
  group.add(ropeRing);
  function setRing(pos, kind = 'tie') {
    ropeRing.visible = !!pos;
    if (!pos) return;
    ropeRing.position.copy(v3(pos));
    ropeRing.material.color.setHex(kind === 'run' ? 0x9cf07a : 0xffd080);
  }
  const threadMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.7, depthTest: false });
  let thread = null;
  function setThread(points, cursor) {
    if (thread) { thread.removeFromParent(); thread.geometry.dispose(); thread = null; }
    const list = (points || []).map(v3);
    if (cursor) list.push(v3(cursor));
    if (list.length < 2) return;
    const path = new THREE.CurvePath();
    for (let i = 0; i + 1 < list.length; i++) if (list[i].distanceTo(list[i + 1]) > 1e-4) path.add(new THREE.LineCurve3(list[i], list[i + 1]));
    if (!path.curves.length) return;
    thread = new THREE.Mesh(new THREE.TubeGeometry(path, 60, 0.012, 6, false), threadMat);
    thread.renderOrder = 9;
    group.add(thread);
  }

  // ── Tints: hover, problems, held ──────────────────────────────────────────────────────────
  function tint(v, colour, k, opacity = 1) {
    v.holder.traverse((o) => {
      if (!o.isMesh) return;
      if (!glows.has(o)) glows.set(o, o.material);
      const base = glows.get(o);
      if (colour == null && opacity === 1) { o.material = base; return; }
      const key = `${colour}:${k.toFixed(2)}:${opacity}`;
      if (o.userData.tintKey === key && o.material !== base) return;
      if (o.material !== base) o.material.dispose?.();
      const m = base.clone();
      if (colour != null && m.emissive) { m.emissive = new THREE.Color(colour); m.emissiveIntensity = k; }
      if (opacity < 1) { m.transparent = true; m.opacity = opacity; m.depthWrite = false; }
      o.material = m; o.userData.tintKey = key;
    });
  }
  function applyTints() {
    for (const [id, v] of views) {
      if (problems?.includes(id)) continue;
      if (id === hover) tint(v, hoverOk ? 0xffb860 : 0xd05030, 0.28);
      else tint(v, null, 0);
    }
    for (const [id, m] of ropes) m.material = problems?.includes(id) ? redRope : id === hover ? hoverRope : (S.defs[S.world.items.find((i) => i.id === id)?.defId]?.kind === 'chain' ? chainMat : ropeMat);
  }
  const redRope = new THREE.MeshStandardMaterial({ color: 0xa04030, emissive: 0xff3a20, emissiveIntensity: 0.5, roughness: 0.9 });
  const hoverRope = new THREE.MeshStandardMaterial({ color: 0xa48c62, emissive: 0xffb860, emissiveIntensity: 0.3, roughness: 0.95 });

  // ── The power, drawn ──────────────────────────────────────────────────────────────────────
  const waterMat = liquidMaterial('water', '#9fb8b4');
  let flowTex = null;
  function riverTexture() {
    if (flowTex) return flowTex;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); const img = x.createImageData(128, 128);
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
      const a = Math.sin((i / 128) * TAU * 3 + Math.sin((j / 128) * TAU * 2) * 1.3), b = Math.sin((j / 128) * TAU * 7 + Math.cos((i / 128) * TAU) * 2);
      const k = (j * 128 + i) * 4; img.data[k] = 128 + 30 * a; img.data[k + 1] = 128 + 30 * b; img.data[k + 2] = 255; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    flowTex = new THREE.CanvasTexture(c); flowTex.wrapS = flowTex.wrapT = THREE.RepeatWrapping; flowTex.repeat.set(1, 3);
    return flowTex;
  }
  const streamMat = new THREE.MeshPhysicalMaterial({ color: 0x4e5a4c, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.4 });
  const fallMat = new THREE.MeshPhysicalMaterial({ color: 0xbcd0d0, roughness: 0.1, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const timberMat = familyMaterial('wood');
  function syncDress() {
    const want = new Map(S.sources.map((s) => [s.id, s]));
    for (const [id, d] of dress) if (!want.has(id) || d.sig !== sigOf(want.get(id))) { d.dispose(); dress.delete(id); }
    for (const [id, s] of want) if (!dress.has(id)) { const d = makeDress(s); if (d) { d.sig = sigOf(s); dress.set(id, d); } }
  }
  const sigOf = (s) => JSON.stringify([s.kind, s.mode, s.at, s.end, s.port, s.workers, s.walkers, s.mass_kg, s.on, s.flow_kg_s, s.wind_m_s]);
  function itemPose(id) {
    const it = S.world.items.find((i) => i.id === id);
    if (!it) return null;
    const b = (frame || still)?.bodies?.[id];
    return { pos: v3(b?.pos ?? it.pos), quat: q4(b?.quat ?? it.quat), it, def: S.defs[it.defId] };
  }
  function person(action) {
    const m = inventor({ apron: '#6e5238' });
    m.object3D.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    m.setPose(action, 0);
    return m;
  }
  function makeDress(s) {
    const root = new THREE.Group();
    root.name = `power-${s.kind}`;
    group.add(root);
    const out = { obj: root, s, people: [], t: 0, haul: 0, dispose() { root.removeFromParent(); for (const p of out.people) p.dispose?.(); root.traverse((o) => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); }); } };
    const base = itemPose(s.at);
    if (!base) return out;
    if (s.kind === 'worker' && s.mode === 'crank') {
      // He stands beside the crank, the axle running out to his right, his hand round its circle.
      const axle = X.clone().applyQuaternion(base.quat).setY(0).normalize();
      const outward = axle.clone();
      const machine = new THREE.Vector3();
      for (const it of S.world.items) machine.add(v3(it.pos));
      machine.multiplyScalar(1 / Math.max(1, S.world.items.length));
      if (outward.dot(base.pos.clone().sub(machine)) < 0) outward.negate();
      // One man is drawn at a crank however many are on it (the panel says how many).
      const n = 1;
      for (let i = 0; i < n; i++) {
        const m = person('crank');
        // He faces the front of the build (the way the crank's plane opens), his right hand on
        // the handle's circle, standing just beyond the end of the axle.
        const F = new THREE.Vector3().crossVectors(outward, UP).normalize(); // the way he faces
        const localZ = F.clone().negate();
        const localX = new THREE.Vector3().crossVectors(UP, localZ).normalize(); // his right
        const it0 = S.world.items.find((x) => x.id === s.at);
        const hub = portWorldOf(it0, 'hub')?.pos ?? base.pos.clone();
        const pos = hub.clone().addScaledVector(localX, -0.17).addScaledVector(F, -0.42);
        pos.y = 0;
        m.object3D.position.copy(pos);
        m.object3D.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(localX, UP, localZ));
        // Taller cranks: he stands on a block.
        const lift = Math.max(0, hub.y - 1.2);
        if (lift > 0.06) { m.object3D.position.y = lift; const block = new THREE.Mesh(new THREE.BoxGeometry(0.6, lift, 0.5), timberMat); block.position.copy(pos).setY(lift / 2); block.quaternion.copy(m.object3D.quaternion); block.castShadow = block.receiveShadow = true; root.add(block); }
        root.add(m.object3D);
        out.people.push(m);
      }
      out.update = (dt, t, f) => {
        const ang = f?.bodies?.[s.at] ? crankAngle(s.at, f) : 0;
        for (const [i, m] of out.people.entries()) m.setPose('crank', ((ang / TAU) * 1.4 + (i ? 0.7 : 0) + 100 * 1.4) % 1.4 + 1.4);
      };
    } else if (s.kind === 'worker' && s.mode === 'haul') {
      for (let i = 0; i < Math.min(3, s.workers); i++) { const m = person('hold'); root.add(m.object3D); out.people.push(m); }
      out.update = (dt, t, f) => {
        const end = tails.get(s.at);
        if (!end) return;
        const out2 = tailDirs.get(s.at) ?? new THREE.Vector3(0, 0, 1);
        const pull = f?.ropes?.[s.at]?.hauled_m_s ?? 0;
        out.t += dt * Math.min(1.5, Math.abs(pull) * 3);
        out.people.forEach((m, i) => {
          // Facing the machine, hands on the rope, leaning back into the pull, a step back and forth as it comes in.
          const back = 0.42 + i * 0.62 + 0.05 * Math.sin(out.t * 4 + i);
          m.object3D.position.set(end.x + out2.x * back, 0, end.z + out2.z * back);
          m.object3D.rotation.set(0, Math.atan2(out2.x, out2.z), 0);
          m.setPose('hold', 1.2);
          m.object3D.rotateX(-Math.min(0.16, Math.abs(pull) * 0.5 + 0.07));
        });
      };
    } else if (s.kind === 'worker' && s.mode === 'push') {
      const m = person('reach'); root.add(m.object3D); out.people.push(m);
      out.update = () => {
        const it = S.world.items.find((i) => i.id === s.at);
        const P = it && portWorldOf({ ...it, ...poseNow(s.at) }, s.port);
        if (!P) return;
        // At the end of the beam, facing along it towards the pivot, bearing down on it.
        const bp = poseNow(s.at).pos ?? it.pos;
        const out2 = new THREE.Vector3(P.pos.x - bp.x, 0, P.pos.z - bp.z);
        if (out2.lengthSq() < 1e-6) out2.set(1, 0, 0);
        out2.normalize();
        m.object3D.position.set(P.pos.x + out2.x * 0.42, 0, P.pos.z + out2.z * 0.42);
        m.object3D.rotation.set(0, Math.atan2(out2.x, out2.z), 0);
        m.setPose('reach', 1.5);
      };
    } else if (s.kind === 'walker') {
      for (let i = 0; i < s.walkers; i++) { const m = person('walk'); root.add(m.object3D); out.people.push(m); }
      out.update = (dt, t, f) => {
        const P = itemPose(s.at);
        if (!P) return;
        const ax = X.clone().applyQuaternion(P.quat);
        const om = f?.bodies?.[s.at]?.omega ?? 0;
        out.t += dt * (0.4 + Math.abs(om) * P.def.radius_m * 2.2);
        out.people.forEach((m, i) => {
          const off = (i - (out.people.length - 1) / 2) * 0.45;
          m.object3D.position.copy(P.pos).addScaledVector(ax, off).setY(P.pos.y - P.def.radius_m + 0.12);
          m.object3D.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, UP, new THREE.Vector3().crossVectors(ax, UP).normalize()));
          m.setPose('walk', out.t + i * 0.3, 1);
        });
      };
    } else if (s.kind === 'weight') {
      const side = Math.cbrt(s.mass_kg / 2700);
      let model;
      try { model = partModel('weight-load', { params: { size_m: [side, side, side] } }); } catch { model = standIn({ size: { x: side, y: side, z: side }, material: 'stone' }); }
      root.add(model.object3D);
      out.people.push(model);
      out.update = () => {
        if (s.end) { const end = tails.get(s.at); if (end) model.object3D.position.set(end.x, end.y - side / 2, end.z); }
        else { const it = S.world.items.find((i) => i.id === s.at); const P = it && portWorldOf({ ...it, ...poseNow(s.at) }, s.port); if (P) model.object3D.position.set(P.pos.x, P.pos.y - 0.45 - side / 2, P.pos.z); }
      };
    } else if (s.kind === 'water') {
      const P = itemPose(s.at);
      const ax = X.clone().applyQuaternion(P.quat).setY(0).normalize();
      const along = new THREE.Vector3().crossVectors(UP, ax).normalize();
      const w = (P.def.size?.x ?? 0.6) + 0.3;
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, UP, along));
      const over = P.def.wheel === 'overshot';
      const L = over ? 2.2 : 5, depth = 0.42, y0 = over ? P.pos.y + P.def.radius_m + 0.05 : 0;
      const race = new THREE.Group();
      race.position.copy(P.pos).setY(y0);
      if (over) race.position.addScaledVector(along, -L / 2 + 0.25);
      race.quaternion.copy(q);
      const bx = (wx, hy, dz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(wx, hy, dz), timberMat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; race.add(m); };
      bx(w + 0.12, 0.05, L, 0, 0.025, 0);
      bx(0.06, depth, L, -w / 2 - 0.03, depth / 2, 0);
      bx(0.06, depth, L, w / 2 + 0.03, depth / 2, 0);
      if (over) for (const zz of [-L / 2 + 0.3, L / 2 - 0.3]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, y0, 0.12), timberMat); leg.position.set(0, -y0 / 2, zz); leg.castShadow = true; race.add(leg); }
      const surf = new THREE.Mesh(new THREE.PlaneGeometry(w, L), streamMat.clone());
      surf.material.normalMap = riverTexture(); surf.material.normalScale = new THREE.Vector2(0.5, 0.5);
      surf.rotation.x = -Math.PI / 2; surf.position.y = 0.36;
      race.add(surf);
      let fall = null;
      if (over) { fall = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, 0.8), fallMat); fall.position.set(0, -0.3, L / 2 + 0.05); race.add(fall); }
      root.add(race);
      out.update = (dt) => {
        surf.visible = s.on !== false;
        if (fall) fall.visible = s.on !== false;
        if (surf.material.normalMap) surf.material.normalMap.offset.y -= dt * (s.on !== false ? 0.9 : 0);
      };
    } else if (s.kind === 'wind') {
      const P = itemPose(s.at);
      const ax = X.clone().applyQuaternion(P.quat).normalize();
      const streaks = [];
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false });
      for (let i = 0; i < 40; i++) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.6, 4), mat);
        m.quaternion.setFromUnitVectors(UP, ax);
        m.userData.seed = { a: Math.random() * TAU, r: Math.random() * P.def.radius_m, u: Math.random() };
        root.add(m); streaks.push(m);
      }
      out.update = (dt) => {
        const k = s.wind_m_s / 7;
        for (const m of streaks) {
          const sd = m.userData.seed;
          sd.u = (sd.u + dt * 0.12 * Math.max(0.2, k)) % 1;
          const perp1 = new THREE.Vector3().crossVectors(ax, UP).normalize(), perp2 = new THREE.Vector3().crossVectors(ax, perp1);
          m.position.copy(P.pos).addScaledVector(perp1, Math.cos(sd.a) * sd.r).addScaledVector(perp2, Math.sin(sd.a) * sd.r).addScaledVector(ax, (sd.u - 0.5) * 14);
          m.material.opacity = 0.2 * Math.sin(sd.u * Math.PI) * Math.min(1.5, k);
        }
      };
    } else if (s.kind === 'steam') {
      const boiler = S.world.items.find((i) => S.defs[i.defId]?.kind === 'boiler');
      const light = new THREE.PointLight(0xff7a30, 0, 5, 2);
      const where = boiler ? v3(boiler.pos) : itemPose(s.at).pos;
      light.position.copy(where).setY(0.3);
      root.add(light);
      out.update = (dt, t) => { light.intensity = s.on !== false ? 1.4 + 0.4 * Math.sin(t * 13) * Math.sin(t * 7.1) : 0; };
    }
    return out;
  }
  function poseNow(id) {
    const b = (frame || still)?.bodies?.[id];
    return b ? { pos: b.pos, quat: b.quat } : {};
  }
  function crankAngle(id, f) {
    const it = S.world.items.find((i) => i.id === id);
    const b = f.bodies[id];
    if (!it || !b) return 0;
    // The turn between the built pose and now, about the crank's own axis.
    const q0 = q4(it.quat), q1 = q4(b.quat);
    const d = q1.multiply(q0.invert());
    const ang = 2 * Math.acos(Math.min(1, Math.abs(d.w)));
    const ax = new THREE.Vector3(d.x, d.y, d.z);
    const own = X.clone().applyQuaternion(q4(it.quat));
    return ax.dot(own) * Math.sign(d.w || 1) >= 0 ? ang : TAU - ang;
  }

  // ── Running ────────────────────────────────────────────────────────────────────────────────
  function showFrame(f) {
    frame = f;
    if (f) for (const [id, r] of Object.entries(f.ropes || {})) r.haul = (r.haul ?? 0);
    applyFrame(f || still);
  }
  const hauled = new Map();
  function update(dt, t) {
    if (frame) {
      for (const [id, r] of Object.entries(frame.ropes || {})) { const h = (hauled.get(id) ?? 0) + (r.hauled_m_s || 0) * dt; hauled.set(id, Math.max(-0.5, Math.min(4, h))); r.haul = hauled.get(id); }
      if (frame.restart) hauled.clear();
    } else hauled.clear();
    for (const d of dress.values()) d.update?.(dt, t, frame || still);
    const k = 0.35 + 0.3 * Math.sin(t * 5);
    if (problems) for (const id of problems) { const v = views.get(id); if (v) tint(v, 0xff3a20, k); }
    if (snapRing.visible) snapRing.material.opacity = 0.55 + 0.35 * Math.sin(t * 6);
    if (ropeRing.visible) ropeRing.material.opacity = 0.6 + 0.3 * Math.sin(t * 6);
  }

  const pick = (raycaster) => {
    const targets = [];
    for (const v of views.values()) if (v.holder.visible) targets.push(v.holder);
    for (const m of ropes.values()) if (m.visible) targets.push(m);
    const hits = raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      let o = h.object;
      while (o && o.userData.freeId == null) o = o.parent;
      if (o) return { id: o.userData.freeId, point: group.worldToLocal(h.point.clone()) };
    }
    return null;
  };

  return {
    group, sync, setHeld, setThread, setRing, showFrame, update, pick,
    setHover(id, ok = true) { if (hover === id && hoverOk === ok) return; hover = id; hoverOk = ok; applyTints(); },
    setProblems(ids) { problems = ids && ids.length ? [...ids] : null; applyTints(); },
    bounds() {
      const b = new THREE.Box3();
      for (const it of S.world.items) {
        const d = S.defs[it.defId];
        if (!d || d.kind === 'rope' || d.kind === 'chain') continue;
        const h = Math.max(d.size.x, d.size.y, d.size.z) / 2;
        b.expandByPoint(v3(it.pos).addScalar(-h)); b.expandByPoint(v3(it.pos).addScalar(h));
      }
      // The people working it are part of the picture too.
      for (const d of dress.values()) for (const m of d.people) {
        const p = m.object3D.position;
        if (!m.object3D.parent) continue;
        b.expandByPoint(new THREE.Vector3(p.x - 0.35, 0, p.z - 0.35)); b.expandByPoint(new THREE.Vector3(p.x + 0.35, 1.8, p.z + 0.35));
      }
      return b;
    },
    get ready() { return ready; },
    dispose() {
      for (const v of views.values()) v.model.dispose?.();
      for (const m of ropes.values()) m.geometry.dispose();
      for (const d of dress.values()) d.dispose();
      if (heldView) heldView.model.dispose?.();
      if (thread) thread.geometry.dispose();
      snapRing.geometry.dispose();
      group.removeFromParent();
    },
  };
}
