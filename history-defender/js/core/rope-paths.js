// Where a finished invention's ropes and chains run: the solver's own paths for the build as it
// stands when every step is done (tied to the beam, over each sheave, down to the load), for the
// hall's scale models, which are drawn without a bench's live machine.
//
//   ropePaths(inv, poses, content) -> { [ref]: { points: [{x, y, z}...], tail: {x, y, z} | null } }
//
// poses: { [ref]: {pos, quat} } as the parts stood (display.finalPoses or a run's saved poses).
// Points are in the build's frame. `tail` is how a free end runs on past the last point: a hauling
// rope out to its crew, a tackle's fall hanging off its last sheave (as render/machine.js draws them).
import { startGuide } from './guide.js';
import { machine as runMachine } from './runs.js';
import { solve } from './mech/solve.js';
import { qRotate, add, sub, dot, len } from './vec.js';

const ROPEY = new Set(['rope', 'chain']);

export function ropePaths(inv, poses, content) {
  if (!inv || !content || !inv.parts.some((p) => ROPEY.has(p.mech?.kind))) return {};
  const world = { content };
  try {
    startGuide(world, inv.id, content);
  } catch { return {}; }
  // Every part where it stood, and every join the steps make (with the joins of parts that come with another).
  for (const it of world.items) {
    const p = poses?.[it.id];
    if (!p) continue;
    it.placed = true;
    it.pos = { ...p.pos }; it.quat = { ...p.quat };
  }
  const joins = [];
  inv.steps.forEach((st, i) => {
    for (const j of st.joins || []) joins.push({ ...j, id: `d${i}-${joins.length}`, step: i });
    for (const p of inv.parts) if (p.with && p.with === st.needs?.part) for (const j of p.joins || []) joins.push({ ...j, id: `w${i}-${joins.length}`, step: i });
  });
  world.joins = joins;
  let ropes;
  try {
    const m = runMachine({ world, inv, defs: world.defs }, {});
    ropes = solve(m.graph, { sources: [] }, 0).ropes || {};
  } catch { return {}; }
  const out = {};
  const partOf = (ref) => inv.parts.find((q) => q.ref === ref);
  const at = (ref) => poses?.[ref] ?? partOf(ref)?.pose;
  const portAt = (ref, port) => {
    const p = partOf(ref), pose = at(ref), q = p?.mech?.ports?.find((x) => x.name === port);
    return p && pose && q ? add(pose.pos, qRotate(pose.quat, q.pos)) : null;
  };
  for (const p of inv.parts) {
    if (!ROPEY.has(p.mech?.kind)) continue;
    const mine = joins.filter((j) => (j.a === p.ref || j.b === p.ref) && /^rope-/.test(j.joint));
    let pts = ropes[p.ref]?.points?.map((q) => ({ x: q.x, y: q.y, z: q.z }));
    if (!pts || pts.length < 2) {
      // Tied at one end only (a hauling rope): from where it is tied, out along its free end.
      const tied = mine.filter((j) => j.joint === 'rope-attach');
      if (tied.length !== 1) continue;
      const j = tied[0], other = j.a === p.ref ? j.b : j.a, port = j.a === p.ref ? j.bPort : j.aPort;
      const from = portAt(other, port);
      if (!from) continue;
      pts = [from];
    } else {
      // An end tied to the ground is staked out beyond the rope's own place, not at the build's middle.
      if (mine.some((j) => j.joint === 'rope-attach' && (j.a === 'ground' || j.b === 'ground')) && at(p.ref)) pts = stakeOut(pts, at(p.ref).pos);
      // A chain hung from an arch head lies along the arc's face before it hangs free.
      for (const j of mine) {
        const other = j.a === p.ref ? j.b : j.a, op = partOf(other);
        if (op?.defId === 'arch-head' && j.joint === 'rope-attach' && at(other)) pts = hangFromArch(pts, at(other).pos, op);
      }
    }
    out[p.ref] = { points: pts, tail: freeTail(p.ref, joins) };
  }
  return out;
}

