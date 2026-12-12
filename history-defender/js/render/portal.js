// A portal: an arched stone doorway set in a wall, and inside it a shimmering glimpse of the
// world beyond, in its own light and weather. The glimpse is one shader on one arch-shaped plane:
// it casts the view ray out behind the wall over a ground plane, past a few flat layers (a far
// skyline, backdrops at set depths, house fronts down a street's sides), so it has real depth as
// you walk past. Each world has its own few shapes: the smithy's roundhouses, woods and green-
// stained crag; the Nile's pyramid, village and palms; the harbour's crane, temple and lighthouse;
// the Oxford street's timber-framed gables and college gate; the market town's brick fronts and
// market house; the London street's gas lamps and lit windows at dusk; the mine's engine house,
// stack and headframe on the moor. The sky's colours come from the world's `light` (docs/js/
// worlds/<id>.js); the way back from a room looks into the hall, from the hall's `look`. Over it all
// the surface shimmers, and the edge of the arch glows.
//
// buildPortal(portal, opts) -> { group, lamps, update(time), dispose() }. The group stands at the
// doorway's middle on the wall face, its +z pointing out into the room the portal faces.
import * as THREE from 'three';
import { surfaceMaterial, TILE_M } from './surfaces.js';
import { createBuilder } from './kit.js';
import { WORLD_DEFS } from '../worlds/index.js';

const KINDS = { hall: 0, smithy: 1, nile: 2, classical: 3, lab1660: 4, lab1700: 5, lab1800: 6, steam: 7, vault: 8 };
export const RECESS = 0.9;

/** The outline of an arch w wide and h tall (a rectangle under a half circle), as a Path. */
export function archPath(w, h, path = new THREE.Path(), seg = 24) {
  const r = w / 2, spring = h - r;
  path.moveTo(-r, 0);
  path.lineTo(r, 0);
  path.lineTo(r, spring);
  path.absarc(0, spring, r, 0, Math.PI, false);
  path.lineTo(-r, 0);
  return path;
}
function archShape(w, h) { return archPath(w, h, new THREE.Shape()); }

/** UVs of an extruded or flat shape geometry, in metres / tile. */
function metreUV(g, tile) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  return g;
}

/**
 * A wall panel W wide (centred on x = 0) and H tall with an arched hole w x h through it, `t`
 * thick, its face at z = 0 and its back at z = -t. For building the walls round portals and
 * windows.
 */
export function archedWall(W, H, w, h, t, tile, { x = 0, y = 0 } = {}) {
  const s = new THREE.Shape();
  s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H); s.lineTo(-W / 2, H); s.lineTo(-W / 2, 0);
  const hole = new THREE.Path();
  const r = w / 2, spring = y + h - r;
  hole.moveTo(x - r, y); hole.lineTo(x - r, spring); hole.absarc(x, spring, r, Math.PI, 0, true); hole.lineTo(x + r, y); hole.lineTo(x - r, y);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 20 });
  g.translate(0, 0, -t);
  return metreUV(g, tile);
}

