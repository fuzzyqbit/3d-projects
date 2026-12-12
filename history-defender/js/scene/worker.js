// The agent of the time-guard at work in a guided build's yard, putting right what was broken. The build camera orbits the machine, so the
// player's own figure is not followed there; this one stands in the yard by the work: beside where
// the next part goes, reaching for it, carrying it, setting it in place and knocking it home, and
// doing each step's work (pouring, hauling, turning a valve, hammering). When the machine runs he
// works it as its people did: treading the crane's wheel from inside, treading the screw's cleats,
// treading the pot bellows, hauling down on the shaduf's pole, at the engine's valves on the
// cylinder floor, walking ahead of the sledge on the haul.
//
//   createWorker({ world, view, camera, origin, holes, bounds, avoid }) -> { object3D, update(dt, s), say(event), dispose() }
//     holes, bounds: in the build's frame; avoid: the yard's footprints, in the room's (render/yard.js solids)
//     s: { ghost, held, step, playing, frame }     (from the workbench each frame)
//     say(e): the guide's events ('stepDone' with the step done, 'act' with the part worked)
//
// He keeps out of the camera's way: his spot is chosen round the work on the side away from the
// camera, never in a part, a pit or the river, and he is hidden if the camera comes right up to him.
// Poses are art/guard.js's (setPose(action, t, stride): the inventor's bench poses on the agent, the
// blaster at the hip); the whole figure is turned, raised and
// leant for the rest.
import * as THREE from 'three';
import { guard } from '../art/guard.js';

/** What a step's work looks like, by the part worked: a guard pose, or a special way of working. */
export const ACT_POSE = {
  'leather-left': 'bellows', hopper: 'pour', race: 'crank', treads: 'tread', 'haul-ropes': 'haul', bucket: 'shaduf',
  regulator: 'turn', 'valve-chest': 'turn', boiler: 'pour', piston: 'pour', crucible: 'pour', 'water-jar': 'pour',
  'cubit-rod': 'reach', scale: 'reach', 'mould-b': 'reach', axe: 'hammer', treadwheel: 'treadwheel', charcoal: 'place',
};
/** How each machine is worked when it runs (by invention). */
export const RUN_POSE = {
  shaduf: 'shaduf', 'treadwheel-crane': 'treadwheel', 'archimedes-screw': 'tread', 'pot-bellows-hearth': 'bellows',
  'block-sledge-ramp': 'haul', 'newcomen-atmospheric-engine': 'valves', 'watt-separate-condenser-engine': 'valves',
  'vitruvian-water-mill': 'watch', 'bronze-axe-casting': 'hammer', nilometer: 'watch',
};
// Joints whose part is knocked home with a mallet once it is set in place.
const KNOCK = new Set(['fixed', 'peg', 'bolt', 'lashing', 'hinge', 'bearing', 'axle', 'fulcrum']);

const BODY_H = 1.85, WALK = 1.5;
const tmp = new THREE.Vector3(), tq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);

