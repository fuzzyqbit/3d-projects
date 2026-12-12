// What a fight looks like beyond its figures: the bolts (blue from the time-guard's blasters,
// violet from the Collectors' lances), sparks where one lands, dust off the ground, the rifts the
// Collectors step out of, the flash a stunned one leaves, the flare off a heavy's shield, the
// Curator's escape, and the soft ripple where a guard's bolt stopped short of one of the people.
// Pooled, so a fight allocates nothing a frame, and each kind is a draw or a handful.
// (After Boarding Party's render/effects.js. Nothing here breaks, burns or scars: a stun bolt
// leaves a spark and no mark, and nobody is hurt, so there is no debris, wreck or scorch.)
import * as THREE from 'three';
import { createParticles } from './particles.js';
import { kick } from './jolt.js';
import { RIFT_LEAD } from '../combat/encounter.js';

const Z = new THREE.Vector3(0, 0, 1);
/** The blaster's blue and the Collectors' violet (their trim's, art/collector.js TRIM, lifted to glow). */
export const BOLT_COLOUR = Object.freeze({ guard: 0x66d6ff, collector: 0x9a6cff });
const TINT = { guard: [0.5, 0.85, 1], collector: [0.68, 0.46, 1], pale: [0.92, 0.9, 1], white: [1, 0.96, 1] };
const WHITE_VIOLET = 0xe6dcff, RIPPLE_BLUE = 0xa8e6ff;
/** Bolts drawn a side: the agent's (eleven a second) and six mates' in the air together are some forty-four at most. */
export const MAX_BOLTS = 96;
const MAX_SPARKS = 500, MAX_DUST = 120, MAX_FLASHES = 16, MAX_RIFTS = 12, MAX_RINGS = 16;
// A rift: a tall thin oval of violet light, edge-on to nothing: it always faces whoever looks.
/** A bolt this near the camera is not drawn (metres). */
export const NEAR_CAMERA = 2.2;
const RIFT = { w: 0.72, h: 1.18, up: 1.2, hold: 0.3, close: 0.35 };

// Sparks: brightest at birth (values over 1 bloom), dying down; the tint gives the hue.
function sparkRamp(f, out) { const k = 0.25 + 2.1 * f * f; out[0] = k; out[1] = k; out[2] = k; }
const dustAlpha = (f) => Math.min(1, (1 - f) * 8) * f * 0.32;
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

