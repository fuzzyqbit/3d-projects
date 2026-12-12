// Loose parts: anything set down that is not held and not joined into a machine falls under
// gravity, comes to rest on the highest box or part beneath it, and topples when its centre of
// mass is outside what it stands on. Simple rigid-body contact, written for this game (no
// physics library: ruling in the design).
//
//   stepLoose(items, colliderBoxes, dt, opts?)
//     items: Items {id, defId, pos, quat, vel?, on?, held?, joined?, fixedInRoom?}, changed in place.
//     colliderBoxes: [{id?, min, max, solid?}] (solid: false boxes are ignored).
//     opts: {defs, skip: Set of item ids, floorY}
//
// Rulings: a toppling part turns a quarter turn about the edge it tips over and then falls
// again (box-shaped parts land on a face); parts do not slide or bounce; no part rests on one
// that is still falling.
import { defOf } from './mech/fixtures.js';
import { G } from './mech/constants.js';
import { add, sub, scale, cross, norm, qRotate, qMul, qNorm, qAxisAngle, rotatedHalf, finite } from './vec.js';

export const LOOSE_G = G;
const REST_EPS = 1e-4; // m: closer than this to a surface counts as resting on it
const MAX_DT = 1 / 30;
const MAX_FALL = 30; // m/s, a terminal speed so nothing tunnels or explodes

const isFin = (v) => v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

function sanitize(it) {
  if (!isFin(it.pos)) it.pos = { x: finite(it.pos?.x), y: finite(it.pos?.y), z: finite(it.pos?.z) };
  if (!isFin(it.vel)) it.vel = { x: 0, y: 0, z: 0 };
  const q = it.quat;
  if (!q || ![q.x, q.y, q.z, q.w].every(Number.isFinite)) it.quat = { x: 0, y: 0, z: 0, w: 1 };
  else it.quat = qNorm(q);
}

function boxOf(it, def) {
  const h = rotatedHalf(scale(def.size || { x: 0.1, y: 0.1, z: 0.1 }, 0.5), it.quat);
  return { min: sub(it.pos, h), max: add(it.pos, h), h };
}

const overlapXZ = (a, b, e = 1e-6) => a.min.x < b.max.x - e && a.max.x > b.min.x + e && a.min.z < b.max.z - e && a.max.z > b.min.z + e;

export function stepLoose(items, colliderBoxes, dt, opts = {}) {
  dt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.25)) : 0;
  if (!items || !items.length || dt === 0) {
    for (const it of items || []) sanitize(it);
    return items;
  }
  const n = Math.max(1, Math.ceil(dt / MAX_DT));
  for (let i = 0; i < n; i++) substep(items, colliderBoxes || [], dt / n, opts);
  return items;
}

function substep(items, boxes, h, opts) {
  const skip = opts.skip || new Set();
  const floorY = opts.floorY ?? null;
  const solids = boxes.filter((b) => b && b.min && b.max && b.solid !== false);
  const live = [];
  for (const it of items) {
    if (!it) continue;
    sanitize(it);
    const def = defOf(opts.defs, it.defId);
    if (!def) continue;
    const still = it.held || it.joined || it.fixedInRoom || skip.has(it.id);
    live.push({ it, def, still, box: boxOf(it, def) });
  }
  // Lowest first, so a part settles onto one that has already settled.
  live.sort((a, b) => a.box.min.y - b.box.min.y);
  const settled = new Set();
  for (const L of live) {
    const { it, def } = L;
    if (L.still) { settled.add(L); continue; }
    if (it.tip) { stepTip(it, def, h); L.box = boxOf(it, def); continue; }

    // What is under it: boxes and resting parts whose footprint overlaps its own.
    const bottom = L.box.min.y;
    const below = [];
    for (const b of solids) if (overlapXZ(L.box, b) && b.max.y <= bottom + REST_EPS + 1e-9) below.push({ id: b.id ?? null, top: b.max.y, box: b });
    for (const S of settled) {
      if (S === L || S.it.tip) continue;
      if (overlapXZ(L.box, S.box) && S.box.max.y <= bottom + REST_EPS + 1e-9) below.push({ id: S.it.id, top: S.box.max.y, box: S.box });
    }
    let top = -Infinity, under = [];
    for (const u of below) {
      if (u.top > top + 1e-9) { top = u.top; under = [u]; } else if (Math.abs(u.top - top) <= 1e-9) under.push(u);
    }
    if (!Number.isFinite(top) && floorY != null) { top = floorY; under = [{ id: 'floor', top: floorY, box: { min: { x: -Infinity, z: -Infinity }, max: { x: Infinity, z: Infinity } } }]; }

    if (!Number.isFinite(top) || bottom > top + REST_EPS) {
      // Falling.
      it.on = null;
      const vy = Math.max(-MAX_FALL, (it.vel.y || 0) - LOOSE_G * h);
      let y = it.pos.y + vy * h;
      if (Number.isFinite(top) && y - L.box.h.y <= top) {
        y = top + L.box.h.y;
        it.vel = { x: 0, y: 0, z: 0 };
        it.on = under[0].id;
      } else it.vel = { x: 0, y: vy, z: 0 };
      it.pos = { ...it.pos, y };
      L.box = boxOf(it, def);
      if (it.on != null) { settled.add(L); maybeTip(L, under); }
      continue;
    }
    // Resting.
    it.pos = { ...it.pos, y: top + L.box.h.y };
    it.vel = { x: 0, y: 0, z: 0 };
    it.on = under[0].id;
    L.box = boxOf(it, def);
    settled.add(L);
    maybeTip(L, under);
  }
}