/** A ring round an arch: inner w x h, `band` wide, `t` deep (from z = 0 forward to z = t). */
function archRing(w, h, band, t, tile) {
  const outer = archShape(w + band * 2, h + band);
  outer.holes.push(archPath(w, h, new THREE.Path()));
  const g = new THREE.ExtrudeGeometry(outer, { depth: t, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1, curveSegments: 24 });
  return metreUV(g, tile);
}
/** The arch's lining: the reveal and soffit, `d` deep into the wall (z from 0 back to -d), facing in. */
function archTunnel(w, h, d, tile) {
  const pts = archPath(w, h, new THREE.Path(), 28).getPoints(28);
  // a strip round the outline (not across the bottom), faces looking inward
  const pos = [], uv = [];
  let run = 0;
  const outline = [];
  for (let i = 0; i < pts.length; i++) outline.push(pts[i]);
  // the outline starts at (-r, 0) -> (r, 0) along the floor; skip that first edge
  for (let i = 1; i < outline.length - 1; i++) {
    const a = outline[i], b = outline[i + 1];
    const l = a.distanceTo(b);
    if (l < 1e-6) continue;
    const u0 = run / tile, u1 = (run + l) / tile, v1 = d / tile;
    pos.push(a.x, a.y, 0, b.x, b.y, 0, a.x, a.y, -d, b.x, b.y, 0, b.x, b.y, -d, a.x, a.y, -d);
    uv.push(u0, 0, u1, 0, u0, v1, u1, 0, u1, v1, u0, v1);
    run += l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // the path runs anticlockwise, so these faces look outward; turn them in
  const idx = g.attributes.position;
  for (let i = 0; i < idx.count; i += 3) {
    const x = idx.getX(i + 1), y = idx.getY(i + 1), z = idx.getZ(i + 1);
    idx.setXYZ(i + 1, idx.getX(i + 2), idx.getY(i + 2), idx.getZ(i + 2)); idx.setXYZ(i + 2, x, y, z);
    const u = g.attributes.uv; const ux = u.getX(i + 1), uy = u.getY(i + 1);
    u.setXY(i + 1, u.getX(i + 2), u.getY(i + 2)); u.setXY(i + 2, ux, uy);
  }
  g.computeVertexNormals();
  return g;
}

// ── The glimpse.
const GLIMPSE_VS = `
  varying vec3 vLocal; varying vec3 vCam;
  void main() {
    vLocal = position;
    vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const GLIMPSE_FS = `
  uniform float uTime, uKind, uGlow, uCloud;
  uniform vec2 uSize;
  uniform vec3 uSky, uWall, uFloor, uLight, uHaze, uAccent;
  uniform vec3 uZen, uHor, uSun; // the world's own sky (zenith, horizon) and sunlight
  varying vec3 vLocal; varying vec3 vCam;
  #define SRGB(r, g, b) pow(vec3(r, g, b), vec3(2.2))
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
  float box2(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  float glow(vec2 p, vec2 c, float r) { return exp(-dot(p - c, p - c) / (r * r)); }
  // Masks on a flat backdrop (x, y in metres): a rectangle, a triangle standing on its base, a thick line.
  float rect(vec2 p, vec2 lo, vec2 hi) { vec2 s = step(lo, p) * step(p, hi); return s.x * s.y; }
  float tri(vec2 p, vec2 b, float hw, float h) { float y = (p.y - b.y) / h; return step(0.0, y) * step(y, 1.0) * step(abs(p.x - b.x), hw * (1.0 - y)); }
  float seg(vec2 p, vec2 a, vec2 b, float r) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return step(length(pa - ba * h), r); }
  // A round-headed opening w wide, its springing at height s.
  float archM(vec2 p, float cx, float w, float s) { return step(abs(p.x - cx), w * 0.5) * step(0.0, p.y) * step(p.y, s) + step(length(p - vec2(cx, s)), w * 0.5); }
  // The arch's outline in the plane: distance inside the edge (positive inside).
  float archD(vec2 p) {
    float r = uSize.x * 0.5, spring = uSize.y - r;
    float dr = r - abs(p.x);
    float dTop = p.y < spring ? 1e3 : r - length(p - vec2(0.0, spring));
    return min(min(dr, p.y), dTop);
  }

  // A palm: a leaning trunk and a crown of fronds, as a mask on a backdrop (x, y in metres).
  float palm(vec2 p, vec2 base, float h, float lean) {
    float t = clamp((p.y - base.y) / h, 0.0, 1.0);
    float x = base.x + lean * t * t;
    float trunk = step(abs(p.x - x), 0.12 - 0.04 * t) * step(base.y, p.y) * step(p.y, base.y + h);
    vec2 c = vec2(base.x + lean, base.y + h);
    vec2 q = p - c; float a = atan(q.y, q.x), d = length(q);
    float fr = smoothstep(0.35, 0.0, abs(fract(a * 7.0 / 6.2832 + 0.25) - 0.5) * 2.0 - 0.0) * step(d, 1.9 - 0.9 * smoothstep(0.0, 1.0, q.y + 0.3));
    fr *= step(-1.2, q.y) * step(0.15, d);
    return max(trunk, fr * 0.95);
  }

  // ── The worlds beyond the doorways. Each is a few flat layers set back behind the arch (a far
  // skyline by direction, backdrops at fixed depths, house fronts down a street's sides) over an
  // endless ground plane, painted far to near: real depth as you walk past, for a handful of masks.
  vec3 atZ(vec3 ro, vec3 rd, float D, out float tz) { tz = (-D - ro.z) / rd.z; return ro + rd * tz; }
  vec3 fogged(vec3 c, float d, vec3 hz, float k) { return mix(c, hz, 1.0 - exp(-d * k)); }
  // The sky by direction: the world's horizon to its zenith, its clouds, a glow round the sun.
  vec3 skyOf(vec3 rd, vec2 sun, float sunR, float span, float t) {
    float e = rd.y / max(length(rd.xz), 1e-3), a = rd.x / -rd.z;
    vec3 s = mix(uHor, uZen, smoothstep(-0.02, span, e));
    if (uCloud > 0.1 && e > 0.0) {
      vec2 cp = rd.xz / max(rd.y, 0.04) * 0.45 + vec2(t * 0.015, t * 0.006);
      float c = 0.5 * noise(cp) + 0.25 * noise(cp * 2.03 + 1.7) + 0.2 * noise(cp * 4.1 + 3.1);
      float thr = 0.62 - uCloud * 0.35;
      float amt = smoothstep(thr, thr + 0.16, c) * smoothstep(0.0, 0.12, e);
      s = mix(s, mix(uHor * 1.12, uHor * 0.62 + uZen * 0.12, smoothstep(thr + 0.1, thr + 0.3, c)), amt);
    }
    vec2 d = vec2(a, e) - sun;
    return s + uSun * 0.55 * exp(-dot(d, d) / (sunR * sunR));
  }
  // Where a ray meets the house fronts down both sides of a street W either side of its middle.
  float sideT(vec3 ro, vec3 rd, float W, out vec3 sp) { float ts = ((rd.x > 0.0 ? W : -W) - ro.x) / rd.x; sp = ro + rd * ts; return ts; }
  // Cobbles (or setts), a kennel down the middle and flagged footways along the houses.
  vec3 cobbles(vec3 g, float W, vec3 stone, vec3 flag) {
    float n = noise(g.xz * vec2(5.0, 6.0)), m = noise(g.xz * 0.4);
    vec3 c = stone * (0.55 + 0.55 * n) * (0.85 + 0.3 * m);
    vec2 j = fract(vec2(g.x * 1.1, g.z * 0.8));
    vec3 f = flag * (0.85 + 0.2 * hash(floor(vec2(g.x * 1.1, g.z * 0.8)))) * (1.0 - 0.35 * (step(j.x, 0.05) + step(j.y, 0.05)));
    c = mix(c, f, step(W - 1.5, abs(g.x)));
    c = mix(c, c * 0.5, step(abs(abs(g.x) - (W - 1.5)), 0.1)); // the kerb's shadow
    return mix(c, stone * 0.45, step(abs(g.x), 0.22)); // the kennel
  }
  // A sash window: white frame, dark small panes behind glazing bars.
  vec3 sash(vec2 w, vec2 size, vec3 glass) {
    vec2 f = w / size;
    float bar = step(abs(fract(f.x * 3.0) - 0.5), 0.42) * step(abs(fract(f.y * 4.0) - 0.5), 0.4);
    float inner = rect(w, size * vec2(0.06, 0.05), size * vec2(0.94, 0.95));
    return mix(SRGB(0.9, 0.88, 0.82), glass, inner * bar);
  }

  // The smithy's world, about 1500 BC: a hillside village late on a summer afternoon. Roundhouses
  // thatched to a point, smoke seeping through the thatch, the woods, a crag of grey rock stained
  // green with copper ore and its spoil, blue hills far off in a golden haze.
  vec3 smithyWorld(vec3 ro, vec3 rd, float t) {
    float e = rd.y / max(length(rd.xz), 1e-3), a = rd.x / -rd.z, tz, hit = 1e5;
    vec3 sunK = mix(vec3(1.0), uSun, 0.6), hz = uHor;
    vec3 col = skyOf(rd, vec2(-1.2, 0.18), 0.4, 0.7, t);
    if (e < 0.055 + 0.03 * sin(a * 3.0 + 1.3) + 0.014 * sin(a * 9.0 + 0.4)) col = mix(hz, SRGB(0.5, 0.56, 0.68), 0.42);
    if (e < 0.028 + 0.012 * sin(a * 5.0 + 2.0)) col = mix(hz, SRGB(0.6, 0.56, 0.4), 0.45);
    // the crag, 30 m off on the right
    vec3 p = atZ(ro, rd, 30.0, tz);
    float cx = (p.x - 6.5) / 7.0, top = 1.0 - cx * cx;
    if (top > 0.0 && p.y < 9.5 * sqrt(top) * (0.8 + 0.35 * noise(vec2(p.x * 0.8, 2.0)))) {
      float n = noise(p.xy * vec2(1.4, 2.2));
      vec3 rock = SRGB(0.62, 0.62, 0.58) * (0.6 + 0.5 * n) * (p.x < 6.5 - 0.15 * p.y ? 1.0 : 0.66);
      rock = mix(rock, SRGB(0.33, 0.62, 0.52), smoothstep(0.58, 0.7, noise(p.xy * vec2(0.9, 0.5) + 3.0)) * 0.85);
      rock *= 1.0 - 0.45 * rect(p.xy, vec2(4.2 + 0.1 * p.y, 3.0), vec2(6.0 - 0.1 * p.y, 6.4)); // the open cut
      col = fogged(rock * sunK, tz, hz, 0.01); hit = tz;
    }
    if (p.y < 3.4 - abs(p.x - 5.1) * 0.85) { col = fogged(SRGB(0.7, 0.67, 0.58) * (0.8 + 0.3 * noise(p.xy * 3.0)) * sunK, tz, hz, 0.01); hit = tz; }
    // the woods round it all
    if (p.y < 1.7 + 0.9 * noise(vec2(p.x * 0.7, 1.0)) + 0.5 * noise(vec2(p.x * 2.3, 5.0))) {
      col = fogged(SRGB(0.22, 0.28, 0.13) * (0.5 + 0.6 * noise(p.xy * 2.2)) * sunK, tz, hz, 0.01); hit = tz;
    }
    // two roundhouses, 14 m off
    vec3 q = atZ(ro, rd, 14.0, tz);
    // (the two in the middle, then more of the village either side, for a look in from along the hall)
    float k = floor(q.x / 8.0), hk = hash(vec2(k, 4.0));
    for (int i = 0; i < 2; i++) {
      vec2 c = i == 0 ? vec2(-1.3, 0.0) : vec2(3.9, 0.0);
      float s = i == 0 ? 1.0 : 0.72;
      if (abs(q.x) > 8.5) { if (i == 1 || hk < 0.35) break; c = vec2(k * 8.0 + 4.0 + (hk - 0.5) * 2.0, 0.0); s = 0.55 + 0.4 * hash(vec2(k, 2.0)); }
      vec2 r = (q.xy - c) / s;
      // seen from a little above, the eave and the thatch's courses bow down toward you: round, not a pyramid
      float hw = 3.1 * (4.8 - r.y) / 3.8, sx = r.x / max(hw, 0.05), bow = sqrt(max(0.0, 1.0 - sx * sx));
      float eave = 1.05 - 0.28 * sqrt(max(0.0, 1.0 - r.x * r.x / 9.6));
      if (r.y > eave && r.y < 4.8 && abs(sx) < 1.0) {
        float yy = r.y - 0.28 * bow * (4.8 - r.y) / 3.8;
        float course = 0.84 + 0.16 * step(0.45, fract(yy * 4.0 + 0.25 * noise(r * 3.0)));
        vec3 th = SRGB(0.78, 0.66, 0.42) * course * (0.8 + 0.25 * noise(vec2(sx * 14.0, yy * 1.5))) * (0.5 + 0.55 * smoothstep(0.9, -0.6, sx));
        th *= 1.0 - 0.55 * smoothstep(eave + 0.22, eave, r.y); // the eave's dark lip
        th = mix(th, SRGB(0.3, 0.22, 0.15), step(4.45, r.y)); // the cap at the top
        col = fogged(th * sunK, tz, hz, 0.01); hit = tz;
      } else if (abs(r.x) < 2.6 && r.y < eave + 0.1) {
        vec3 w = SRGB(0.55, 0.44, 0.31) * (0.3 + 0.4 * smoothstep(eave, eave - 0.9, r.y)) * (0.85 + 0.3 * noise(r * 6.0)) * (0.6 + 0.4 * smoothstep(1.0, -0.6, r.x / 2.6));
        w = mix(w, SRGB(0.06, 0.05, 0.04), rect(r, vec2(0.5, 0.0), vec2(1.35, 1.0))); // the door, in shadow
        col = fogged(w * sunK, tz, hz, 0.01); hit = tz;
      }
    }
    // smoke seeping up through the big house's thatch and drifting off
    vec2 sm = q.xy - vec2(-1.3, 4.6);
    if (sm.y > 0.0) {
      float w = 0.4 + 0.3 * sm.y, sx = sm.x - sm.y * 0.45 - 0.3 * sin(sm.y * 0.7 - t * 0.8);
      if (abs(sx) < w) {
        float f = fbm(vec2(sx * 1.3, sm.y * 0.7 - t * 0.5));
        col = mix(col, SRGB(0.58, 0.57, 0.58), smoothstep(w, 0.0, abs(sx)) * smoothstep(0.3, 0.62, f) * exp(-sm.y * 0.12) * 0.85);
      }
    }
    if (rd.y < 0.0) {
      float tg = -ro.y / rd.y;
      if (tg < hit) {
        vec3 g = ro + rd * tg;
        float n = noise(g.xz * 0.35), m = noise(g.xz * 2.5);
        vec3 gc = mix(SRGB(0.46, 0.52, 0.24), SRGB(0.7, 0.62, 0.36), n) * (0.72 + 0.38 * m);
        gc = mix(gc, SRGB(0.62, 0.5, 0.36) * (0.8 + 0.3 * m), smoothstep(0.9, 0.6, abs(g.x + 0.5 - 1.2 * sin(g.z * 0.16)))); // the path up
        col = fogged(gc * sunK, tg, hz, 0.01);
      }
    }
    return col * 0.5;
  }

  // The builders' world, the first century AD: a harbour town in the Mediterranean early on a summer
  // afternoon. The quay and its treadwheel crane, the harbour, the mole with its lighthouse, the old
  // temple on its hill over the town, the headland across the bay.
  vec3 classicalWorld(vec3 ro, vec3 rd, float t) {
    float e = rd.y / max(length(rd.xz), 1e-3), a = rd.x / -rd.z, tz, hit = 1e5;
    vec3 sunK = mix(vec3(1.0), uSun, 0.5), hz = uHor;
    vec3 col = skyOf(rd, vec2(0.9, 1.1), 0.5, 0.6, t);
    if (e < 0.018 + 0.035 * smoothstep(0.05, 0.7, a) + 0.008 * sin(a * 7.0 + 1.0)) col = mix(hz, SRGB(0.5, 0.58, 0.5), 0.42 + 0.12 * noise(vec2(a * 30.0, e * 60.0)));
    // the mole across the harbour mouth and its lighthouse, 60 m off
    vec3 p = atZ(ro, rd, 60.0, tz);
    vec2 lh = p.xy - vec2(6.0, 0.0);
    float tower = max(max(rect(lh, vec2(-2.4, 0.0), vec2(2.4, 8.0)), rect(lh, vec2(-1.7, 8.0), vec2(1.7, 13.5))), rect(lh, vec2(-1.1, 13.5), vec2(1.1, 17.5)));
    if (tower + rect(p.xy, vec2(-8.0, 0.0), vec2(40.0, 1.3)) > 0.0) {
      vec3 st = SRGB(0.92, 0.88, 0.78) * (lh.x < 0.0 ? 1.0 : 0.72);
      st *= 1.0 - 0.5 * tower * (step(abs(lh.y - 8.1), 0.2) + step(abs(lh.y - 13.6), 0.2) + rect(lh, vec2(-0.3, 3.0), vec2(0.3, 4.6)) + rect(lh, vec2(-0.25, 10.0), vec2(0.25, 11.4)));
      col = fogged(st * sunK, tz, hz, 0.008); hit = tz;
    }
    col += SRGB(1.0, 0.62, 0.3) * 1.4 * glow(lh, vec2(0.0, 18.0), 0.9) * (0.85 + 0.15 * sin(t * 7.0)); // its fire
    // the hill over the town to the left, 34 m off, its houses climbing it, the temple on top
    vec3 h = atZ(ro, rd, 34.0, tz);
    float hill = 5.2 * smoothstep(1.0, -3.5, h.x) + 0.7 * noise(vec2(h.x * 0.45, 4.0)) - 0.4;
    vec2 tp = h.xy - vec2(-6.0, 5.0);
    float tcol = step(abs(fract((tp.x + 2.8) / 1.12) - 0.5), 0.17) * step(abs(tp.x), 2.85);
    float temple = rect(tp, vec2(-3.2, 0.0), vec2(3.2, 0.6)) + rect(tp, vec2(-2.9, 0.6), vec2(2.9, 4.0)) + rect(tp, vec2(-3.1, 4.0), vec2(3.1, 4.8)) + tri(tp, vec2(0.0, 4.8), 3.1, 1.4);
    if (temple > 0.0) {
      float cyl = 0.7 + 0.35 * cos((fract((tp.x + 2.8) / 1.12) - 0.4) * 9.0);
      vec3 m = SRGB(0.92, 0.88, 0.78);
      if (tp.y > 0.6 && tp.y < 4.0) m = tcol > 0.0 ? m * cyl : SRGB(0.42, 0.38, 0.32); // columns, the shady cella behind
      if (tp.y > 4.8) m *= 0.82;
      m = mix(m, SRGB(0.66, 0.34, 0.22), step(abs(tp.y - 4.8 - 1.4 * (1.0 - abs(tp.x) / 3.1)), 0.12) * step(4.8, tp.y)); // tiles along the roof's edge
      col = fogged(m * sunK, tz, hz, 0.008); hit = tz;
    } else if (h.y < hill) {
      vec3 gr = SRGB(0.68, 0.62, 0.4) * (0.75 + 0.35 * noise(h.xy * 1.5));
      vec2 cell = vec2(floor(h.x / 2.3), floor(h.y / 1.5)); vec2 f = vec2(fract(h.x / 2.3), fract(h.y / 1.5));
      if (hash(cell) > 0.4 && f.x > 0.1 && f.x < 0.9 && h.y < 4.0) gr = f.y > 0.72 ? SRGB(0.72, 0.36, 0.22) : SRGB(0.93, 0.89, 0.8) * (f.x < 0.7 ? 1.0 : 0.72);
      gr = mix(gr, SRGB(0.16, 0.22, 0.12), step(length((f - vec2(0.5, 0.6)) * vec2(3.0, 1.0)), 0.3) * step(0.82, hash(cell + 7.0))); // a cypress
      col = fogged(gr * sunK, tz, hz, 0.008); hit = tz;
    }
    // a merchant ship moored off the quay, 18 m off: her hull, the swan-neck stern, the mast and the furled sail on its yard
    vec3 sh = atZ(ro, rd, 18.0, tz);
    vec2 v = sh.xy - vec2(9.0, 0.0);
    float hull = step(-0.2, v.y) * step(v.y, 1.5) * step(abs(v.x), 3.2 + v.y * 0.6);
    float rig = seg(v, vec2(4.0, 1.3), vec2(4.6, 3.0), 0.14) + seg(v, vec2(0.0, 1.4), vec2(0.0, 8.5), 0.08) + seg(v, vec2(-2.6, 7.8), vec2(2.6, 7.8), 0.06) + seg(v, vec2(0.0, 8.5), vec2(-4.2, 1.4), 0.025) + seg(v, vec2(0.0, 8.5), vec2(4.0, 1.4), 0.025);
    float sail = rect(v, vec2(-2.4, 7.2), vec2(2.4, 7.8));
    if (hull + rig + sail > 0.0) {
      vec3 c = sail > 0.0 ? SRGB(0.9, 0.84, 0.7) : SRGB(0.3, 0.2, 0.12) * (v.y > 1.5 ? 1.0 : 0.8);
      c = mix(c, SRGB(0.2, 0.35, 0.6), hull * step(abs(v.y - 1.15), 0.12)); // a painted band along her side
      col = fogged(c * sunK, tz, hz, 0.008); hit = tz;
    }
    // the treadwheel crane on the quay, 12 m off: its jib, the wheel at its foot slowly turning, a block on the hook
    vec3 c = atZ(ro, rd, 12.0, tz);
    c.x += 1.2;
    vec2 w = c.xy - vec2(-2.0, 2.0); float r = length(w);
    float timber = step(abs(r - 1.75), 0.11) + step(r, 1.7) * step(abs(sin(atan(w.y, w.x) * 4.0 + t * 0.3)) * r, 0.07) + step(r, 0.18);
    timber += seg(c.xy, vec2(-3.0, 0.0), vec2(-2.0, 2.0), 0.08) + seg(c.xy, vec2(-1.0, 0.0), vec2(-2.0, 2.0), 0.08);
    timber += seg(c.xy, vec2(-1.2, 0.0), vec2(1.3, 8.2), 0.15) + seg(c.xy, vec2(0.5, 0.0), vec2(1.3, 8.2), 0.12);
    float rope = seg(c.xy, vec2(1.3, 8.2), vec2(-4.8, 0.0), 0.035) + seg(c.xy, vec2(1.3, 8.2), vec2(1.3, 3.6), 0.03) + seg(c.xy, vec2(1.3, 8.2), vec2(-2.0, 2.0), 0.03);
    if (timber + rope > 0.0) { col = fogged(SRGB(0.34, 0.23, 0.14) * (rope > 0.0 && timber == 0.0 ? 1.4 : 1.0) * sunK, tz, hz, 0.008); hit = tz; }
    if (rect(c.xy, vec2(0.85, 3.0), vec2(1.75, 3.6)) > 0.0) { col = SRGB(0.9, 0.86, 0.74) * sunK * (c.x < 1.3 ? 1.0 : 0.75); hit = tz; }
    if (rd.y < 0.0) {
      float tg = -ro.y / rd.y;
      if (tg < hit) {
        vec3 g = ro + rd * tg, gc;
        if (g.z > -11.0) {
          vec2 j = fract(vec2(g.x * 0.7 + 0.5 * step(0.5, fract(g.z * 0.45)), g.z * 0.9));
          gc = SRGB(0.84, 0.78, 0.66) * (0.85 + 0.2 * noise(g.xz * 3.0)) * (1.0 - 0.3 * (step(j.x, 0.04) + step(j.y, 0.05)));
          gc *= g.z < -10.4 ? 1.15 : 1.0; // the coping along the quay's edge
        } else {
          gc = mix(SRGB(0.1, 0.32, 0.46), SRGB(0.32, 0.52, 0.66), smoothstep(10.0, 140.0, tg)) * (0.85 + 0.25 * noise(g.xz * vec2(0.8, 2.4) + vec2(t * 0.2, 0.0)));
          gc += uSun * 0.9 * pow(noise(g.xz * vec2(1.2, 3.5) + vec2(t * 0.4, t * 0.2)), 9.0);
        }
        col = fogged(gc * sunK, tg, hz, 0.006);
      }
    }
    return col * 0.52;
  }

  // A row of gabled houses, timber-framed and jettied, plastered between the timbers (a few of stone):
  // u along the street, v up the front. Returns the colour and whether there is a front there at all.
  vec4 tudor(float u, float v, float seed) {
    float hw = 5.6, k = floor(u / hw), x = u - k * hw, h = hash(vec2(k, seed));
    float eaves = 6.6 + 1.4 * h, peak = eaves + 2.8;
    if (v > eaves + (peak - eaves) * (1.0 - abs(x - hw * 0.5) / (hw * 0.5))) return vec4(0.0);
    bool stone = h > 0.8;
    vec3 c = stone ? SRGB(0.74, 0.68, 0.55) : SRGB(0.88, 0.82, 0.68) * (0.9 + 0.12 * h);
    if (!stone) {
      float fx = fract(x / 0.93);
      float tim = step(fx, 0.13) + step(abs(v - 2.8), 0.12) + step(abs(v - 5.0), 0.12) + step(abs(v - eaves), 0.12);
      tim += step(abs(fx - (v - 2.8) / 2.2), 0.07) * step(2.9, v) * step(v, 4.9) * step(0.6, hash(vec2(floor(x / 0.93), k))); // braces
      c = mix(c, SRGB(0.2, 0.14, 0.1), min(tim, 1.0));
    }
    c *= 1.0 - 0.45 * (step(abs(v - 2.55), 0.25) + step(abs(v - 4.75), 0.25)); // the jetties' shadows
    float win = rect(vec2(x, v), vec2(1.3, 3.3), vec2(4.3, 4.5)) + rect(vec2(x, v), vec2(1.6, 5.4), vec2(4.0, 6.3)) + rect(vec2(x, v), vec2(2.3, eaves + 0.4), vec2(3.3, eaves + 1.4));
    float lead = max(step(0.86, fract((x + v) * 4.0)), step(0.86, fract((x - v) * 4.0)));
    c = mix(c, SRGB(0.2, 0.22, 0.26) * (1.0 + 1.2 * lead), min(win, 1.0));
    c = mix(c, SRGB(0.1, 0.08, 0.06), rect(vec2(x, v), vec2(1.0, 0.85), vec2(4.6, 2.3))); // the shop, its shutter let down
    c = mix(c, SRGB(0.42, 0.3, 0.2), rect(vec2(x, v), vec2(0.9, 0.6), vec2(4.7, 0.85)));
    return vec4(c, 1.0);
  }

  // The natural philosophers' world: the High in Oxford in the 1660s, a fine afternoon after rain.
  // Gabled timber-framed houses, the college front and its gate tower across the street, the walled
  // garden's mulberry over its wall, the church spire far off at the street's end.
  vec3 lab1660World(vec3 ro, vec3 rd, float t) {
    float tz, hit = 1e5, W = 4.2;
    vec3 sunK = mix(vec3(1.0), uSun, 0.5), shade = SRGB(0.62, 0.66, 0.74), hz = mix(uHor, SRGB(0.8, 0.8, 0.78), 0.3);
    vec3 col = skyOf(rd, vec2(-1.4, 0.3), 0.45, 0.6, t);
    vec3 p = atZ(ro, rd, 90.0, tz);
    float far = step(p.y, 7.5 + 3.0 * (1.0 - 2.0 * abs(fract(p.x / 5.0) - 0.5))) + rect(p.xy, vec2(-1.6, 0.0), vec2(1.6, 14.0)) + tri(p.xy, vec2(0.0, 14.0), 1.35, 22.0);
    if (far > 0.0) { col = fogged(SRGB(0.62, 0.6, 0.54) * sunK, tz, hz, 0.007); hit = tz; }
    vec3 sp; float ts = sideT(ro, rd, W, sp), u = -sp.z;
    if (u > 1.0 && ts < hit) {
      vec4 f = vec4(0.0);
      if (rd.x < 0.0) {
        if (u < 9.5) {
          // the garden wall, and the mulberry over it
          if (sp.y < 2.6) f = vec4(SRGB(0.72, 0.62, 0.48) * (0.8 + 0.3 * noise(vec2(u, sp.y) * vec2(3.0, 6.0))) * (sp.y > 2.4 ? 1.2 : 1.0), 1.0);
          else if (length(vec2((u - 5.0) / 3.8, (sp.y - 4.6) / 2.4)) < 0.95 - 0.35 * noise(vec2(u, sp.y) * 2.2) - 0.2 * noise(vec2(u, sp.y) * 6.0) || sp.y < 2.6 + 0.7 * noise(vec2(u * 1.7, 3.0))) f = vec4(SRGB(0.3, 0.44, 0.16) * (0.45 + 0.8 * noise(vec2(u, sp.y) * 4.0)), 1.0);
        } else f = tudor(u, sp.y, 1.0);
        f.rgb *= shade;
      } else {
        if (u > 34.0) f = tudor(u, sp.y, 7.0);
        else {
          // the college: ashlar, mullioned windows, a battlemented parapet, the gate tower with its turrets
          bool tw = u > 13.0 && u < 19.0;
          float top = (tw ? 15.0 : 8.6) + 0.6 * step(0.5, fract(u * 0.85)) + (tw && (abs(u - 13.3) < 0.3 || abs(u - 18.7) < 0.3) ? 2.2 : 0.0);
          if (sp.y < top) {
            vec3 c = SRGB(0.82, 0.76, 0.62) * (0.85 + 0.2 * noise(vec2(u, sp.y) * vec2(2.0, 4.0))) * (1.0 - 0.12 * step(fract(sp.y * 2.6), 0.08));
            vec2 wv = vec2(fract(u / 3.2) * 3.2, sp.y);
            float win = tw ? rect(vec2(u, sp.y), vec2(15.0, 6.0), vec2(17.0, 9.5)) : rect(wv, vec2(1.0, 1.6), vec2(2.2, 3.6)) + rect(wv, vec2(1.0, 4.8), vec2(2.2, 6.8));
            if (tw) win = max(win, rect(vec2(u, sp.y), vec2(15.0, 11.0), vec2(17.0, 13.0)));
            float mull = step(abs(fract((tw ? u : wv.x) * 1.25 + 0.5) - 0.5), 0.07) + step(abs(fract(sp.y * 0.5) - 0.5), 0.03);
            c = mix(c, SRGB(0.16, 0.17, 0.2) * (1.0 + 3.0 * min(mull, 1.0)), win);
            if (tw) c = mix(c, SRGB(0.08, 0.07, 0.06), archM(vec2(u, sp.y), 16.0, 2.8, 3.0)); // the gate
            c *= (1.0 - 0.3 * step(abs(sp.y - (tw ? 15.0 : 8.6)), 0.12)) * (1.0 - 0.25 * step(abs(sp.y - 4.2), 0.1)) * (sp.y < 0.7 ? 0.7 : 1.0); // parapet, string course, plinth
            f = vec4(c, 1.0);
          }
        }
        f.rgb *= sunK * 0.92;
      }
      if (f.a > 0.5) { col = fogged(f.rgb, ts, hz, 0.007); hit = ts; }
    }
    if (rd.y < 0.0) {
      float tg = -ro.y / rd.y;
      if (tg < hit) {
        vec3 g = ro + rd * tg;
        vec3 gc = cobbles(g, W, SRGB(0.52, 0.48, 0.42), SRGB(0.64, 0.62, 0.57)) * sunK;
        gc *= g.x < -0.8 ? 0.55 : 1.0; // the houses' shadow, the sun in the west
        gc = mix(gc, uZen * 0.8, 0.12 * noise(g.xz * 0.7)); // still wet from the rain
        col = fogged(gc, tg, hz, 0.007);
      }
    }
    return col * 0.5;
  }

  // A row of brick Georgian fronts (a few rendered): sash windows in rows, a parapet, slates, stacks.
  vec4 georgian(float u, float v, float seed, vec3 glass) {
    float hw = 7.5, k = floor(u / hw), x = u - k * hw, h = hash(vec2(k, seed));
    float par = 9.4 + 1.0 * step(0.6, h), stack = step(x, 0.9) * step(v, par + 2.6);
    if (v > par + 1.2 && stack < 0.5) return vec4(0.0);
    bool rendered = h > 0.72;
    vec3 c = rendered ? SRGB(0.88, 0.82, 0.68) : SRGB(0.6, 0.3, 0.2) * (0.8 + 0.35 * h) * (0.9 + 0.15 * noise(vec2(u * 4.0, v * 9.0)));
    if (v > par + 0.3 && stack < 0.5) c = SRGB(0.32, 0.3, 0.32); // the slates
    if (stack > 0.5 && v > par) c = SRGB(0.56, 0.3, 0.2);
    c = mix(c, SRGB(0.9, 0.86, 0.76), step(abs(v - par), 0.18)); // the cornice
    float wx = fract(x / 2.5) * 2.5;
    for (int s = 0; s < 3; s++) {
      float y0 = s == 0 ? 1.0 : s == 1 ? 3.9 : 6.7, hh = s == 2 ? 1.4 : 1.8;
      vec2 w = vec2(wx - 0.75, v - y0);
      if (w.x > 0.0 && w.x < 1.0 && w.y > 0.0 && w.y < hh && x > 0.9) c = s == 0 && fract(k * 0.37 + h) > 0.6 && wx > 1.2 ? SRGB(0.2, 0.16, 0.12) : sash(w, vec2(1.0, hh), glass);
    }
    return vec4(c, 1.0);
  }

  // The chemists' world: an English market town's High Street, about 1775, on a spring morning.
  // Brick Georgian fronts, the market house on its open arcade with the clock in its cupola, stalls
  // under awnings, the church tower at the street's end.
  vec3 lab1700World(vec3 ro, vec3 rd, float t) {
    float tz, hit = 1e5, W = 4.2;
    vec3 sunK = mix(vec3(1.0), uSun, 0.6), shade = SRGB(0.66, 0.7, 0.78), hz = uHor, glass = SRGB(0.2, 0.24, 0.3);
    vec3 col = skyOf(rd, vec2(1.6, 0.25), 0.5, 0.6, t);
    // the church tower over the far end, and the houses below it (85 m)
    vec3 p = atZ(ro, rd, 85.0, tz);
    vec2 cp = p.xy - vec2(1.6, 0.0);
    float tower = rect(cp, vec2(-2.4, 0.0), vec2(2.4, 18.0)) + rect(cp, vec2(-2.4, 18.0), vec2(2.4, 18.8)) * step(0.5, fract(cp.x * 1.2 + 0.25));
    tower += (step(abs(abs(cp.x) - 2.15), 0.25) * step(cp.y, 21.0));
    if (tower + step(p.y, 6.5 + 1.5 * step(0.5, fract(p.x * 0.13))) > 0.0) {
      vec3 st = SRGB(0.72, 0.68, 0.6) * (cp.x < 0.0 ? 1.0 : 0.75);
      st *= 1.0 - 0.7 * tower * archM(vec2(abs(cp.x) - 1.0, cp.y - 13.5), 0.0, 0.8, 1.8); // the belfry's openings
      col = fogged(st * sunK, tz, hz, 0.007); hit = tz;
    }
    // the market house, 22 m off across the market place
    vec3 q = atZ(ro, rd, 22.0, tz);
    vec2 m = q.xy - vec2(-4.6, 0.0);
    float body = rect(m, vec2(-3.1, 0.0), vec2(3.1, 6.25));
    float roof = step(6.25, m.y) * step(m.y, 7.9) * step(abs(m.x), 3.3 - (m.y - 6.25) * 1.25);
    float cup = rect(m, vec2(-0.55, 7.9), vec2(0.55, 9.2)) + tri(m, vec2(0.0, 9.2), 0.7, 0.65) + seg(m, vec2(0.0, 9.8), vec2(0.0, 10.35), 0.03) + seg(m, vec2(-0.2, 10.35), vec2(0.42, 10.35), 0.03) + tri(m - vec2(-0.25, 10.2), vec2(0.0), 0.12, 0.3);
    if (body + roof + cup > 0.0) {
      vec3 c;
      if (body > 0.0) {
        if (m.y < 3.0) {
          c = SRGB(0.84, 0.78, 0.66);
          float op = archM(m, -2.0, 1.3, 2.0) + archM(m, 0.0, 1.3, 2.0) + archM(m, 2.0, 1.3, 2.0);
          c = mix(c, SRGB(0.12, 0.1, 0.08), min(op, 1.0)); // the open arcade, in shade
        } else {
          c = SRGB(0.62, 0.3, 0.2) * (0.9 + 0.15 * noise(m * vec2(4.0, 9.0)));
          c = mix(c, SRGB(0.84, 0.78, 0.66), step(2.75, abs(m.x)) * step(0.5, fract(m.y * 1.6)) + step(abs(m.y - 3.05), 0.12) + step(6.0, m.y));
          vec2 w1 = vec2(abs(m.x) - 0.85, m.y - 3.6);
          if (w1.x > 0.0 && w1.x < 1.0 && w1.y > 0.0 && w1.y < 1.9) c = sash(w1, vec2(1.0, 1.9), glass);
        }
      } else if (roof > 0.0) c = SRGB(0.5, 0.3, 0.22) * (0.85 + 0.2 * step(0.5, fract(m.y * 5.0)));
      else {
        c = SRGB(0.92, 0.9, 0.86);
        vec2 cf = m - vec2(0.0, 8.55);
        float rr = length(cf);
        if (rr < 0.4) c = mix(SRGB(0.94, 0.92, 0.84), SRGB(0.1, 0.1, 0.1), step(0.34, rr) + seg(cf, vec2(0.0), vec2(0.0, 0.3), 0.025) + seg(cf, vec2(0.0), vec2(-0.19, -0.11), 0.03)); // the clock: about eight
        if (m.y > 9.2) c = SRGB(0.3, 0.32, 0.3);
      }
      col = fogged(c * sunK * (m.x < 0.0 || body + roof < 0.5 ? 1.0 : 0.85), tz, hz, 0.007); hit = tz;
    }
    // the market's stalls under their awnings, 14 m off
    vec3 s = atZ(ro, rd, 14.0, tz);
    float sx = fract((s.x + 9.0) / 2.2) * 2.2, inMk = step(-8.5, s.x) * step(s.x, -2.2);
    float awn = step(0.2, sx) * step(sx, 2.0) * step(1.75 + (sx - 0.2) * 0.12, s.y) * step(s.y, 2.0 + (sx - 0.2) * 0.12);
    float legs = (step(abs(sx - 0.3), 0.04) + step(abs(sx - 1.9), 0.04)) * step(s.y, 2.0);
    float table = step(0.25, sx) * step(sx, 1.95) * step(abs(s.y - 0.85), 0.12);
    if ((awn + legs + table) * inMk > 0.0) { col = fogged((awn > 0.0 ? SRGB(0.94, 0.9, 0.8) : SRGB(0.32, 0.24, 0.16)) * sunK, tz, hz, 0.007); hit = tz; }
    // the house fronts: the chemist's side of the street all along, the far side past the market place
    vec3 sp; float ts = sideT(ro, rd, W, sp), u = -sp.z;
    if (u > 1.0 && ts < hit && (rd.x > 0.0 || u > 30.0)) {
      vec4 f = georgian(u, sp.y, rd.x > 0.0 ? 3.0 : 5.0, glass);
      f.rgb *= rd.x > 0.0 ? sunK * 1.1 : shade;
      if (f.a > 0.5) { col = fogged(f.rgb, ts, hz, 0.007); hit = ts; }
    }
    if (rd.y < 0.0) {
      float tg = -ro.y / rd.y;
      if (tg < hit) {
        vec3 g = ro + rd * tg;
        vec3 gc = cobbles(g, W, SRGB(0.64, 0.58, 0.48), SRGB(0.7, 0.68, 0.62));
        if (g.x < -W && -g.z < 30.0) gc = SRGB(0.62, 0.56, 0.46) * (0.6 + 0.55 * noise(g.xz * 5.0)); // the market place's cobbles
        col = fogged(gc * sunK * (g.x > W - 2.4 && g.x < W ? 0.7 : 1.0), tg, hz, 0.007);
      }
    }
    return col * 0.5;
  }

  // The electricians' world: a West End street in London at dusk, about 1826. Terraces of brick and
  // stucco, their windows lit, the gas lamps along both kerbs, the institution's giant columns, a shop's
  // bow window glowing, the church portico and steeple at the street's end against the afterglow.
  vec3 lab1800World(vec3 ro, vec3 rd, float t) {
    float e = rd.y / max(length(rd.xz), 1e-3), tz, hit = 1e5, W = 4.6;
    vec3 dusk = SRGB(0.42, 0.42, 0.56), lampC = SRGB(1.0, 0.8, 0.48), hz = mix(uHor, uZen, 0.35);
    vec3 col = skyOf(rd, vec2(0.0, -0.02), 0.3, 0.32, t);
    col += vec3(0.6) * step(0.9975, hash(floor(rd.xy / max(-rd.z, 0.1) * 160.0))) * smoothstep(0.2, 0.5, e); // the first stars
    // the church at the street's end (70 m): its portico, tower and spire dark against the afterglow
    vec3 p = atZ(ro, rd, 70.0, tz);
    float ch = rect(p.xy, vec2(-6.5, 0.0), vec2(6.5, 9.0)) + tri(p.xy, vec2(0.0, 9.0), 4.4, 1.7) + rect(p.xy, vec2(-1.6, 9.0), vec2(1.6, 15.0)) + rect(p.xy, vec2(-1.15, 15.0), vec2(1.15, 19.5)) + tri(p.xy, vec2(0.0, 19.5), 0.95, 13.0);
    if (ch > 0.0) {
      vec3 c = SRGB(0.26, 0.24, 0.28) * (0.85 + 0.2 * noise(p.xy * 2.0));
      c = mix(c, SRGB(0.34, 0.32, 0.34), step(abs(fract((p.x + 4.4) / 2.2) - 0.5), 0.14) * step(abs(p.x), 4.5) * step(1.0, p.y) * step(p.y, 8.4)); // the portico's columns
      c = mix(c, lampC * 1.4, rect(p.xy, vec2(-0.7, 0.6), vec2(0.7, 3.6)) + rect(p.xy, vec2(-0.4, 16.0), vec2(0.4, 18.0)) * 0.3); // the door open, lit
      col = fogged(c, tz, hz, 0.008); hit = tz;
    }
    vec3 sp; float ts = sideT(ro, rd, W, sp), u = -sp.z;
    if (u > 1.0 && ts < hit && sp.y < 12.6) {
      vec3 c;
      float k = floor(u / 2.2), wx = fract(u / 2.2) * 2.2, v = sp.y, lit = step(0.42, hash(vec2(k, floor(v / 2.9) + (rd.x > 0.0 ? 9.0 : 0.0))));
      bool inst = rd.x > 0.0 && u > 4.0 && u < 22.0;
      if (inst) {
        // the institution: pale stucco, a giant order of engaged columns, tall lit windows between them
        float cf = fract((u - 4.0) / 2.25);
        c = SRGB(0.62, 0.58, 0.52) * dusk * 1.6;
        if (abs(cf - 0.5) > 0.32 && v > 1.0 && v < 11.4) c *= 0.75 + 0.45 * cos((abs(cf - 0.5) - 0.41) * 30.0); // a column, rounded
        else if (rect(vec2(cf, v), vec2(0.36, 2.0), vec2(0.64, 5.8)) + rect(vec2(cf, v), vec2(0.36, 7.0), vec2(0.64, 10.0)) > 0.0) c = lampC * 1.3 * (0.85 + 0.15 * step(0.12, fract(v * 1.5)));
        c *= 1.0 - 0.35 * step(abs(v - 11.6), 0.25);
      } else {
        // a terrace: stock brick over a stucco ground floor, the area railings, sash windows, some lit
        c = v < 3.4 ? SRGB(0.6, 0.56, 0.5) * (1.0 - 0.25 * step(fract(v * 2.0), 0.1)) : SRGB(0.42, 0.32, 0.26) * (0.85 + 0.2 * noise(vec2(u * 4.0, v * 9.0)));
        c *= dusk;
        float win = rect(vec2(wx, v), vec2(0.6, 1.4), vec2(1.6, 3.0)) + rect(vec2(wx, v), vec2(0.6, 4.2), vec2(1.6, 6.8)) + rect(vec2(wx, v), vec2(0.6, 7.6), vec2(1.6, 9.2)) + rect(vec2(wx, v), vec2(0.65, 9.9), vec2(1.55, 10.9));
        float bars = step(abs(fract((wx - 0.6) * 3.0) - 0.5), 0.42) * step(abs(fract(v * 2.6) - 0.5), 0.42);
        if (win > 0.0) c = lit > 0.5 ? lampC * (0.9 + 0.5 * hash(vec2(k, 3.0))) * (0.4 + 0.6 * bars) : SRGB(0.12, 0.12, 0.18) * (0.6 + 0.4 * bars);
        c *= 1.0 - 0.7 * step(abs(v - 4.1), 0.08); // the balconies' iron
        c = mix(c, SRGB(0.04, 0.04, 0.05), step(v, 1.1) * step(fract(u * 6.0), 0.25)); // the railings
        c = mix(c, SRGB(0.55, 0.52, 0.48) * dusk * 1.3, step(11.4, v)); // the parapet
        if (rd.x < 0.0 && u > 8.0 && u < 13.0 && v < 3.2 && v > 0.4) c = SRGB(1.0, 0.62, 0.36) * (0.8 + 0.5 * step(0.15, fract(u * 2.0))) * (0.9 + 0.1 * step(0.2, fract(v * 1.5))); // a shop's bow window
      }
      // the lamps' light on the fronts
      float lu = floor((u - 4.0) / 8.0 + 0.5) * 8.0 + 4.0;
      c += lampC * 0.16 * exp(-((u - lu) * (u - lu) + (v - 3.6) * (v - 3.6)) / 6.0);
      col = fogged(c, ts, hz, 0.008); hit = ts;
    }
    if (rd.y < 0.0) {
      float tg = -ro.y / rd.y;
      if (tg < hit) {
        vec3 g = ro + rd * tg;
        vec2 j = fract(vec2(g.x * 3.0 + 0.5 * step(0.5, fract(g.z * 2.5)), g.z * 2.5));
        vec3 gc = (abs(g.x) > W - 1.6 ? SRGB(0.42, 0.4, 0.38) : SRGB(0.3, 0.28, 0.27) * (1.0 - 0.45 * (step(j.x, 0.08) + step(j.y, 0.1)))) * dusk;
        float dz = mod(-g.z - 4.0 + 4.0, 8.0) - 4.0;
        gc += lampC * 0.35 * (exp(-((g.x - 3.0) * (g.x - 3.0) + dz * dz) / 5.0) + exp(-((g.x + 3.0) * (g.x + 3.0) + dz * dz) / 5.0)); // pools of lamplight
        gc += hz * 0.08 * smoothstep(0.5, 1.0, noise(g.xz * 0.6)); // a sheen on the setts
        col = fogged(gc, tg, hz, 0.008); hit = tg;
      }
    }
    // the gas lamps along both kerbs: posts, and their flames haloed in the smoky air
    for (int i = 0; i < 10; i++) {
      vec3 L = vec3((i < 5 ? 3.0 : -3.0), 3.4, -4.0 - 8.0 * float(i < 5 ? i : i - 5));
      vec3 w = L - ro; float tc = dot(w, rd);
      if (tc > 0.0 && tc < hit + 0.5) {
        float d2 = max(dot(w, w) - tc * tc, 0.0);
        if (d2 < 2.0) col += lampC * (4.0 * exp(-d2 / 0.01) + 0.35 * exp(-d2 / 0.35)) * (0.95 + 0.05 * sin(t * 13.0 + float(i)));
        float tp = dot(L.xz - ro.xz, rd.xz) / dot(rd.xz, rd.xz);
        vec2 cl = ro.xz + rd.xz * tp - L.xz; float y = ro.y + rd.y * tp;
        if (tp > 0.0 && tp < hit && dot(cl, cl) < 0.004 && y < 3.2) { col = SRGB(0.03, 0.03, 0.035); hit = tp; }
      }
    }
    return col * 0.8;
  }

  // The engine house's world: a Cornish mine in the 1770s on a blowy afternoon. The engine house of
  // rubble stone with its tall stack smoking and its bob nodding out over the shaft, a headframe on
  // its burrow of spoil, the moor of heather and gorse, grey cloud breaking over it.
  vec3 steamWorld(vec3 ro, vec3 rd, float t) {
    float e = rd.y / max(length(rd.xz), 1e-3), a = rd.x / -rd.z, tz, hit = 1e5;
    vec3 sunK = mix(vec3(1.0), uSun, 0.5), hz = uHor;
    vec3 col = skyOf(rd, vec2(-1.0, 0.5), 0.6, 0.7, t);
    float ridge = 0.02 + 0.01 * sin(a * 2.5 + 0.5) + 0.025 * exp(-(a + 0.55) * (a + 0.55) / 0.012);
    if (e < ridge || (abs(a - 0.42) < 0.004 && e < 0.065)) col = mix(hz, SRGB(0.4, 0.42, 0.38), 0.5); // the moor's far edge, a carn, another mine's stack
    // the engine house, 28 m off
    vec3 p = atZ(ro, rd, 28.0, tz);
    vec2 h = p.xy - vec2(-0.6, 0.0);
    float house = rect(h, vec2(-2.6, 0.0), vec2(2.2, 9.0)) + tri(h, vec2(-0.2, 9.0), 2.6, 2.6);
    float stackM = rect(h, vec2(-4.25, 0.0), vec2(-2.55, 10.0)) + step(abs(h.x + 3.4), 0.68 - 0.02 * (h.y - 10.0)) * step(10.0, h.y) * step(h.y, 19.5);
    float ang = 0.1 * sin(t * 0.8);
    vec2 pv = vec2(2.2, 8.4), be = pv + 2.3 * vec2(cos(ang), sin(ang));
    float beam = seg(h, pv - vec2(0.6, 0.0), be, 0.24) + seg(h, be, vec2(be.x, 0.6), 0.07);
    if (house + stackM + beam > 0.0) {
      vec2 bl = floor(h * vec2(2.2, 3.4) + vec2(0.5 * step(0.5, fract(h.y * 1.7)), 0.0));
      vec3 st = SRGB(0.36, 0.35, 0.33) * (0.65 + 0.45 * hash(bl)) * (1.0 - 0.3 * step(fract(h.y * 3.4), 0.12));
      if (stackM > 0.0 && h.y > 16.0) st = SRGB(0.46, 0.28, 0.22) * (h.y > 19.0 ? 0.5 : 1.0); // the brick top
      if (house > 0.0) {
        st = mix(st, SRGB(0.06, 0.06, 0.06), min(archM(h, -0.2, 1.5, 3.2) + archM(h - vec2(0.0, 5.4), -0.2, 0.9, 2.0), 1.0));
        st *= h.x > 1.6 ? 0.8 : 1.0; // the bob wall's face
      }
      if (beam > 0.0 && house + stackM == 0.0) st = SRGB(0.12, 0.1, 0.09);
      col = fogged(st * sunK, tz, hz, 0.008); hit = tz;
    }
    // its smoke, torn off downwind
    vec2 sm = h - vec2(-3.4, 19.5);
    if (sm.y > -0.5 && sm.x > -0.8) {
      float cy = sm.x * 0.3, w = 0.45 + 0.13 * max(sm.x, 0.0);
      if (abs(sm.y - cy) < w) {
        float f = fbm(vec2(sm.x * 0.6 - t * 1.2, (sm.y - cy) * 1.4));
        col = mix(col, SRGB(0.6, 0.6, 0.6), smoothstep(w, 0.0, abs(sm.y - cy)) * smoothstep(0.3, 0.65, f) * exp(-max(sm.x, 0.0) * 0.07) * 0.85);
      }
    }
    // the whim shaft's headframe on its burrow, 15 m off, and another burrow across the way
    vec3 q = atZ(ro, rd, 15.0, tz);
    vec2 f = q.xy - vec2(5.2, 0.0);
    float frame = seg(f, vec2(-1.1, 1.2), vec2(0.0, 6.2), 0.09) + seg(f, vec2(1.1, 1.2), vec2(0.0, 6.2), 0.09) + seg(f, vec2(-0.75, 3.0), vec2(0.75, 3.0), 0.06) + step(abs(length(f - vec2(0.0, 6.2)) - 0.42), 0.07) + seg(f, vec2(0.42, 6.2), vec2(0.42, 1.2), 0.025);
    if (frame > 0.0) { col = fogged(SRGB(0.2, 0.15, 0.11) * sunK, tz, hz, 0.008); hit = tz; }
    float bx = (q.x - 5.2) / 4.6, bx2 = (q.x + 6.0) / 3.6;
    if (q.y < 1.6 * (1.0 - bx * bx) || q.y < 1.1 * (1.0 - bx2 * bx2)) { col = fogged(SRGB(0.52, 0.5, 0.46) * (0.7 + 0.4 * noise(q.xy * 4.0)) * sunK * (q.y > 0.5 ? 1.0 : 0.8), tz, hz, 0.008); hit = tz; }
    if (rd.y < 0.0) {
      float tg = -ro.y / rd.y;
      if (tg < hit) {
        vec3 g = ro + rd * tg;
        float n = noise(g.xz * 0.5), m = noise(g.xz * 3.0), gz = noise(g.xz * 2.2 + 9.0);
        vec3 gc = mix(SRGB(0.4, 0.42, 0.25), SRGB(0.42, 0.32, 0.34), smoothstep(0.5, 0.75, n)) * (0.7 + 0.4 * m); // grass and heather
        gc = mix(gc, SRGB(0.18, 0.22, 0.1), smoothstep(0.62, 0.7, gz));
        gc = mix(gc, SRGB(0.72, 0.6, 0.18), smoothstep(0.73, 0.76, gz) * step(0.55, m) * 0.85); // gorse in flower
        gc = mix(gc, SRGB(0.52, 0.36, 0.28) * (0.8 + 0.3 * m), smoothstep(0.9, 0.6, abs(g.x + 0.2 + 0.03 * g.z))); // the track, red with the mine's iron
        col = fogged(gc * sunK, tg, hz, 0.008);
      }
    }
    return col * 0.55;
  }

  // The Vault (the hub's sixth doorway): a dark deck running away under a black sky, the far towers,
  // and down the middle the time engine's column of light going up to the ring of the rift it holds open.
  vec3 vaultWorld(vec3 ro, vec3 rd, float t) {
    vec3 col = mix(uHor, uZen, pow(clamp(rd.y, 0.0, 1.0), 0.45));
    float ax = rd.x / max(1e-3, -rd.z), ay = rd.y / max(1e-3, -rd.z);
    float beat = 0.8 + 0.2 * exp(-fract(t / 1.6) * 5.0);
    col += vec3(0.56, 0.4, 1.0) * 0.5 * exp(-abs(length(vec2(ax, (ay - 1.0) * 2.6)) - 0.5) * 16.0); // the ring overhead
    if (rd.y > -0.02) col += vec3(0.78, 0.66, 1.0) * beat * (1.1 * exp(-abs(ax) * 90.0) + 0.2 * exp(-abs(ax) * 9.0)); // the column
    float k = floor(ax * 7.0), h = 0.05 + 0.3 * hash(vec2(k, 3.0));
    if (rd.y > 0.0 && ay < h && abs(ax) > 0.18 && hash(vec2(k, 9.0)) > 0.35) col = mix(col, uZen * 0.6, 0.85); // the towers
    if (rd.y < 0.0) {
      float tg = -ro.y / rd.y;
      vec3 g = ro + rd * tg;
      vec3 gc = vec3(0.02, 0.022, 0.035) * (0.8 + 0.4 * noise(g.xz * 0.7));
      vec2 j = abs(fract(g.xz / 2.0) - 0.5);
      gc *= 1.0 - 0.5 * step(0.48, max(j.x, j.y)); // the deck's joints
      gc += vec3(0.48, 0.3, 1.0) * 0.5 * exp(-abs(g.x) * 3.0) * (0.6 + 0.4 * beat); // the line of light down the causeway
      gc += vec3(0.56, 0.44, 1.0) * 0.12 * exp(-abs(g.x) * 0.5) * exp(-tg * 0.03); // the column's light lying on the deck
      col = mix(gc, uHor, 1.0 - exp(-tg * 0.012));
    }
    return col;
  }

  void main() {
    vec2 pl = vLocal.xy;
    float edge = archD(pl);
    vec3 ro = vLocal;
    vec3 rd = normalize(vLocal - vCam);
    float t = uTime;
    int kind = KIND;
    // The shimmer: the view through the arch wavers like air over a fire, more toward the edge.
    float wob = (0.018 + 0.03 * exp(-edge * 3.0)) * (kind == 0 ? 0.5 : kind == 2 ? 0.2 : 0.07);
    rd.xy += wob * vec2(sin(pl.y * 5.3 + t * 1.9) + 0.5 * sin(pl.x * 11.0 - t * 2.7), cos(pl.x * 6.1 - t * 1.5) + 0.5 * cos(pl.y * 9.0 + t * 2.2));
    rd = normalize(rd);
    if (rd.z > -0.05) rd = normalize(vec3(rd.xy, -0.05));
    if (abs(rd.y) < 1e-3) rd.y = rd.y < 0.0 ? -1e-3 : 1e-3;
    if (abs(rd.x) < 1e-4) rd.x = 1e-4;
    ro.y = max(ro.y, 1e-3);
    vec3 col;
    // Each doorway's shader is built for its own world only (KIND), so none carries the others' weight.
    #if KIND == 1
    col = smithyWorld(ro, rd, t);
    #elif KIND == 3
    col = classicalWorld(ro, rd, t);
    #elif KIND == 4
    col = lab1660World(ro, rd, t);
    #elif KIND == 5
    col = lab1700World(ro, rd, t);
    #elif KIND == 6
    col = lab1800World(ro, rd, t);
    #elif KIND == 7
    col = steamWorld(ro, rd, t);
    #elif KIND == 8
    col = vaultWorld(ro, rd, t);
    #elif KIND == 2
    {
      // The Nile: out over a landscape, the ground, a backdrop of shapes at 16 m, and the sky.
      float D = 16.0;
      float tz = (-D - ro.z) / rd.z;
      float tg = rd.y < 0.0 ? -ro.y / rd.y : 1e5;
      float fogT;
      if (tg < tz) {
        vec3 hp = ro + rd * tg;
        float n = fbm(hp.xz * 0.6);
        col = uFloor * (0.75 + 0.4 * n);
        // the river: a band of brown-blue water across the middle distance, glinting
        vec3 water = mix(vec3(0.16, 0.18, 0.16), uAccent * 0.6, 0.5) + 0.8 * pow(noise(hp.xz * vec2(3.0, 8.0) + vec2(t * 0.6, 0.0)), 8.0);
        col = mix(col, water, smoothstep(-6.0, -7.5, hp.z) * smoothstep(-16.5, -14.0, hp.z));
        fogT = tg;
      } else {
        vec3 hp = ro + rd * tz;
        vec2 b = hp.xy;
        vec3 sky = mix(uHaze, uSky, smoothstep(-1.0, 7.0, b.y));
        sky += uLight * 0.35 * glow(b, vec2(9.0, 15.0), 5.0);
        col = sky;
        float sil = 0.0, lit = 0.0;
        // the world beyond the yard: far off in the haze the old pyramid under repair, its upper courses gone,
        // and the village's flat-roofed houses on their mound
        float pyr = step(0.7, b.y) * step(b.y, 0.7 + max(0.0, 2.0 - abs(b.x + 1.2) * 0.85)) * step(b.y, 2.0);
        col = mix(col, mix(uWall * 1.05, uHaze, 0.6) * (b.x < -1.2 ? 1.0 : 0.84), pyr);
        float vill = step(0.9, b.y) * step(b.y, 2.1 + 0.4 * step(0.5, fract(b.x * 0.33)) + 0.25 * step(0.7, fract(b.x * 0.71))) * step(4.0, b.x) * step(b.x, 9.5);
        col = mix(col, mix(uWall * 0.92, uHaze, 0.3), vill);
        sil = max(sil, palm(b, vec2(-6.0, 0.0), 7.5, 0.8));
        sil = max(sil, palm(b, vec2(-2.5, 0.0), 6.0, -0.6));
        sil = max(sil, palm(b, vec2(7.0, 0.0), 8.5, 1.1));
        sil = max(sil, palm(b, vec2(11.0, 0.0), 6.5, -0.5));
        // the far bank, and a mud-brick wall with a doorway, sunlit
        sil = max(sil, step(b.y, 0.9 + 0.3 * noise(vec2(b.x * 0.3, 1.0))) * 0.8);
        lit = step(box2(b, vec2(1.5, 1.2), vec2(4.0, 1.4)), 0.0) * (1.0 - step(box2(b, vec2(2.4, 0.9), vec2(0.45, 0.9)), 0.0));
        col = mix(col, uWall * 0.9, lit);
        col = mix(col, uWall * 0.14 + vec3(0.02, 0.03, 0.01), sil);
        col = mix(col, uHaze, 0.3 * (1.0 - smoothstep(0.0, 5.0, b.y)));
        fogT = 0.0;
      }
      col = mix(col, uHaze, (1.0 - exp(-fogT * 0.02)) * 0.6);
      // bright day seen from a dim hall: strong, but not burnt out
      col *= 0.52;
    }
    #else
    {
      // The hall, seen from a room: into a room behind the wall, B half-wide, Hr high, D deep.
      float B = uSize.x * 1.7, Hr = uSize.y * 1.25, D = 8.0;
      float tz = (-D - ro.z) / rd.z;
      float tx = rd.x > 0.0 ? (B - ro.x) / rd.x : (-B - ro.x) / rd.x;
      float ty = rd.y > 0.0 ? (Hr - ro.y) / rd.y : -ro.y / rd.y;
      float th = min(tz, min(tx, ty));
      vec3 hp = ro + rd * th;
      vec2 wb; // coordinates on the surface hit
      int surf; // 0 back, 1 side, 2 floor, 3 ceiling
      if (th == tz) { surf = 0; wb = hp.xy; } else if (th == tx) { surf = 1; wb = vec2(hp.z, hp.y); } else if (th == ty && rd.y < 0.0) { surf = 2; wb = hp.xz; } else { surf = 3; wb = hp.xz; }
      float n = fbm(wb * 1.3);
      if (surf == 2) col = uFloor * (0.6 + 0.5 * n);
      else if (surf == 3) col = uSky * (0.6 + 0.6 * n);
      else col = uWall * (0.4 + 0.45 * n) * (0.6 + 0.4 * smoothstep(0.0, 2.0, hp.y));
      // light from the hall's lamps, falling off with distance
      vec3 L = vec3(0.0, Hr * 0.8, -D * 0.4);
      col *= 0.14 + uLight * 2.4 * exp(-length(hp - L) / 6.0);
      // corners and the far reaches fall into shadow
      col *= 0.55 + 0.45 * smoothstep(B * 1.05, B * 0.35, abs(hp.x)) * smoothstep(Hr * 1.02, Hr * 0.5, hp.y);
      if (surf == 0) {
        // warm lamps, and the far doorways glowing in their colours
        vec2 b = wb;
        col += uLight * 1.5 * (glow(b, vec2(-3.0, Hr * 0.8), 0.6) + glow(b, vec2(3.5, Hr * 0.8), 0.6));
        for (int i = 0; i < 3; i++) {
          float x = -4.0 + float(i) * 4.0;
          float d = box2(b, vec2(x, 1.4), vec2(0.6, 1.4));
          vec3 c = i == 0 ? vec3(1.0, 0.45, 0.15) : i == 1 ? vec3(0.95, 0.85, 0.6) : vec3(0.6, 0.75, 1.0);
          col += c * 0.8 * (step(d, 0.0) + 0.5 * exp(-max(d, 0.0) * 6.0));
        }
      }
      // haze: dust in the light
      float h = fbm(vec2(hp.x * 0.5 + t * 0.15, hp.y * 0.5 - t * 0.1) + hp.z * 0.2);
      col = mix(col, uHaze * (0.45 + 0.7 * h), (1.0 - exp(-th * 0.06)) * 0.55);
    }
    #endif
    // The surface itself: a slow swirl of the period's light over the glimpse, brighter at the edge.
    float swirl = fbm(vec2(atan(pl.y - uSize.y * 0.5, pl.x) * 1.6 + t * 0.25, length(pl - vec2(0.0, uSize.y * 0.5)) * 1.8 - t * 0.5));
    col += uLight * (0.02 + 0.05 * swirl * swirl) * uGlow;
    float rim = exp(-max(edge, 0.0) * 11.0);
    col += uLight * rim * (0.6 + 0.4 * sin(t * 2.0 + pl.y * 3.0)) * uGlow;
    // ripples running across the surface, catching the light
    float rip = sin(pl.y * 7.0 - t * 1.6 + sin(pl.x * 3.0 + t) * 1.5) * 0.5 + 0.5;
    col += uLight * 0.025 * pow(rip, 8.0) * uGlow * smoothstep(0.0, 0.6, edge);
    // never a NaN or a blinding value: bloom would smear it across the hall
    col = clamp(col, 0.0, 40.0);
    if (any(isnan(col))) col = vec3(0.0);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/**
 * The glimpse's sky for a world: its zenith and horizon, its sunlight and how cloudy it is, from the
 * world's own `light` (docs/js/worlds/<id>.js), so the doorway shows the hour and weather you walk out
 * into. A room without a world (or the hall) keeps its look's colours.
 */
export function glimpseSky(look) {
  const L = WORLD_DEFS[look.kind]?.light;
  return {
    zenith: L?.sky?.zenith ?? look.sky, horizon: L?.sky?.horizon ?? look.haze,
    sun: L?.sun?.color ?? look.light, cloud: L?.sky?.cloud ?? 0,
  };
}

export function glimpseMaterial(look, w, h) {
  const C = (hex) => new THREE.Color(hex);
  const sky = glimpseSky(look);
  return new THREE.ShaderMaterial({
    vertexShader: GLIMPSE_VS, fragmentShader: GLIMPSE_FS, defines: { KIND: KINDS[look.kind] ?? 0 },
    uniforms: {
      uTime: { value: 0 }, uKind: { value: KINDS[look.kind] ?? 0 }, uGlow: { value: 1 }, uSize: { value: new THREE.Vector2(w, h) },
      uSky: { value: C(look.sky) }, uWall: { value: C(look.wall) }, uFloor: { value: C(look.floor) }, uLight: { value: C(look.light) }, uHaze: { value: C(look.haze) }, uAccent: { value: C(look.accent ?? look.light) },
      uZen: { value: C(sky.zenith) }, uHor: { value: C(sky.horizon) }, uSun: { value: C(sky.sun) }, uCloud: { value: sky.cloud },
    },
  });
}

// ── The plaque: the period's name engraved in a brass plate.
function plaqueTexture(name, period) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 220;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 220);
  grad.addColorStop(0, '#c9a25e'); grad.addColorStop(0.5, '#a07a3c'); grad.addColorStop(1, '#7a5a2a');
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 220);
  for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,230,180' : '40,30,10'},${Math.random() * 0.08})`; g.fillRect(Math.random() * 1024, Math.random() * 220, 1 + Math.random() * 30, 1); }
  g.strokeStyle = 'rgba(40,26,8,0.8)'; g.lineWidth = 6; g.strokeRect(14, 14, 996, 192);
  g.strokeStyle = 'rgba(255,236,190,0.35)'; g.lineWidth = 2; g.strokeRect(22, 22, 980, 176);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const engrave = (text, y, size, style) => {
    g.font = `${style} ${size}px Georgia, "Times New Roman", serif`;
    g.fillStyle = 'rgba(255,240,200,0.45)'; g.fillText(text, 512, y + 2);
    g.fillStyle = '#2a1a08'; g.fillText(text, 512, y);
  };
  let size = 64;
  g.font = `small-caps ${size}px Georgia, serif`;
  while (g.measureText(name).width > 900 && size > 30) { size -= 2; g.font = `small-caps ${size}px Georgia, serif`; }
  engrave(name, 92, size, 'small-caps');
  engrave(period, 160, 38, 'italic');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/**
 * A floor glow in front of a doorway: additive, the period's light, brightest on the threshold and
 * fading out into the room, with no edge anywhere. The plane lies with uv.y = 1 at the doorway.
 */