export function createWorker({ world, view, camera, origin = { x: 0, y: 0, z: 0 }, holes = [], bounds = null, avoid = [] }) {
  const hero = guard();
  const object3D = hero.object3D;
  object3D.name = 'worker';
  object3D.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.noPick = true; } });
  const inv = world.guide.inv;
  const part = (ref) => inv.parts.find((p) => p.ref === ref);
  const item = (ref) => world.items.find((i) => i.id === ref);
  const st = { pos: null, yaw: 0, want: null, wantYaw: 0, action: 'idle', t: 0, gait: 'idle', gaitT: 0, until: 0, spotFor: null, lift: 0, lean: 0, rethink: 0, clock: 0 };

  // ── Where he may stand: on the floor of the yard, not in a part, a pit or the river.
  function blockers() {
    const out = [];
    for (const it of world.items) {
      if (!it.placed || it.hidden) continue;
      const p = part(it.id);
      if (!p || p.mech.kind === 'rope' || p.mech.kind === 'chain') continue;
      const s = p.mech.size, q = new THREE.Quaternion(it.quat.x, it.quat.y, it.quat.z, it.quat.w);
      const b = new THREE.Box3();
      for (let i = 0; i < 8; i++) b.expandByPoint(tmp.set((i & 1 ? 0.5 : -0.5) * s.x, (i & 2 ? 0.5 : -0.5) * s.y, (i & 4 ? 0.5 : -0.5) * s.z).applyQuaternion(q).add(new THREE.Vector3(it.pos.x, it.pos.y, it.pos.z)));
      if (b.min.y > BODY_H || b.max.y < 0.05) continue;
      out.push(b);
    }
    return out;
  }
  function standable(x, z, boxes, r = 0.28) {
    if (bounds && (x < bounds.x0 + 0.4 || x > bounds.x1 - 0.4 || z < bounds.z0 + 0.4 || z > bounds.z1 - 0.4)) return false;
    for (const h of holes) if (x + r > h.x0 && x - r < h.x1 && z + r > h.z0 && z - r < h.z1) return false;
    for (const h of avoid) if (x + r > h.x0 - origin.x && x - r < h.x1 - origin.x && z + r > h.z0 - origin.z && z - r < h.z1 - origin.z) return false;
    for (const b of boxes) if (x + r > b.min.x && x - r < b.max.x && z + r > b.min.z && z - r < b.max.z) return false;
    return true;
  }
  /** The camera's place in the build's frame. */
  function cameraAt() { return camera.position.clone().sub(new THREE.Vector3(origin.x, origin.y ?? 0, origin.z)); }
  /** A spot to work at target T (build frame): near it, on the side away from the camera, clear. */
  function spotFor(T) {
    const boxes = blockers(), C = cameraAt();
    const away = new THREE.Vector2(T.x - C.x, T.z - C.z).normalize();
    let best = null;
    for (const rho of [0.55, 0.8, 1.1, 1.5, 2.0, 2.7, 3.5]) {
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2, x = T.x + Math.cos(a) * rho, z = T.z + Math.sin(a) * rho;
        if (!standable(x, z, boxes)) continue;
        // Beyond the work from the camera, or to one side; never between them. Near where he is.
        const side = (Math.cos(a) * away.x + Math.sin(a) * away.y);
        // Seen, not hidden behind the machine: the camera's line to his chest clear of the parts.
        const chest = new THREE.Vector3(x, 1.2, z), ray = new THREE.Ray(C, chest.clone().sub(C).normalize()), far = C.distanceTo(chest) - 0.4;
        const hidden = boxes.some((b) => { const h = ray.intersectBox(b, tmp); return h && h.distanceTo(C) < far; });
        const score = side * 1.2 - rho * 0.5 - (hidden ? 2.5 : 0) - (st.pos ? Math.hypot(x - st.pos.x, z - st.pos.z) * 0.08 : 0);
        if (!best || score > best.score) best = { x, z, score };
      }
      if (best && best.score > 0.2 - rho * 0.5) break;
    }
    return best ?? { x: T.x + 1.2, z: T.z + 1.2 };
  }

  // ── Running the machine: the spot and the way of working it.
  function runSpot(kind, frame) {
    const B = (ref) => frame?.bodies?.[ref]?.pos ?? item(ref)?.pos ?? part(ref)?.pose.pos;
    switch (kind) {
      case 'treadwheel': {
        // Inside the wheel, near its face towards the camera, so he is seen between the spokes.
        const w = part('treadwheel'), c = B('treadwheel'), side = cameraAt().x >= c.x ? 1 : -1;
        return { x: c.x + side * Math.min(0.4, w.mech.size.x / 2 - 0.2), y: c.y - w.mech.size.y / 2 + 0.14, z: c.z - 0.35, yaw: 0, pose: 'walk', inside: true };
      }
      case 'tread': { const t = part('treads'), c = B('treads'); return { x: c.x - 0.1, y: c.y + t.mech.size.y / 2 + 0.05, z: c.z + 0.1, yaw: 0, pose: 'walk', lean: 0.12 }; }
      case 'bellows': {
        // The casting's hearth stands ready with its bellows worked off-stage: he tends the work instead.
        if (!part('bellows-left') || !part('bellows-right')) return null;
        const a = B('bellows-left'), b = B('bellows-right'), h = part('bellows-left').mech.size.y, at = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, fire = B('hearth') ?? { x: 0, z: 0 }; return { x: at.x, y: (a.y + b.y) / 2 + h / 2 + 0.02, z: at.z, yaw: lookYaw(at, fire), pose: 'walk', narrow: true };
      }
      case 'shaduf': { const bk = B('bucket'); return { x: Math.min(bk.x - 0.75, 2.25), y: 0, z: bk.z + 0.45, yaw: -Math.PI / 2, pose: 'haul' }; }
      case 'haul': { const s = B('sledge') ?? { x: 0, y: 0, z: 0 }; return { x: s.x + 2.6, y: Math.max(0, (s.y ?? 0) - 0.2), z: 0.7, yaw: -Math.PI / 2, pose: 'walk', lean: 0.14 }; }
      case 'valves': {
        const c = part('cylinder');
        if (!c) break;
        const fy = c.pose.pos.y - c.mech.size.y / 2 - 0.02;
        if (fy > 1.5) return { x: c.pose.pos.x + 0.35, y: fy, z: c.pose.pos.z - 0.95, yaw: Math.PI, pose: 'turn' };
        const v = part('valve-chest') ?? part('regulator');
        return { x: (v ?? c).pose.pos.x + 0.6, y: 0, z: (v ?? c).pose.pos.z - 0.9, yaw: Math.PI * 0.8, pose: 'turn' };
      }
      default:
    }
    return null;
  }

  function lookYaw(from, to) { return Math.atan2(-(to.x - from.x), -(to.z - from.z)); } // he faces -z at yaw 0

  // ── The guide's events: a part set in place, a step's work begun.
  function say(e) {
    if (!e) return;
    if (e.type === 'stepDone' && e.step != null) {
      const s = inv.steps[e.step], n = s?.needs;
      if (!n) return;
      if (n.joint === 'operate' || n.joint === 'fill' || n.joint === 'pour') { begin(ACT_POSE[n.part] ?? 'reach', 2.8); return; }
      if (n.joint === 'heat-to') return;
      begin('place', 1.0);
      if (KNOCK.has(n.joint)) st.next = { action: /rope/.test(n.joint) ? 'reach' : 'hammer', secs: 1.6 };
    }
  }
  function begin(action, secs) { st.action = action; st.t = 0; st.until = secs; st.next = null; }

  // ── Each frame.
  function update(dt, s) {
    st.clock += dt;
    st.t += dt;
    if (st.until && st.t > st.until) { if (st.next) { const n = st.next; begin(n.action, n.secs); } else { st.action = 'idle'; st.until = 0; } }
    const step = s.step, g = s.ghost;
    let special = null, target = null;
    // What he is doing now: running the machine, a step's long work (the bellows, the season), or the next part.
    if (s.playing) special = runSpot(RUN_POSE[inv.id], s.frame);
    else if (step?.needs.joint === 'heat-to' && world.guide.proc?.bellows) special = runSpot('bellows');
    else if (st.until && ['bellows', 'tread', 'treadwheel', 'haul', 'shaduf'].includes(st.action)) special = runSpot(st.action, null);
    if (!special) {
      const ref = g?.ref ?? step?.needs.part;
      const it = ref ? item(ref) : null;
      const p = g?.pos ?? (it?.placed ? it.pos : part(ref)?.pose.pos);
      if (p) target = { x: p.x, y: p.y, z: p.z };
    }
    // Where to stand: the special place, or a spot by the work (rethought now and then as the camera moves).
    if (special) { st.want = { x: special.x, y: special.y, z: special.z }; st.wantYaw = special.yaw; }
    else if (target) {
      st.rethink -= dt;
      const key = `${g?.ref ?? ''}:${step ? world.guide.step : 'done'}`;
      if (st.spotFor !== key || st.rethink <= 0) {
        const sp = spotFor(target);
        if (st.spotFor !== key || !st.want || Math.hypot(sp.x - st.want.x, sp.z - st.want.z) > 1.2) st.want = { x: sp.x, y: 0, z: sp.z };
        st.spotFor = key; st.rethink = 2.0;
      }
      st.wantYaw = lookYaw(st.want, target);
    } else if (!st.want) { const sp = spotFor({ x: 0, y: 0, z: 0 }); st.want = { x: sp.x, y: 0, z: sp.z }; st.wantYaw = lookYaw(st.want, { x: 0, z: 0 }); }
    if (!st.pos) st.pos = { ...st.want }, st.yaw = st.wantYaw;
    // Walk there (a jump up onto a wheel or a screw is a step up).
    const dx = st.want.x - st.pos.x, dz = st.want.z - st.pos.z, dist = Math.hypot(dx, dz);
    let gait = null;
    if (dist > 0.12 && !special?.inside) {
      const k = Math.min(1, (WALK * dt) / dist);
      st.pos.x += dx * k; st.pos.z += dz * k;
      st.yaw = turnTo(st.yaw, Math.atan2(-dx, -dz), dt * 8);
      gait = 'walk';
    } else {
      st.pos.x = st.want.x; st.pos.z = st.want.z;
      st.yaw = turnTo(st.yaw, st.wantYaw, dt * 5);
    }
    st.pos.y += ((special ? st.want.y : 0) - st.pos.y) * Math.min(1, dt * (dist < 0.3 ? 10 : 3));
    // The pose: walking there, or the work.
    let action, t, lean = 0;
    if (gait) { action = 'walk'; t = st.clock; }
    else if (special) { action = special.pose; t = st.clock * (special.narrow ? 0.8 : 1); lean = special.lean ?? 0; }
    else { action = st.action === 'idle' && s.held ? 'hold' : st.action; t = st.action === 'idle' && s.held ? st.clock : st.t; }
    if (!gait && (action === 'haul' || action === 'shaduf')) {
      // Hauling down hand over hand: a reach up, a pull down, in time with the bucket when it runs.
      const bk = s.frame?.bodies?.bucket?.pos?.y;
      const u = bk != null ? Math.max(0, Math.min(1, (bk + 1.7) / 2.0)) : 0.5 + 0.5 * Math.sin(st.clock * 2.4);
      action = 'reach'; t = 0.15 + 0.35 * u; lean = 0.12 + 0.2 * (1 - u);
    }
    st.gait = action;
    hero.setPose(action, t, 0);
    object3D.position.set(st.pos.x, st.pos.y, st.pos.z);
    object3D.quaternion.setFromAxisAngle(up, st.yaw);
    if (lean) object3D.quaternion.multiply(tq.setFromAxisAngle(tmp.set(1, 0, 0), -lean));
    // Out of the camera's way: hidden if the camera comes right up to him.
    const C = cameraAt();
    object3D.visible = Math.hypot(C.x - st.pos.x, C.y - (st.pos.y + 1.2), C.z - st.pos.z) > 1.1;
  }

  function dispose() { hero.dispose(); }
  return { object3D, update, say, dispose, get state() { return st; } };
}

function turnTo(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, k);
}