/** A small round falloff, bright at the middle and nothing at the rim: the map of every flash. */
function softDot(n = 32) {
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.min(1, Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2)), a = (1 - r) * (1 - r);
    data.set([255, 255, 255, Math.round(255 * a)], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createEffects(scene) {
  const group = new THREE.Group();
  group.name = 'fight-effects';
  scene.add(group);
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(1, 1, 1);
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const glow = (color, opacity = 1) => keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));

  // ── Bolts: one instanced draw a side.
  const boltGeo = keep(new THREE.BoxGeometry(0.05, 0.05, 1.0));
  const bolts = {};
  for (const team of ['guard', 'collector']) {
    const mat = keep(new THREE.MeshBasicMaterial({ color: BOLT_COLOUR[team] }));
    mat.color.multiplyScalar(1.7); // over 1: it blooms where the page has bloom
    const m = new THREE.InstancedMesh(boltGeo, mat, MAX_BOLTS);
    m.frustumCulled = false;
    m.count = 0;
    m.userData.noShadow = true;
    group.add(m);
    bolts[team] = m;
  }

  const sparks = createParticles(MAX_SPARKS, { additive: true, soft: 1.2, maxPx: 9, gravity: 9, drag: 1.6, bounce: 0.3, color: sparkRamp });
  const dust = createParticles(MAX_DUST, { soft: 1.6, fog: true, drag: 1.8, rise: 0.5, grow: 1.3, alpha: dustAlpha });
  group.add(sparks.points, dust.points);

  // ── Flashes: a soft glow for a moment (a muzzle, a hit, a Collector going). Each is a sprite of
  // a round falloff made here (nothing is loaded), so it has no edge and always faces the eye.
  const glowMap = keep(softDot());
  const flashes = [];
  for (let i = 0; i < MAX_FLASHES; i++) {
    const m = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowMap, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
    m.visible = false; m.userData.noShadow = true; m.renderOrder = 4;
    group.add(m);
    flashes.push({ mesh: m, life: 0, max: 1, size: 1 });
  }
  let nextFlash = 0;

  // ── Rifts: where a Collector steps out of its own time, and where the Curator goes back.
  const riftRing = keep(new THREE.TorusGeometry(1, 0.035, 6, 40)), riftDisc = keep(new THREE.CircleGeometry(0.97, 32));
  const rifts = [];
  for (let i = 0; i < MAX_RIFTS; i++) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(riftRing, glow(BOLT_COLOUR.collector, 1)), disc = new THREE.Mesh(riftDisc, glow(0x4a28b0, 0.5));
    ring.material.color.multiplyScalar(1.15);
    ring.renderOrder = 4; disc.renderOrder = 3;
    ring.userData.noShadow = disc.userData.noShadow = true;
    g.add(disc, ring);
    g.visible = false;
    group.add(g);
    rifts.push({ g, ring, disc, age: 0, lead: 1, hold: 0, close: 0, size: 1, on: false, sparkT: 0 });
  }
  let nextRift = 0;

  // ── Rings: a ripple facing the eye (a shield's flare, a bolt that stopped short of a local) or lying flat (the held Curator).
  const ringGeo = keep(new THREE.RingGeometry(0.88, 1, 40));
  const rings = [];
  for (let i = 0; i < MAX_RINGS; i++) {
    const m = new THREE.Mesh(ringGeo, glow(0xffffff, 0));
    m.visible = false; m.renderOrder = 4; m.userData.noShadow = true;
    group.add(m);
    rings.push({ mesh: m, age: 0, life: 1, from: 0.1, to: 1, peak: 1, flat: false, on: false, wait: 0 });
  }
  let nextRing = 0;
  const streams = []; // sparks that keep coming for a while: the Curator's escape {x, y, z, until, next}
  let clock = 0, lastField = null;

  const groundAt = (field, p) => { const g = field?.collider?.groundHeight?.(p.x, p.y, p.z, 0.05); return g > -1e9 ? g : -Infinity; };

  /** n sparks from p at about `speed`, thrown along `dir` (spread 0..1; 1 is every way), landing on `floor`. */
  function spark(p, n, speed, tint = TINT.pale, dir = null, spread = 1, floor = -Infinity, size = 0.03) {
    for (let i = 0; i < n; i++) {
      let vx = Math.random() - 0.5, vy = Math.random() - 0.3, vz = Math.random() - 0.5;
      const l = Math.hypot(vx, vy, vz) || 1;
      vx /= l; vy /= l; vz /= l;
      if (dir) { vx = dir.x + vx * spread; vy = dir.y + vy * spread; vz = dir.z + vz * spread; const m = Math.hypot(vx, vy, vz) || 1; vx /= m; vy /= m; vz /= m; }
      const sp = speed * (0.35 + Math.random() * 0.9);
      sparks.emit(p.x, p.y, p.z, vx * sp, vy * sp + speed * 0.15, vz * sp, size * (0.7 + Math.random() * 0.7), 0.22 + Math.random() * 0.4, tint, floor);
    }
  }
  /** A puff of dust off the ground at p. */
  function puff(p, n, s, life) {
    for (let i = 0; i < n; i++) {
      const g = 0.75 + Math.random() * 0.5;
      dust.emit(p.x + (Math.random() - 0.5) * s, p.y + Math.random() * s * 0.4, p.z + (Math.random() - 0.5) * s,
        (Math.random() - 0.5) * 1.0, 0.3 + Math.random() * 0.7, (Math.random() - 0.5) * 1.0, s * (0.7 + Math.random() * 0.6), life * (0.7 + Math.random() * 0.6), [0.34 * g, 0.31 * g, 0.26 * g]);
    }
  }
  function flash(p, size, life, color = 0xffffff) {
    const f = flashes[nextFlash]; nextFlash = (nextFlash + 1) % MAX_FLASHES;
    f.mesh.position.set(p.x, p.y, p.z);
    f.mesh.material.color.setHex(color);
    f.life = f.max = life; f.size = size; f.mesh.visible = true;
  }
  /** A rift standing on the ground at p: it opens over `lead`, stands `hold`, shuts over `close`. */
  function rift(p, { lead = RIFT_LEAD, hold = RIFT.hold, close = RIFT.close, size = 1 } = {}) {
    const r = rifts[nextRift]; nextRift = (nextRift + 1) % MAX_RIFTS;
    r.g.position.set(p.x, p.y + RIFT.up * size, p.z);
    Object.assign(r, { age: 0, lead, hold, close, size, on: true, sparkT: 0 });
    r.g.visible = true;
    r.g.scale.set(0.001, 0.001, 1);
    return r;
  }
  /** A ring of light at p growing from `from` to `to` metres over `life`, after `wait`; flat: lying on the ground. */
  function ring(p, { from = 0.12, to = 0.6, life = 0.5, color = RIPPLE_BLUE, peak = 0.6, flat = false, wait = 0 } = {}) {
    const r = rings[nextRing]; nextRing = (nextRing + 1) % MAX_RINGS;
    r.mesh.position.set(p.x, p.y, p.z);
    r.mesh.material.color.setHex(color);
    r.mesh.material.opacity = 0;
    if (flat) r.mesh.rotation.set(-Math.PI / 2, 0, 0);
    Object.assign(r, { age: 0, life, from, to, peak, flat, on: true, wait });
    r.mesh.visible = false;
  }
  const chest = (pos, up = 1.1) => ({ x: pos.x, y: pos.y + up, z: pos.z });

  return {
    group, spark, flash, puff, rift, ring,
    /** One field event (combat/field.js drainEvents). */
    handle(ev, field) {
      if (field) lastField = field;
      const now = field?.time ?? clock;
      switch (ev.type) {
        case 'shot': flash(ev.pos, ev.heavy ? 0.4 : 0.26, 0.07, BOLT_COLOUR[ev.team] ?? 0xffffff); break;
        case 'boltHitWall': spark(ev.pos, 8, 4, TINT.pale, null, 1, groundAt(field, ev.pos)); break;
        case 'boltHitGround': {
          const up = { x: 0, y: 1, z: 0 };
          spark(ev.pos, 5, 3, TINT.pale, up, 0.9, ev.pos.y - 0.02);
          puff(ev.pos, 3, 0.22, 0.9);
          break;
        }
        case 'boltHitEntity': {
          const t = ev.target, onCollector = t.team === 'collector';
          // Back toward whoever fired: from the body's middle out through where it landed.
          let ox = ev.pos.x - t.pos.x, oz = ev.pos.z - t.pos.z;
          const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
          spark(ev.pos, onCollector ? 12 : 6, onCollector ? 5 : 4, TINT[ev.team] ?? TINT.pale, { x: ox, y: 0.25, z: oz }, 0.85, t.pos.y);
          flash(ev.pos, 0.34, 0.09, BOLT_COLOUR[ev.team] ?? 0xffffff);
          if (t !== field?.player) kick(t, -ox, -oz, onCollector ? (t.kind === 'heavy' || t.boss ? 0.04 : 0.1) : 0.06, now);
          break;
        }
        case 'shieldBlock':
          spark(ev.pos, 8, 3.5, TINT.collector);
          flash(ev.pos, 0.7, 0.18, BOLT_COLOUR.collector);
          ring(ev.pos, { from: 0.1, to: 0.7, life: 0.32, color: BOLT_COLOUR.collector, peak: 0.9 });
          break;
        case 'bystanderBrushed':
          // Harmless: no spark, no flash, only a soft ripple where the bolt gave out.
          ring(ev.pos, { from: 0.08, to: 0.5, life: 0.6, color: RIPPLE_BLUE, peak: 0.5 });
          ring(ev.pos, { from: 0.08, to: 0.38, life: 0.6, color: RIPPLE_BLUE, peak: 0.35, wait: 0.14 });
          break;
        case 'riftOpen':
          if (ev.blink) { // the Curator steps from one post to the next: a rift shuts behind it and one opens ahead
            if (ev.from) { rift(ev.from, { lead: 0.08, hold: 0.05, close: 0.4, size: 1.15 }); spark(chest(ev.from), 14, 3, TINT.collector); }
            rift(ev.pos, { lead: 0.2, hold: 0.15, close: 0.3, size: 1.15 });
          } else rift(ev.pos);
          break;
        case 'arrives': {
          const c = chest(ev.target.pos);
          flash(c, 1.0, 0.25, WHITE_VIOLET);
          spark(c, 10, 3, TINT.collector, null, 1, ev.target.pos.y);
          break;
        }
        case 'stunned': {
          // The Collector itself whites out and thins to nothing (art/collector.js); this is the light it leaves.
          const c = chest(ev.pos);
          flash(c, 1.1, 0.35, WHITE_VIOLET);
          spark(c, 22, 4.5, TINT.white, { x: 0, y: 1, z: 0 }, 0.9, ev.pos.y);
          spark(c, 10, 2.5, TINT.collector, null, 1, ev.pos.y);
          break;
        }
        case 'bossEscapes': {
          // A rift opens at its back and takes it: light pours up it for as long as the escape lasts.
          rift(ev.pos, { lead: 0.45, hold: 0.85, close: 0.4, size: 1.45 });
          flash(chest(ev.pos, 1.2), 1.8, 0.5, WHITE_VIOLET);
          streams.push({ x: ev.pos.x, y: ev.pos.y, z: ev.pos.z, until: clock + 1.5, next: clock, last: true });
          break;
        }
        case 'bossCaptured':
          // Held: three bands of the guard's blue close round it and stay a while.
          for (let i = 0; i < 3; i++) ring({ x: ev.pos.x, y: ev.pos.y + 0.35 + i * 0.6, z: ev.pos.z }, { from: 1.6, to: 0.62, life: 6, color: BOLT_COLOUR.guard, peak: 0.85, flat: true, wait: i * 0.18 });
          flash(chest(ev.pos), 1.3, 0.35, BOLT_COLOUR.guard);
          break;
        case 'recalled': {
          // Pulled back to the rally point: the rifts of the fight that was go with it, and the agent arrives in the blaster's blue.
          for (const r of rifts) { r.on = false; r.g.visible = false; }
          for (const r of rings) { r.on = false; r.mesh.visible = false; }
          streams.length = 0;
          if (field?.player) flash(chest(field.player.pos), 1.6, 0.5, BOLT_COLOUR.guard);
          break;
        }
        case 'revived': flash(chest(ev.target.pos, 0.9), 0.8, 0.3, BOLT_COLOUR.guard); break;
      }
    },
    /** Once a frame: the bolts as the field has them now, and everything else a step older. `camera`: rifts and ripples face it. */
    update(dt, camera = null, field = lastField) {
      clock += dt;
      if (field) lastField = field;
      for (const team of ['guard', 'collector']) {
        let n = 0;
        const m = bolts[team];
        if (field) for (const b of field.bolts) {
          if (b.team !== team || n >= MAX_BOLTS) continue;
          // A mate's bolt passing the camera's shoulder would fill the view for a frame: it is not drawn until it is clear.
          if (camera && (b.pos.x - camera.position.x) ** 2 + (b.pos.y - camera.position.y) ** 2 + (b.pos.z - camera.position.z) ** 2 < NEAR_CAMERA * NEAR_CAMERA) continue;
          tmpV.set(b.dir.x, b.dir.y, b.dir.z);
          tmpQ.setFromUnitVectors(Z, tmpV);
          tmpS.set(b.heavy ? 2 : 1, b.heavy ? 2 : 1, 1);
          tmpM.compose(tmpV.set(b.pos.x - b.dir.x * 0.5, b.pos.y - b.dir.y * 0.5, b.pos.z - b.dir.z * 0.5), tmpQ, tmpS);
          m.setMatrixAt(n++, tmpM);
        }
        if (m.count !== n || n) { m.count = n; m.instanceMatrix.needsUpdate = true; }
      }
      for (const r of rifts) {
        if (!r.on) continue;
        r.age += dt;
        const total = r.lead + r.hold + r.close;
        if (r.age >= total) { r.on = false; r.g.visible = false; continue; }
        // It opens as a line of light that widens, and shuts the same way.
        const open = r.age < r.lead ? ease(r.age / r.lead) : r.age < r.lead + r.hold ? 1 : 1 - ease((r.age - r.lead - r.hold) / r.close);
        const tall = Math.min(1, open * 2.2), wide = Math.max(0.03, ease((open - 0.25) / 0.75));
        const flick = 1 + 0.04 * Math.sin(clock * 31 + r.g.position.x);
        r.g.scale.set(RIFT.w * r.size * wide * flick, RIFT.h * r.size * tall, 1);
        r.ring.material.opacity = Math.min(1, open * 3);
        r.disc.material.opacity = 0.6 * open;
        if (camera) r.g.rotation.y = Math.atan2(camera.position.x - r.g.position.x, camera.position.z - r.g.position.z);
        r.sparkT -= dt;
        if (r.sparkT <= 0 && open > 0.2) {
          r.sparkT = 0.07;
          const a = Math.random() * Math.PI * 2, c = Math.cos(r.g.rotation.y), s = Math.sin(r.g.rotation.y), ex = Math.cos(a) * RIFT.w * r.size * wide;
          sparks.emit(r.g.position.x + c * ex, r.g.position.y + Math.sin(a) * RIFT.h * r.size * tall, r.g.position.z - s * ex, 0, 0.4, 0, 0.028, 0.35, TINT.collector);
        }
      }
      for (const r of rings) {
        if (!r.on) continue;
        if (r.wait > 0) { r.wait -= dt; continue; }
        r.age += dt;
        if (r.age >= r.life) { r.on = false; r.mesh.visible = false; continue; }
        const k = r.age / r.life;
        r.mesh.visible = true;
        // A ripple runs out and fades; a band that closes (the held Curator's) comes in fast, then stays and fades late.
        const closing = r.to < r.from, g = closing ? ease(Math.min(1, r.age / 0.5)) : 1 - (1 - k) * (1 - k);
        r.mesh.scale.setScalar(r.from + (r.to - r.from) * g);
        r.mesh.material.opacity = r.peak * (closing ? Math.min(1, r.age * 5) * Math.min(1, (r.life - r.age) / 1.2) : 1 - k);
        if (!r.flat && camera) r.mesh.quaternion.copy(camera.quaternion);
      }
      for (let i = streams.length - 1; i >= 0; i--) {
        const s = streams[i];
        if (clock > s.until) {
          if (s.last) flash({ x: s.x, y: s.y + 1.3, z: s.z }, 2.4, 0.4, WHITE_VIOLET);
          streams.splice(i, 1);
          continue;
        }
        if (clock < s.next) continue;
        s.next = clock + 0.03;
        for (let j = 0; j < 3; j++) {
          const a = Math.random() * Math.PI * 2, rr = 0.25 + Math.random() * 0.4;
          sparks.emit(s.x + Math.cos(a) * rr, s.y + Math.random() * 1.8, s.z + Math.sin(a) * rr, -Math.cos(a) * 0.6, 2.5 + Math.random() * 2.5, -Math.sin(a) * 0.6, 0.032, 0.5, j ? TINT.collector : TINT.white);
        }
      }
      sparks.update(dt);
      dust.update(dt);
      for (const f of flashes) {
        if (!f.mesh.visible) continue;
        f.life -= dt;
        if (f.life <= 0) { f.mesh.visible = false; continue; }
        const k = f.life / f.max;
        f.mesh.scale.setScalar(f.size * 2 * (1.25 - k * 0.6)); // `size` is its radius
        f.mesh.material.opacity = k;
      }
    },
    /** What is showing now (for checks): counts of each kind. */
    get live() {
      return { bolts: { guard: bolts.guard.count, collector: bolts.collector.count }, rifts: rifts.filter((r) => r.on).length, rings: rings.filter((r) => r.on).length,
        flashes: flashes.filter((f) => f.mesh.visible).length, sparks: sparks.live, dust: dust.live, streams: streams.length };
    },
    /** Everything out at once (a recall, leaving the world, the bench). */
    clear() {
      for (const team of ['guard', 'collector']) { bolts[team].count = 0; bolts[team].instanceMatrix.needsUpdate = true; }
      sparks.clear(); dust.clear();
      for (const f of flashes) { f.mesh.visible = false; f.life = 0; }
      for (const r of rifts) { r.on = false; r.g.visible = false; }
      for (const r of rings) { r.on = false; r.mesh.visible = false; }
      streams.length = 0;
      lastField = null;
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose();
      sparks.points.geometry.dispose(); sparks.points.material.dispose();
      dust.points.geometry.dispose(); dust.points.material.dispose();
    },
  };
}