/**
 * A rope with an end tied to the ground: the solver ties it at the build's origin; the stake is put
 * out on the ground beyond the rope's own laid-out place (its middle, c), as a guy is staked out.
 */
export function stakeOut(pts, c) {
  const out = pts.slice();
  const k = len(out[0]) < len(out[out.length - 1]) ? 0 : out.length - 1, far = out[k === 0 ? out.length - 1 : 0];
  out[k] = { x: 2 * c.x - far.x, y: 0, z: 2 * c.z - far.z };
  return out;
}

// The arch head as drawn (art/parts-steam.js) runs 0.36 rad either side of level; the chain is
// fastened just short of its top end.
const ARCH_TOP = 0.36 * 0.95;

/**
 * A chain tied to an arch head (centre c, the beam's pivot; `arch` its invention part): the end at
 * the arc is moved up the face to where the drawn arch head's top is (the solver ties it higher,
 * at its port), then laid round the face to where it leaves for the other end.
 */
export function hangFromArch(pts, c, arch) {
  const R = arch.mech?.radius_m ?? null;
  const k = pts.findIndex((q, i) => (i === 0 || i === pts.length - 1) && Math.abs(Math.hypot(q.x - c.x, q.y - c.y) - (R ?? Math.hypot(q.x - c.x, q.y - c.y))) < 0.08);
  if (k < 0) return pts;
  const port = arch.mech?.ports?.find((q) => q.name === 'endR' || q.name === 'end');
  const portElev = port ? Math.atan2(Math.abs(port.pos.y), Math.abs(port.pos.x)) : ARCH_TOP;
  const a = pts[k], r = Math.hypot(a.x - c.x, a.y - c.y);
  let th = Math.atan2(a.y - c.y, a.x - c.x);
  const drop = Math.max(0, portElev - ARCH_TOP), right = Math.cos(th) >= 0;
  th += (right ? -1 : 1) * Math.sign(Math.sin(th)) * drop;
  const start = { x: c.x + Math.cos(th) * r, y: c.y + Math.sin(th) * r, z: a.z };
  const arc = wrapArc(c, start, pts[k === 0 ? 1 : pts.length - 2]);
  const out = pts.slice();
  if (k === 0) out.splice(0, 1, ...arc); else out.splice(out.length - 1, 1, ...arc.reverse());
  return out;
}

/**
 * The arc a rope or chain lies along on a drum or arch head of centre c from where it is tied (a)
 * round to where it leaves the face towards b: [a, ..., the leaving point]. In the vertical plane
 * through c (the beam's plane, z constant).
 */
export function wrapArc(c, a, b) {
  const R = Math.hypot(a.x - c.x, a.y - c.y);
  const ang0 = Math.atan2(a.y - c.y, a.x - c.x);
  const pt = (t) => ({ x: c.x + Math.cos(t) * R, y: c.y + Math.sin(t) * R, z: a.z });
  // Wrapped while the way to b cuts into the face: dot(b - p, p - c) < 0.
  const cut = (t) => { const p = pt(t); return dot(sub(b, p), sub(p, c)); };
  const step = (cut(ang0 + 0.01) > cut(ang0) ? 1 : -1) * (Math.PI / 90);
  const out = [{ ...a }];
  let t = ang0;
  for (let i = 0; i < 180 && cut(t) < 0; i++) { t += step; out.push(pt(t)); }
  return out;
}

/** A free end's run past the rope's last point (the same rule as the bench's machine view). */
export function freeTail(ref, joins) {
  if (ref === 'haul-ropes') return { x: 5, y: 0.6, z: 0 };
  const mine = joins.filter((j) => j.a === ref || j.b === ref);
  const attach = mine.filter((j) => j.joint === 'rope-attach').length, over = mine.some((j) => j.joint === 'rope-over');
  if (mine.length && mine.every((j) => j.joint === 'rope-over' || j.joint === 'rope-attach') && attach === 1 && over) return { x: 0, y: -1.5, z: 0.4 };
  return null;
}