// Its centre of mass in world space.
function comOf(it, def) {
  return add(it.pos, qRotate(it.quat, def.com || { x: 0, y: 0, z: 0 }));
}

// If its centre of mass is outside what it stands on, start it toppling over the nearest edge.
function maybeTip(L, under) {
  const { it, def, box } = L;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const u of under) {
    const ax0 = Math.max(box.min.x, u.box.min.x), ax1 = Math.min(box.max.x, u.box.max.x);
    const az0 = Math.max(box.min.z, u.box.min.z), az1 = Math.min(box.max.z, u.box.max.z);
    if (ax1 <= ax0 || az1 <= az0) continue;
    x0 = Math.min(x0, ax0); x1 = Math.max(x1, ax1); z0 = Math.min(z0, az0); z1 = Math.max(z1, az1);
  }
  if (!(x1 > x0 && z1 > z0)) return;
  const c = comOf(it, def);
  const over = [
    { d: x0 - c.x, edge: { x: x0, z: c.z }, out: { x: -1, y: 0, z: 0 } },
    { d: c.x - x1, edge: { x: x1, z: c.z }, out: { x: 1, y: 0, z: 0 } },
    { d: z0 - c.z, edge: { x: c.x, z: z0 }, out: { x: 0, y: 0, z: -1 } },
    { d: c.z - z1, edge: { x: c.x, z: z1 }, out: { x: 0, y: 0, z: 1 } },
  ].sort((a, b) => b.d - a.d)[0];
  if (!(over.d > 1e-6)) return;
  // Turning about a horizontal edge so the top goes outwards: axis = up × out.
  const axis = norm(cross({ x: 0, y: 1, z: 0 }, over.out));
  const pivot = over.out.x !== 0 ? { x: over.edge.x, y: box.min.y, z: it.pos.z } : { x: it.pos.x, y: box.min.y, z: over.edge.z };
  it.tip = { axis, pivot, angle: 0, omega: 0 };
  it.on = null;
}

// Toppling: θ̈ = m·g·d / I about the edge, until a quarter turn, then it falls again.
function stepTip(it, def, h) {
  const t = it.tip;
  const m = Math.max(def.mass_kg || 1, 1e-3);
  const c = comOf(it, def);
  const r = sub(c, t.pivot);
  // Torque about the axis from gravity at the centre of mass.
  const tau = cross(r, { x: 0, y: -m * LOOSE_G, z: 0 });
  const tq = tau.x * t.axis.x + tau.y * t.axis.y + tau.z * t.axis.z;
  const s = def.size || { x: 0.1, y: 0.1, z: 0.1 };
  const Icm = (m * (s.x * s.x + s.y * s.y + s.z * s.z)) / 18; // a box's mean moment, about its centre
  const rp = sub(r, scale(t.axis, r.x * t.axis.x + r.y * t.axis.y + r.z * t.axis.z));
  const I = Icm + m * (rp.x * rp.x + rp.y * rp.y + rp.z * rp.z);
  // Once past balance it keeps going; a nudge starts it from exactly balanced.
  t.omega = Math.max(t.omega + (tq / I) * h, 0.2);
  let dA = t.omega * h;
  let done = false;
  if (t.angle + dA >= Math.PI / 2) { dA = Math.PI / 2 - t.angle; done = true; }
  t.angle += dA;
  const q = qAxisAngle(t.axis, dA); // turning about up×out (the way gravity's torque points) tips the top outwards
  it.pos = add(t.pivot, qRotate(q, sub(it.pos, t.pivot)));
  it.quat = qNorm(qMul(q, it.quat));
  if (done) {
    it.tip = null;
    it.vel = { x: 0, y: 0, z: 0 };
  }
}