export const FLOOR_GLOW = 0.22;
function floorGlowMaterial(colour) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColour: { value: new THREE.Color(colour) }, uTime: { value: 0 }, uStrength: { value: FLOOR_GLOW } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColour; uniform float uTime, uStrength; varying vec2 vUv;
      void main() {
        float x = (vUv.x - 0.5) * 2.0, d = 1.0 - vUv.y; // d: 0 at the doorway, 1 at the plane's far end
        float across = exp(-x * x * 3.0) * smoothstep(1.0, 0.7, abs(x));
        float along = pow(1.0 - smoothstep(0.0, 1.0, d), 2.0) * smoothstep(0.0, 0.08, d);
        float a = across * along * (0.94 + 0.06 * sin(uTime * 2.0 + d * 6.0));
        gl_FragColor = vec4(uColour * a * uStrength, 1.0); }`,
  });
}

// Shared bits, made once.
let shared = null;
function sharedKit() {
  if (shared) return shared;
  shared = {
    stone: surfaceMaterial('stone', { color: 0xf2e6d0 }),
    lining: surfaceMaterial('stone', { color: 0xe0d2bc, side: THREE.DoubleSide }, 'stone-lining'),
    brass: surfaceMaterial('brass'),
    iron: surfaceMaterial('iron'),
    glass: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.82, 0.55).multiplyScalar(2.2), toneMapped: true }),
  };
  return shared;
}

/**
 * The doorway for portal p ({to, w, h, look}) with its name: {name, period} of the room beyond.
 * Lamps are given in the room's coordinates.
 */
export function buildPortal(p, { name = '', period = '', lamps: withLamps = true } = {}) {
  const K = sharedKit();
  const group = new THREE.Group();
  group.name = `portal-${p.to}`;
  group.position.set(p.x, 0, p.z);
  group.rotation.y = p.yaw + Math.PI;
  const w = p.w, h = p.h, ST = TILE_M.stone;
  const disposables = [];
  const add = (geo, mat, x = 0, y = 0, z = 0, extra = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); Object.assign(m.userData, extra); group.add(m); disposables.push(geo); return m; };
  // The stonework, brass and iron are merged: one mesh a material for the whole doorway.
  const B = createBuilder({ stone: K.stone, lining: K.lining, brass: K.brass, iron: K.iron, lampglass: K.glass });
  const put = (geo, key, x = 0, y = 0, z = 0) => B.add(key, geo, { x, y, z });

  // The glimpse, set back in the recess.
  const glimpse = glimpseMaterial(p.look, w, h);
  disposables.push(glimpse);
  const gm = add(new THREE.ShapeGeometry(archShape(w, h), 24), glimpse, 0, 0, -RECESS + 0.12, { noShadow: true });
  gm.renderOrder = 1;
  // The stone surround: a moulded ring proud of the wall, a keystone, imposts and plinths.
  put(archRing(w, h, 0.42, 0.16, ST), 'stone');
  put(archRing(w + 0.84, h + 0.42, 0.1, 0.22, ST), 'stone');
  const key = new THREE.BoxGeometry(0.46, 0.7, 0.34); key.translate(0, 0, 0.1); metreUV(key, ST);
  put(key, 'stone', 0, h + 0.2, 0);
  for (const s of [-1, 1]) {
    const imp = new THREE.BoxGeometry(0.66, 0.22, 0.32); metreUV(imp, ST);
    put(imp, 'stone', s * (w / 2 + 0.21), h - w / 2, 0.12);
    const pl = new THREE.BoxGeometry(0.7, 0.5, 0.36); metreUV(pl, ST);
    put(pl, 'stone', s * (w / 2 + 0.21), 0.25, 0.14);
  }
  // The lining of the doorway, and a worn stone threshold.
  put(archTunnel(w, h, RECESS, ST), 'lining');
  const thr = new THREE.BoxGeometry(w + 0.2, 0.05, RECESS + 0.35); metreUV(thr, ST);
  put(thr, 'stone', 0, 0.025, -RECESS / 2 + 0.15);
  // The brass plaque over the arch.
  if (name) {
    const tex = plaqueTexture(name, period);
    const pm = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.7, roughness: 0.4, color: 0xffffff, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 });
    disposables.push(tex, pm);
    put(new THREE.BoxGeometry(2.1, 0.45, 0.04), 'brass', 0, h + 0.95, 0.06);
    add(new THREE.PlaneGeometry(2.06, 0.43), pm, 0, h + 0.95, 0.081);
  }
  // Two lanterns on iron brackets either side of the arch.
  const lamps = [];
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + 0.85), y = 3.0;
    put(new THREE.BoxGeometry(0.06, 0.06, 0.42), 'iron', x, y + 0.32, 0.21);
    put(new THREE.CylinderGeometry(0.11, 0.08, 0.06, 8), 'brass', x, y + 0.27, 0.42);
    put(new THREE.CylinderGeometry(0.085, 0.085, 0.26, 8), 'lampglass', x, y + 0.1, 0.42);
    put(new THREE.ConeGeometry(0.13, 0.14, 8), 'brass', x, y + 0.31, 0.42);
    put(new THREE.CylinderGeometry(0.09, 0.07, 0.05, 8), 'brass', x, y - 0.05, 0.42);
    if (withLamps) lamps.push(toRoom(group, x, y + 0.1, 0.5, { color: 0xffb466, power: 55, range: 6, flicker: 0.04 }));
  }
  const frame = B.build('doorway');
  for (const m of frame.children) { if (m.name === 'lampglass') m.userData.noShadow = true; disposables.push(m.geometry); }
  group.add(frame);
  // The period's light spilling out across the floor.
  const glowMat = floorGlowMaterial(p.look.light);
  disposables.push(glowMat);
  const fg = add(new THREE.PlaneGeometry(w * 2.2, 4.5), glowMat, 0, 0.012, 2.25, { noShadow: true });
  fg.rotation.x = -Math.PI / 2;
  fg.renderOrder = 2;
  if (withLamps) lamps.push(toRoom(group, 0, h * 0.42, 0.9, { color: new THREE.Color(p.look.light).getHex(), power: 190, range: 9, flicker: p.look.kind === 'smithy' || p.look.kind === 'steam' ? 0.12 : 0.03, reach: 1 }));

  return {
    group, lamps, glimpse,
    update(time) { glimpse.uniforms.uTime.value = time; glowMat.uniforms.uTime.value = time; },
    dispose() { for (const d of disposables) d.dispose(); },
  };
}
/** A point in the portal's own space as a lamp in the room's space. */
function toRoom(group, x, y, z, lamp) {
  if (typeof lamp.color === 'string') lamp.color = new THREE.Color(lamp.color).getHex();
  group.updateMatrix();
  const v = new THREE.Vector3(x, y, z).applyMatrix4(group.matrix);
  return { x: v.x, y: v.y, z: v.z, ...lamp };
}
