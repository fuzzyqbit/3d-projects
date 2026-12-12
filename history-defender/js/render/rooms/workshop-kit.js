// The kit for dressing the four workshop rooms (smithy, Nile, classical yard, engine house): the
// extra surfaces they need painted in code (fired clay, reed weave, rope, coal, packed earth,
// dressed rock), the animated materials (glowing coals, flames, flowing water, foliage that stirs
// in the wind), a builder that merges every piece of one material into one mesh with a colour per
// piece (so one painted mud surface serves a sooty wall, a pale render and a red fired brick), and
// the geometry the rooms are made of: lathe-turned pots, lumps, heaps, rope coils, palms, reeds.
//
// Everything is drawn in code; nothing is downloaded. In node (the tests) there is no canvas, so the
// painted maps are left out and the materials are plain, but every mesh is built the same way.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfaceMaterial, registerSurface, PAINT, TILE_M } from '../surfaces.js';
import { rng } from '../paint.js';
import { pi } from '../pi.js';
import { benchBox, standPoint } from '../../core/rooms.js';

export const HAS_DOM = typeof document !== 'undefined' && !!document.createElement;
const { texture, cracks, scratches, shade, mixc, GRIME } = PAINT;

// ── The extra surfaces, painted on the same four layers as the room surfaces and baked the same way.
registerSurface('clay', (P, r) => {
  // Fired clay: buff to brick-red, smoothed and burnished in strokes, coil and wheel ridges round
  // the pot, grit from the temper, grey-black fire clouds where the flames touched it.
  P.rect(0, 0, 512, 512, { c: '#b2724a', h: 0.5, r: 0.72, m: 0 });
  for (let i = 0; i < 40; i++) P.blot(r() * 512, r() * 512, 40 + r() * 90, { c: r() < 0.5 ? '#c48a5c' : '#9a5a38', ca: 0.25, h: r() < 0.5 ? 0.52 : 0.48, ha: 0.3 });
  for (let y = 0; y < 512; y += 10 + r() * 14) P.rect(0, y, 512, 2 + r() * 3, { c: r() < 0.5 ? '#8a4e30' : '#caa078', ca: 0.12, h: 0.45 + r() * 0.1, ha: 0.5 });
  for (let i = 0; i < 260; i++) { const x = r() * 512, y = r() * 512, l = 10 + r() * 30; P.line(x, y, x + (r() - 0.5) * 6, y + l, 2 + r() * 3, { c: '#d09a6a', ca: 0.08, r: 0.42, ra: 0.5 }); }
  for (let i = 0; i < 7; i++) P.blot(r() * 512, r() * 512, 50 + r() * 110, { c: '#2a221c', ca: 0.4 + r() * 0.3, r: 0.8, ra: 0.3 }, 0.7);
  for (let i = 0; i < 900; i++) { const s = 0.8 + r() * 2; P.ellipse(r() * 512, r() * 512, s, s * (0.6 + r() * 0.4), r() * 3, { c: r() < 0.5 ? '#e8d8c0' : '#4a3020', ca: 0.5, h: 0.56, r: 0.85 }); }
  cracks(P, r, 256, 256, 3, 60, { c: '#4a2a18', a: 0.3, h: 0.44 });
  texture(P, r, 0, 0, 512, 512, { specks: 1600, smudges: 18, dark: 0.12 });
}, 0.6);
registerSurface('reed', (P, r) => {
  // Reeds and palm-leaf strips woven over two, under two: mats, baskets, the roof's reed matting.
  P.rect(0, 0, 512, 512, { c: '#2a2012', h: 0.2, r: 0.95, m: 0 });
  const n = 32, s = 512 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const over = (i + j) % 4 < 2, x = i * s, y = j * s;
    const base = mixc('#a8894e', '#cdb072', r()), k = 0.82 + r() * 0.3;
    if (over) { // a strand running across
      P.rect(x, y + 1, s, s - 2, { c: shade(base, k * 0.8), h: 0.5, r: 0.8 });
      P.rect(x, y + s * 0.3, s, s * 0.35, { c: shade(base, k * 1.08), h: 0.6, r: 0.62 });
    } else { // a strand running down
      P.rect(x + 1, y, s - 2, s, { c: shade(base, k * 0.75), h: 0.5, r: 0.8 });
      P.rect(x + s * 0.3, y, s * 0.35, s, { c: shade(base, k * 1.0), h: 0.6, r: 0.62 });
    }
  }
  for (let i = 0; i < 14; i++) P.blot(r() * 512, r() * 512, 40 + r() * 80, { c: GRIME, ca: 0.18, r: 0.95, ra: 0.2 });
  scratches(P, r, 0, 0, 512, 512, 80, 20, '#e0c890');
  texture(P, r, 0, 0, 512, 512, { specks: 1200, smudges: 14, dark: 0.12 });
}, 0.5);
registerSurface('rope', (P, r) => {
  // Laid rope: three strands twisted, the lay running across u (the rope's length) at a slant.
  P.rect(0, 0, 512, 512, { c: '#5a4a30', h: 0.3, r: 0.95, m: 0 });
  for (let k = -6; k < 12; k++) {
    const x0 = k * 64;
    const base = mixc('#9a8458', '#b8a070', r());
    P.poly([[x0, 512], [x0 + 46, 512], [x0 + 46 + 200, 0], [x0 + 200, 0]], { c: base, h: 0.62, r: 0.88 });
    P.poly([[x0 + 4, 512], [x0 + 16, 512], [x0 + 216, 0], [x0 + 204, 0]], { c: '#d8c49a', ca: 0.25, h: 0.66 });
    for (let f = 0; f < 6; f++) { const t = r(); P.line(x0 + 10 + t * 200, 512 - t * 512, x0 + 30 + t * 200, 500 - t * 512, 0.8, { c: '#e8d8b0', ca: 0.3 }); }
  }
  texture(P, r, 0, 0, 512, 512, { specks: 900, smudges: 10, dark: 0.15 });
}, 0.12);
registerSurface('coal', (P, r) => {
  // Lumps of coal (or, tinted brown, charcoal): broken facets, glossy where they catch the light, dust between.
  P.rect(0, 0, 512, 512, { c: '#0c0a09', h: 0.2, r: 0.95, m: 0 });
  for (let i = 0; i < 420; i++) {
    const cx = r() * 512, cy = r() * 512, rad = 6 + r() ** 2 * 30, n = 5 + Math.floor(r() * 4), pts = [];
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + r() * 0.5; pts.push([cx + Math.cos(a) * rad * (0.7 + r() * 0.4), cy + Math.sin(a) * rad * (0.7 + r() * 0.4)]); }
    P.poly(pts, { c: shade('#1e1c1a', 0.7 + r() * 0.6), h: 0.45 + r() * 0.3, r: 0.35 + r() * 0.4 });
    // a facet catching the light
    P.poly([pts[0], pts[1], [cx, cy]], { c: '#4a4a4c', ca: 0.5 + r() * 0.3, h: 0.6, r: 0.2 + r() * 0.2 });
    if (r() < 0.3) P.line(cx - rad * 0.6, cy, cx + rad * 0.6, cy + (r() - 0.5) * 4, 0.8, { c: '#000000', ca: 0.6, h: 0.4 });
  }
  texture(P, r, 0, 0, 512, 512, { specks: 2000, smudges: 10, dark: 0.2 });
}, 0.8);
registerSurface('earth', (P, r) => {
  // A packed earth floor (or sand, tinted): mottled, pebbles and grit, cracks, scuffs, bits of straw.
  P.rect(0, 0, 512, 512, { c: '#8a6c4c', h: 0.5, r: 0.95, m: 0 });
  for (let i = 0; i < 70; i++) P.blot(r() * 512, r() * 512, 30 + r() * 110, { c: r() < 0.5 ? '#9c7c58' : '#76583c', ca: 0.3, h: r() < 0.5 ? 0.53 : 0.47, ha: 0.4 }, 0.5 + r() * 0.5);
  for (let i = 0; i < 380; i++) { const s = 0.7 + r() ** 4 * 3.5; P.ellipse(r() * 512, r() * 512, s, s * (0.6 + r() * 0.4), r() * 3, { c: shade(mixc('#76644e', '#94806a', r()), 0.92 + r() * 0.16), ca: 0.6, h: 0.52 + r() * 0.03, ha: 0.6, r: 0.8 }); }
  for (let i = 0; i < 160; i++) { const x = r() * 512, y = r() * 512, a = r() * Math.PI; P.line(x, y, x + Math.cos(a) * 10, y + Math.sin(a) * 10, 0.8, { c: '#c8b080', ca: 0.35, h: 0.55 }); }
  cracks(P, r, 256, 256, 10, 110, { c: '#3a2a1a', a: 0.35, h: 0.42 });
  // Scuffs and the soft hollows of feet.
  for (let i = 0; i < 30; i++) P.blot(r() * 512, r() * 512, 10 + r() * 16, { h: 0.46, ha: 0.5, c: '#5a4430', ca: 0.12, r: 0.8 }, 0.45);
  texture(P, r, 0, 0, 512, 512, { specks: 3200, smudges: 26, dark: 0.18 });
}, 3);
registerSurface('rock', (P, r) => {
  // Dressed stone without joints, for blocks, anvil stones, millstones and moulds: tooled faces in
  // patches, pits and chips, weathering, the odd iron stain.
  P.rect(0, 0, 512, 512, { c: '#b4a486', h: 0.5, r: 0.86, m: 0 });
  for (let i = 0; i < 50; i++) P.blot(r() * 512, r() * 512, 30 + r() * 90, { c: r() < 0.5 ? '#c4b496' : '#9e8e72', ca: 0.22, h: r() < 0.5 ? 0.52 : 0.48, ha: 0.3 });
  for (let p = 0; p < 26; p++) {
    const px = r() * 512, py = r() * 512, ang = r() * Math.PI, base = '#a89878';
    for (let t = 0; t < 30; t++) { const tx = px + (r() - 0.5) * 90, ty = py + (r() - 0.5) * 90, l = 5 + r() * 9; P.line(tx, ty, tx + Math.cos(ang) * l, ty + Math.sin(ang) * l, 0.8, { c: shade(base, 0.8), ca: 0.22, h: 0.47, ha: 0.5 }); }
  }
  for (let i = 0; i < 400; i++) { const s = 0.8 + r() * 2.2; P.ellipse(r() * 512, r() * 512, s, s, 0, { c: '#4a4032', ca: 0.4, h: 0.42, r: 0.95 }); }
  for (let i = 0; i < 8; i++) P.blot(r() * 512, r() * 512, 12 + r() * 30, { c: '#8a5a30', ca: 0.16 });
  cracks(P, r, 256, 256, 3, 80, { c: '#3a3024', a: 0.3, h: 0.43 });
  texture(P, r, 0, 0, 512, 512, { specks: 2600, smudges: 22, dark: 0.14 });
}, 1.5);

// ── Colours. Hex colours are sRGB; vertex colours are linear.
const _col = new THREE.Color();
/** A colour (sRGB hex, [r, g, b] linear, or THREE.Color) times k as linear [r, g, b]. */
export function lin(c = 0xffffff, k = 1) {
  if (Array.isArray(c)) return [c[0] * k, c[1] * k, c[2] * k];
  if (c && c.isColor) return [c.r * k, c.g * k, c.b * k];
  _col.set(c);
  return [_col.r * k, _col.g * k, _col.b * k];
}
export const mixLin = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

// ── Animated materials. Each keeps its time in userData.time ({value}) for update(t).
const NOISE = `
  float hashK(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noiseK(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hashK(i), hashK(i + vec3(1, 0, 0)), f.x), mix(hashK(i + vec3(0, 1, 0)), hashK(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hashK(i + vec3(0, 0, 1)), hashK(i + vec3(1, 0, 1)), f.x), mix(hashK(i + vec3(0, 1, 1)), hashK(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;

/** Glowing coals: a crust of grey-black over orange-to-white heat that crawls and breathes. fx = heat 0..1. */
export function emberMaterial() {
  const time = { value: 0 };
  const m = new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: { uTime: time },
    vertexShader: `attribute float fx; varying float vFx; varying vec3 vCol; varying vec3 vP;
      void main() { vFx = fx; vCol = color; vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uTime; varying float vFx; varying vec3 vCol; varying vec3 vP;
      ${NOISE}
      void main() {
        vec3 p = vP * 6.0;
        float n = noiseK(p + vec3(0.0, -uTime * 0.35, uTime * 0.12)) * 0.6 + noiseK(p * 2.3 + vec3(uTime * 0.21, 0.0, -uTime * 0.27)) * 0.4;
        float cells = noiseK(vP * 24.0) * 0.7 + noiseK(vP * 55.0) * 0.3;
        float breathe = 0.9 + 0.1 * sin(uTime * 2.1 + vP.x * 3.0) + 0.06 * sin(uTime * 7.7 + vP.z * 11.0);
        float heat = clamp(vFx * (0.35 + 0.85 * n) * breathe, 0.0, 1.6);
        float crust = 1.0 - smoothstep(0.42, 0.58, cells);
        vec3 c = mix(vec3(0.02, 0.012, 0.008), vec3(0.85, 0.11, 0.012) * 1.6, smoothstep(0.18, 0.5, heat));
        c = mix(c, vec3(1.0, 0.42, 0.07) * 3.6, smoothstep(0.5, 0.82, heat));
        c = mix(c, vec3(1.0, 0.82, 0.5) * 6.5, smoothstep(0.88, 1.25, heat));
        c *= mix(1.0, 0.12, crust * (1.0 - smoothstep(0.95, 1.3, heat)));
        gl_FragColor = vec4(c * vCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  m.userData.time = time;
  return m;
}

/** Flame tongues on crossed quads (u across, v up), additive. fx = a phase so no two flames move together. */
export function flameMaterial() {
  const time = { value: 0 };
  const m = new THREE.ShaderMaterial({
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: time },
    vertexShader: `attribute float fx; varying float vFx; varying vec3 vCol; varying vec2 vUv;
      void main() { vFx = fx; vCol = color; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; varying float vFx; varying vec3 vCol; varying vec2 vUv;
      ${NOISE}
      void main() {
        float t = uTime * 1.5 + vFx * 17.0;
        float n = noiseK(vec3(vUv.x * 3.5, vUv.y * 2.6 - t * 2.2, vFx * 5.0));
        float n2 = noiseK(vec3(vUv.x * 9.0, vUv.y * 7.0 - t * 4.0, vFx * 3.0));
        float x = (vUv.x - 0.5) * 2.0 + (n - 0.5) * 0.9 * vUv.y;
        float w = (1.0 - vUv.y) * (0.75 + 0.25 * sin(t * 3.1 + vUv.y * 5.0));
        float body = 1.0 - smoothstep(w * 0.25, w + 0.001, abs(x));
        float top = 1.0 - smoothstep(0.35, 0.95, vUv.y + (n2 - 0.5) * 0.35 + (n - 0.5) * 0.3);
        float a = body * top * smoothstep(0.0, 0.1, vUv.y);
        vec3 c = mix(vec3(1.0, 0.72, 0.32) * 2.6, vec3(1.0, 0.24, 0.03) * 1.3, smoothstep(0.1, 0.7, vUv.y));
        gl_FragColor = vec4(c * a * vCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  m.userData.time = time;
  return m;
}

/**
 * Flowing water: a standard material whose surface ripples flow along +u (UVs in metres along the
 * flow), reflecting the room's sky and the sun. fx = turbulence: white water where it falls or races.
 */
export function waterMaterial({ color = 0x4a4030, foam = 0xdcd6c8, speed = 0.5, scale = 1, rough = 0.05, sky = null, envK = 1 } = {}) {
  const time = { value: 0 };
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, vertexColors: true });
  // Open water reflects the sky, not the room's small lit box: an equirectangular sky of its own.
  if (sky && HAS_DOM) { m.envMap = skyTexture(sky); m.envMapIntensity = envK; m.userData.own = [m.envMap]; } // its own: freed with it
  m.userData.time = time;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.uniforms.uFoam = { value: new THREE.Color(foam) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float fx; varying float vFxW; varying vec2 vUvW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFxW = fx; vUvW = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform vec3 uFoam; varying float vFxW; varying vec2 vUvW;
        ${NOISE}
        float hW(vec2 p, float fast) {
          float t = uTime * ${speed.toFixed(3)} * (1.0 + fast * 3.0);
          return noiseK(vec3(p * vec2(0.9, 1.6) + vec2(-t, 0.0), t * 0.15)) * 0.5
               + noiseK(vec3(p * vec2(2.4, 3.6) + vec2(-t * 1.7, t * 0.2), 3.0 + t * 0.2)) * 0.3
               + noiseK(vec3(p * vec2(6.5, 7.0) + vec2(-t * 2.6, -t * 0.3), 7.0)) * 0.2 * (0.3 + fast);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 pW = vUvW * ${scale.toFixed(3)};
        float fz = clamp(vFxW * (0.35 + smoothstep(0.42, 0.72, hW(pW * 1.7 + 3.0, vFxW))), 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, fz);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.55, fz);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float e = 0.05;
          float h0 = hW(pW, vFxW), hx = hW(pW + vec2(e, 0.0), vFxW), hy = hW(pW + vec2(0.0, e), vFxW);
          vec2 g = vec2(hx - h0, hy - h0) / e;
          vec3 qx = dFdx(-vViewPosition), qy = dFdy(-vViewPosition);
          vec2 sx = dFdx(vUvW), sy = dFdy(vUvW);
          vec3 nN = normal, qyp = cross(qy, nN), qxp = cross(nN, qx);
          vec3 Tw = qyp * sx.x + qxp * sy.x, Bw = qyp * sx.y + qxp * sy.y;
          float dd = max(dot(Tw, Tw), dot(Bw, Bw));
          float sc = dd == 0.0 ? 0.0 : inversesqrt(dd);
          float amp = (0.12 + vFxW * 0.9) * (1.0 - smoothstep(8.0, 70.0, length(vViewPosition)) * 0.8);
          normal = normalize(nN - (Tw * sc) * g.x * amp - (Bw * sc) * g.y * amp);
        }`);
  };
  m.customProgramCacheKey = () => `room-water-${speed}-${scale}`;
  return m;
}

/** A sky to reflect: {sky, haze, ground} as an equirectangular canvas, the haze bright at the horizon. */
function skyTexture({ sky, haze, ground = 0x3a3020, k = 1.4 }) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const css = (hex, m = 1) => { const q = new THREE.Color(hex); return `rgb(${Math.min(255, q.r * 255 * m) | 0},${Math.min(255, q.g * 255 * m) | 0},${Math.min(255, q.b * 255 * m) | 0})`; };
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, css(sky)); gr.addColorStop(0.38, css(sky, 1.1)); gr.addColorStop(0.5, css(haze, 1.15)); gr.addColorStop(0.53, css(ground)); gr.addColorStop(1, css(ground, 0.6));
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Unlit colour: window light, the sky through a smoke hole, and distant hills baked with their haze. */
export function glowMaterial() {
  return new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
}

// The foliage atlas: a 4 x 4 grid of 256 px cells on a 1024 canvas. Regions in UV (v up), as
// [u0, v0, du, dv]. Canvas y runs down, so a cell (cx, cy, w, h) in cells maps to v0 = 1 - (cy + h) / 4.
// Each region is inset a little so mipmaps never borrow from a neighbour (the opaque trunk most of all).
const cell = (cx, cy, w, h, m = 0.014) => [cx / 4 + m, 1 - (cy + h) / 4 + m, w / 4 - 2 * m, h / 4 - 2 * m];
export const ATLAS = {
  frond: cell(0, 0, 2, 1),   // a date-palm frond, base at the left, tip at the right
  papyrus: cell(2, 0, 1, 2), // a clump of papyrus stems and umbels
  reeds: cell(3, 0, 1, 2),   // reeds with plumes
  trunk: cell(0, 1, 1, 3),   // palm trunk, the leaf bases in rows (opaque)
  cypress: cell(1, 1, 1, 2), // a cypress
  canopy: cell(1, 3, 2, 1),  // a broad crown of pine or olive
  crop: cell(2, 2, 1, 1),    // leeks, onions, young barley
  tamarisk: cell(3, 2, 1, 1), // feathery tamarisk or olive leaves
};

function paintAtlas() {
  const N = 1024, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.clearRect(0, 0, N, N);
  const r = rng(2611);
  const px = (reg) => ({ x: reg[0] * N, y: (1 - reg[1] - reg[3]) * N, w: reg[2] * N, h: reg[3] * N });
  const leaf = (x, y, len, ang, wid, col) => {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.4, -wid, len, 0); g.quadraticCurveTo(len * 0.4, wid, 0, 0);
    g.fillStyle = col; g.fill();
    g.strokeStyle = 'rgba(30,40,20,0.35)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(len, 0); g.stroke();
    g.restore();
  };
  // The frond: a rachis along the middle, stiff folded leaflets angled forward, shorter towards the tip.
  {
    const R = px(ATLAS.frond), cy = R.y + R.h / 2;
    for (let i = 0; i < 150; i++) {
      const t = i / 150, x = R.x + 20 + t * (R.w - 30);
      const len = (R.h * 0.44 - 6) * Math.pow(1 - t, 0.35) * (0.8 + r() * 0.25) * (t < 0.08 ? t / 0.08 : 1);
      const col = `rgb(${Math.round(78 + r() * 40)},${Math.round(100 + r() * 36)},${Math.round(52 + r() * 26)})`;
      for (const s of [-1, 1]) leaf(x, cy, len, s * (0.85 + r() * 0.35) - 0.0, 2.4 + r() * 1.4, col);
    }
    g.strokeStyle = '#8a8050'; g.lineWidth = 5; g.beginPath(); g.moveTo(R.x, cy); g.lineTo(R.x + R.w - 6, cy); g.stroke();
    g.strokeStyle = '#a8a070'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(R.x, cy - 1.5); g.lineTo(R.x + R.w - 6, cy - 1.5); g.stroke();
  }
  // Papyrus: tall triangular stems, each crowned with an umbel of fine green rays.
  {
    const R = px(ATLAS.papyrus);
    for (let k = 0; k < 9; k++) {
      const bx = R.x + R.w * (0.3 + r() * 0.4), top = R.y + 20 + r() * R.h * 0.35, tx = R.x + R.w * (0.15 + r() * 0.7);
      g.strokeStyle = `rgb(${60 + r() * 30 | 0},${100 + r() * 30 | 0},${40 + r() * 20 | 0})`; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(bx, R.y + R.h); g.quadraticCurveTo(bx, (top + R.y + R.h) / 2, tx, top); g.stroke();
      for (let i = 0; i < 70; i++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 2.9, l = 28 + r() * 34;
        const ex = tx + Math.cos(a) * l, ey = top + Math.sin(a) * l * 0.8 + l * 0.35;
        g.strokeStyle = `rgba(${110 + r() * 50 | 0},${150 + r() * 40 | 0},${60 + r() * 30 | 0},0.95)`; g.lineWidth = 1.1;
        g.beginPath(); g.moveTo(tx, top); g.quadraticCurveTo((tx + ex) / 2, Math.min(top, ey) - 8, ex, ey); g.stroke();
      }
    }
  }
  // Reeds: many thin blades, some with a soft plume.
  {
    const R = px(ATLAS.reeds);
    for (let k = 0; k < 60; k++) {
      const bx = R.x + R.w * (0.15 + r() * 0.7), top = R.y + 10 + r() * R.h * 0.6, lean = (r() - 0.5) * 60;
      g.strokeStyle = `rgb(${90 + r() * 50 | 0},${110 + r() * 40 | 0},${50 + r() * 20 | 0})`; g.lineWidth = 1.6 + r() * 1.6;
      g.beginPath(); g.moveTo(bx, R.y + R.h); g.quadraticCurveTo(bx + lean * 0.2, (top + R.y + R.h) / 2, bx + lean, top); g.stroke();
      if (r() < 0.35) { g.fillStyle = `rgba(${150 + r() * 40 | 0},${120 + r() * 30 | 0},${90 | 0},0.9)`; g.beginPath(); g.ellipse(bx + lean, top + 14, 5, 18, lean * 0.004, 0, 6.3); g.fill(); }
    }
  }
  // The trunk: rows of leaf bases like overlapping scales, grey-brown, fibrous between. Opaque.
  {
    const R = px(ATLAS.trunk);
    g.fillStyle = '#6a5a48'; g.fillRect(R.x - 9, R.y - 9, R.w + 18, R.h + 18);
    const rows = 18, cols = 5;
    for (let j = 0; j < rows; j++) for (let i = 0; i <= cols; i++) {
      const w = R.w / cols, h = R.h / rows, x = R.x + i * w + (j % 2) * w / 2 - w / 2, y = R.y + j * h;
      const v = 0.85 + r() * 0.3;
      g.fillStyle = `rgb(${118 * v | 0},${104 * v | 0},${86 * v | 0})`;
      g.beginPath(); g.moveTo(x, y + h * 1.1); g.lineTo(x + w / 2, y - h * 0.1); g.lineTo(x + w, y + h * 1.1); g.lineTo(x + w / 2, y + h * 0.75); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(40,30,20,0.3)'; g.lineWidth = 1.5; g.stroke();
      for (let f = 0; f < 6; f++) { g.strokeStyle = 'rgba(160,140,110,0.25)'; g.lineWidth = 0.8; const fx = x + r() * w, fy = y + r() * h; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + (r() - 0.5) * 6, fy + 8); g.stroke(); }
    }
  }
  // A cypress: a dense dark flame of foliage built from many small tufts.
  {
    const R = px(ATLAS.cypress), cx = R.x + R.w / 2;
    for (let i = 0; i < 900; i++) {
      const t = r(), y = R.y + 10 + t * (R.h - 30), half = (R.w * 0.36) * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5) * (t > 0.9 ? (1 - t) * 10 : 1) * (0.25 + 0.75 * Math.pow(t, 0.6));
      const x = cx + (r() - 0.5) * 2 * half, v = 0.6 + r() * 0.6;
      g.fillStyle = `rgb(${28 * v | 0},${52 * v | 0},${30 * v | 0})`;
      g.beginPath(); g.ellipse(x, y, 5 + r() * 6, 7 + r() * 8, r() * 3, 0, 6.3); g.fill();
    }
    g.fillStyle = '#2a2016'; g.fillRect(cx - 3, R.y + R.h - 26, 6, 18);
  }
  // A broad crown (stone pine or olive): clumps of foliage, darker underneath, a few branches showing.
  {
    const R = px(ATLAS.canopy);
    for (let i = 0; i < 1400; i++) {
      const a = r() * Math.PI, rr = Math.sqrt(r());
      const x = R.x + R.w / 2 + Math.cos(a) * rr * R.w * 0.46 * (r() < 0.5 ? 1 : -1), y = R.y + R.h * 0.55 - Math.sin(a) * rr * R.h * 0.45;
      const v = 0.55 + (R.y + R.h - y) / R.h * 0.5 + r() * 0.2;
      g.fillStyle = `rgb(${46 * v | 0},${66 * v | 0},${36 * v | 0})`;
      g.beginPath(); g.ellipse(x, y, 6 + r() * 8, 4 + r() * 6, 0, 0, 6.3); g.fill();
    }
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 5;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(R.x + R.w / 2, R.y + R.h); g.lineTo(R.x + R.w * (0.3 + k * 0.13), R.y + R.h * 0.6); g.stroke(); }
  }
  // Crops: tufts of upright leaves.
  {
    const R = px(ATLAS.crop);
    for (let k = 0; k < 120; k++) {
      const bx = R.x + R.w * (0.08 + r() * 0.84), top = R.y + R.h * (0.2 + r() * 0.5), lean = (r() - 0.5) * 30;
      g.strokeStyle = `rgb(${70 + r() * 40 | 0},${120 + r() * 40 | 0},${50 + r() * 20 | 0})`; g.lineWidth = 2 + r() * 2;
      g.beginPath(); g.moveTo(bx, R.y + R.h); g.quadraticCurveTo(bx, top + 20, bx + lean, top); g.stroke();
    }
  }
  // Tamarisk: fine feathery grey-green sprays.
  {
    const R = px(ATLAS.tamarisk);
    for (let i = 0; i < 2200; i++) {
      const x = R.x + R.w / 2 + (r() - 0.5) * R.w * 0.9 * Math.sqrt(r()), y = R.y + R.h * (0.1 + r() * 0.85);
      g.strokeStyle = `rgba(${90 + r() * 40 | 0},${110 + r() * 30 | 0},${80 + r() * 20 | 0},0.9)`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + 4 + r() * 6); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
let atlasTex = null;
/** Palm fronds, papyrus, reeds and trees, alpha-tested, lit, swaying where fx > 0. */
export function foliageMaterial() {
  const time = { value: 0 };
  if (HAS_DOM && !atlasTex) atlasTex = paintAtlas();
  const m = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.78, metalness: 0 });
  m.userData.time = time;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float fx; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float swF = fx * (sin(uTime * 1.1 + transformed.x * 0.35 + transformed.z * 0.21) * 0.6 + sin(uTime * 2.6 + transformed.x * 0.9 + transformed.y) * 0.25);
        transformed += vec3(swF * 0.12, -abs(swF) * 0.03, swF * 0.08);`);
  };
  m.customProgramCacheKey = () => 'room-foliage';
  if (atlasTex) m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlasTex, alphaTest: 0.42, side: THREE.DoubleSide });
  return m;
}

/**
 * Each surface's own average colour (sRGB), so a piece's colour can be given as the colour it should
 * look: the builder divides it by this. White (or no colour) leaves the surface as painted.
 */
export const SURFACE_BASE = {
  timber: 0x5c3e24, mud: 0xa4845a, stone: 0xbfa985, brick: 0x8a4a32, iron: 0x26302a, brass: 0xb48a46, plaster: 0xc9b997,
  flags: 0x7d7365, planks: 0x84603a, clay: 0xb2724a, reed: 0xb89a5e, rope: 0xa48c60, coal: 0x262420, earth: 0x8a6c4c, rock: 0xb4a486,
};

/**
 * A room's materials by key. Surface keys (mud, stone, timber, brick, iron, plaster, brass, flags,
 * planks, clay, reed, rope, coal, earth, rock) are the painted surfaces, coloured per piece;
 * 'metal' is the brass surface, coloured to copper, bronze, tin or lead. ember, flame, water,
 * foliage, glow are the special ones. tints: {key: hex} sets a surface's own colour.
 */
export function roomMaterials(keys, { tints = {}, water = {}, extra: own = {} } = {}) {
  const out = {};
  for (const k of keys) {
    if (k === 'ember') out[k] = emberMaterial();
    else if (k === 'flame') out[k] = flameMaterial();
    else if (k === 'water') out[k] = waterMaterial(water);
    else if (k === 'foliage') out[k] = foliageMaterial();
    else if (k === 'glow') out[k] = glowMaterial();
    else {
      const surf = k === 'metal' ? 'brass' : k;
      const extra = { vertexColors: true, ...(tints[k] !== undefined ? { color: tints[k] } : {}), ...(own[k] ?? {}) };
      out[k] = HAS_DOM ? surfaceMaterial(surf, extra, `room-${k}`) : new THREE.MeshStandardMaterial({ ...extra, roughness: 0.8, metalness: k === 'metal' ? 1 : 0 });
      out[k].userData.tile = TILE_M[surf] ?? 1;
      if (SURFACE_BASE[surf] !== undefined) out[k].userData.base = lin(SURFACE_BASE[surf]);
    }
  }
  return out;
}

// ── Geometry.
/**
 * A box w x h x d about its centre with UVs in metres / tile per face (any segment counts). With
 * `along`, each face's u runs along its longer side, so timber's grain runs up a post.
 */
export function boxGeo(w, h, d, tile = 1, segs = [1, 1, 1], along = false) {
  const g = new THREE.BoxGeometry(w, h, d, segs[0], segs[1], segs[2]);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const put = (i, u, v, du, dv) => (along && dv > du ? uv.setXY(i, v / tile, u / tile) : uv.setXY(i, u / tile, v / tile));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + w / 2, y = p.getY(i) + h / 2, z = p.getZ(i) + d / 2;
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    if (ax > 0.5) put(i, n.getX(i) > 0 ? d - z : z, y, d, h);
    else if (ay > 0.5) put(i, x, n.getY(i) > 0 ? d - z : z, w, d);
    else put(i, n.getZ(i) > 0 ? x : w - x, y, w, h);
  }
  return g;
}
/** A cylinder about its centre, UVs in metres round and along it. */
export function cylGeo(r0, r1, h, seg = 16, tile = 1, open = false, hseg = 1) {
  const g = new THREE.CylinderGeometry(r0, r1, h, seg, hseg, open);
  const uv = g.attributes.uv, circ = Math.PI * 2 * Math.max(r0, r1);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * circ) / tile, (uv.getY(i) * h) / tile);
  return g;
}
/** A lathe-turned shape from a profile [[r, y], ...] (bottom to top), UVs in metres round and along the profile. */
export function latheGeo(profile, seg = 20, tile = 1) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const g = new THREE.LatheGeometry(pts, seg);
  const run = [0];
  for (let j = 1; j < pts.length; j++) run.push(run[j - 1] + pts[j].distanceTo(pts[j - 1]));
  const rmax = Math.max(...profile.map((q) => q[0])), uv = g.attributes.uv, np = pts.length;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * Math.PI * 2 * rmax) / tile, run[i % np] / tile);
  return g;
}
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** A rough lump (a coal, a cobble, a lump of charcoal): an icosahedron pushed about, flat-faceted. */
export function lumpGeo(r, seed = 1, { detail = 0, sx = 1, sy = 0.8, sz = 1, rough = 0.3 } = {}) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (hash3(x * 9 + seed, y * 9, z * 9) - 0.5) * 2 * rough;
    p.setXYZ(i, x * k * sx, y * k * sy, z * k * sz);
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 2 + p.getZ(i), p.getY(i) * 2 + p.getZ(i) * 0.5);
  return g;
}
/** A heap (charcoal, coal, earth): a low lumpy mound rx x h x rz, UVs planar from above. */
export function heapGeo(rx, h, rz, seed = 1, tile = 1) {
  const g = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (hash3(Math.round(x * 6) + seed, Math.round(y * 6), Math.round(z * 6)) - 0.5) * 0.22 + Math.sin(x * 5 + seed) * Math.cos(z * 4) * 0.06;
    const yy = Math.pow(Math.max(0, y), 0.8);
    p.setXYZ(i, x * rx * k, yy * h * (0.9 + 0.2 * k), z * rz * k);
    uv.setXY(i, (x * rx * k) / tile, (z * rz * k) / tile);
  }
  g.computeVertexNormals();
  return g;
}
/** A flat coil of rope lying on the ground: `turns` rings spiralling in, `layers` high. */
export function ropeCoilGeo(rOut, thick = 0.035, turns = 6, layers = 2, tile = 0.12) {
  const pts = [], per = 24;
  for (let L = 0; L < layers; L++) for (let k = 0; k <= turns * per; k++) {
    const t = k / per, a = t * Math.PI * 2 * (L % 2 ? -1 : 1), rr = rOut - (t / turns) * (rOut * 0.55) - L * 0.01;
    pts.push(new THREE.Vector3(Math.cos(a) * rr, thick * (0.5 + L * 0.9), Math.sin(a) * rr));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, pts.length, thick / 2, 5, false);
  const uv = g.attributes.uv, len = curve.getLength();
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * len) / tile, (uv.getY(i) * Math.PI * thick) / tile);
  return g;
}
/** A tube along points (a rope, a pipe, a chain run), UVs in metres along it. */
export function tubeGeo(points, r, seg = 6, tile = 0.12, steps = null) {
  const curve = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)));
  const len = curve.getLength();
  const g = new THREE.TubeGeometry(curve, steps ?? Math.max(4, Math.ceil(len * 6)), r, seg, false);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * len) / tile, (uv.getY(i) * Math.PI * 2 * r) / tile);
  return g;
}
/** A shape (THREE.Shape) extruded `depth` up from y = 0, lying flat (shape x, y -> world x, -z). */
export function slabGeo(shape, depth, tile = 1, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + p.getY(i) * 0.3) / tile, (-p.getZ(i) + p.getY(i) * 0.7) / tile);
  return g;
}
/** Set an atlas region on a geometry whose UVs are 0..1. */
export function atlasUV(g, reg) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, reg[0] + uv.getX(i) * reg[2], reg[1] + uv.getY(i) * reg[3]);
  return g;
}
/** Give a geometry a per-vertex fx from its own position (fn(x, y, z) -> number). */
export function fxBy(g, fn) {
  const p = g.attributes.position, a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) a[i] = fn(p.getX(i), p.getY(i), p.getZ(i), i);
  g.setAttribute('fx', new THREE.BufferAttribute(a, 1));
  return g;
}

/**
 * A palm frond: a keeled strip `len` long, arching out and drooping, atlas-mapped, fx rising to the
 * tip for the wind. Base at the origin, pointing along +x.
 */
export function frondGeo(len, width, droop = 0.5, seed = 1) {
  const n = 9, pos = [], uv = [], fx = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = t * len, y = Math.sin(t * Math.PI * 0.5) * len * 0.22 - t * t * len * droop;
    const w = width * (t < 0.12 ? t / 0.12 : 1) * (1 - t * 0.35);
    const keel = -w * 0.25;
    for (const [s, v] of [[-1, 0], [0, 0.5], [1, 1]]) {
      pos.push(x, y + (s === 0 ? keel : 0) + Math.sin(seed + t * 3) * 0.02, s * w / 2);
      uv.push(t, v); fx.push(Math.pow(t, 1.4));
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
    const a = i * 3 + k, b = a + 1, c = a + 3, d = a + 4;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('fx', new THREE.Float32BufferAttribute(fx, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return atlasUV(g, ATLAS.frond);
}
/** Crossed upright quads (a clump of reeds or papyrus, a tree billboard) w x h, fx at the top for the wind. */
export function clumpGeo(w, h, reg, planes = 3, sway = 1) {
  const list = [];
  for (let k = 0; k < planes; k++) {
    const g = new THREE.PlaneGeometry(w, h, 1, 2);
    g.translate(0, h / 2, 0);
    g.rotateY((k / planes) * Math.PI);
    atlasUV(g, reg);
    fxBy(g, (x, y) => (y / h) ** 1.5 * sway);
    list.push(g.toNonIndexed());
  }
  const g = mergeGeometries(list, false);
  for (const q of list) q.dispose();
  return g;
}

// ── The builder: pieces gathered per material, each with its own colour and fx, merged into one
// mesh per material; repeats as InstancedMeshes.
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const KEEP = ['position', 'normal', 'uv', 'color', 'fx'];
/** A piece's colour as a vertex colour: a hex colour on a painted surface is divided by the surface's own. */
function asTint(color, base) {
  if (!base || typeof color !== 'number' || color === 0xffffff) return color;
  const c = lin(color);
  return [c[0] / base[0], c[1] / base[1], c[2] / base[2]];
}
function prep(geo, color, fx = 0, paint = null) {
  if (geo.index) { const f = geo.toNonIndexed(); geo.dispose(); geo = f; }
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.position.count;
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  const c = lin(color), col = new Float32Array(n * 3), p = geo.attributes.position;
  const own = color === undefined && geo.attributes.color?.itemSize === 3 ? geo.attributes.color : null;
  for (let i = 0; i < n && own; i++) { col[i * 3] = own.getX(i); col[i * 3 + 1] = own.getY(i); col[i * 3 + 2] = own.getZ(i); }
  for (let i = 0; i < n && !own; i++) {
    let k = c;
    if (paint) { const f = paint(p.getX(i), p.getY(i), p.getZ(i)); k = Array.isArray(f) ? [c[0] * f[0], c[1] * f[1], c[2] * f[2]] : [c[0] * f, c[1] * f, c[2] * f]; }
    col[i * 3] = k[0]; col[i * 3 + 1] = k[1]; col[i * 3 + 2] = k[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!geo.attributes.fx) geo.setAttribute('fx', new THREE.BufferAttribute(new Float32Array(n).fill(fx), 1));
  for (const k of Object.keys(geo.attributes)) if (!KEEP.includes(k)) geo.deleteAttribute(k);
  return geo;
}
const place = (at) => _m.compose(_p.set(at.x ?? 0, at.y ?? 0, at.z ?? 0), _q.setFromEuler(_e.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0, at.order ?? 'XYZ')), _s.set(at.sx ?? at.s ?? 1, at.sy ?? at.s ?? 1, at.sz ?? at.s ?? 1));

/**
 * Pi mode (render/pi.js): a material that one mesh draws plain and another draws instanced would
 * change its program every time the renderer goes from one to the other, every frame. The repeats
 * get a twin of their own, made once for a set of materials (same shaders, same shared uniforms,
 * dropped with the original).
 */
const TWINS = new WeakMap();
function twinOf(mats, key) {
  let t = TWINS.get(mats);
  if (!t) TWINS.set(mats, (t = new Map()));
  if (!t.has(key)) {
    const m = mats[key], c = m.clone();
    c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey;
    c.userData = m.userData; c.name = m.name;
    m.addEventListener('dispose', () => { c.dispose(); t.delete(key); });
    t.set(key, c);
  }
  return t.get(key);
}
/** createDresser(materials) -> { add, box, block, post, cyl, beam, rod, inst, build, tile(key) }. */
export function createDresser(mats) {
  const parts = new Map(), insts = [];
  const tile = (key) => mats[key]?.userData?.tile ?? TILE_M[key] ?? 1;
  const api = {
    mats, tile,
    /** Add a geometry, placed by at {x, y, z, rx, ry, rz, s|sx, sy, sz}. opt: {color, fx, paint(x, y, z) in world}. */
    add(key, geo, at = {}, opt = {}) {
      if (!mats[key]) throw new Error(`no material ${key}`);
      geo.applyMatrix4(place(at));
      geo = prep(geo, asTint(opt.color, mats[key].userData.base), opt.fx, opt.paint);
      if (!parts.has(key)) parts.set(key, []);
      parts.get(key).push(geo);
      return geo;
    },
    /** A box w x h x d standing with its bottom centre at (x, y, z). opt: {ry, rx, rz, color, segs, tile}. */
    box(key, w, h, d, x, y, z, opt = {}) {
      return api.add(key, boxGeo(w, h, d, opt.tile ?? tile(key), opt.segs, key === 'timber'), { x, y: y + h / 2, z, rx: opt.rx, ry: opt.ry, rz: opt.rz }, opt);
    },
    /** A box about its centre, at {x, y, z, rx, ry, rz}. */
    block(key, w, h, d, at, opt = {}) { return api.add(key, boxGeo(w, h, d, opt.tile ?? tile(key), opt.segs, key === 'timber'), at, opt); },
    /** An upright cylinder of radius r (r1 at the foot), standing at (x, y, z). */
    post(key, r, h, x, y, z, opt = {}) { return api.add(key, cylGeo(opt.top ?? r, r, h, opt.seg ?? 12, opt.tile ?? tile(key)), { x, y: y + h / 2, z, ry: opt.ry }, opt); },
    /** A cylinder about its centre, at {x, y, z, rx, ry, rz}. */
    cyl(key, r0, r1, h, at, opt = {}) { return api.add(key, cylGeo(r0, r1, h, opt.seg ?? 14, opt.tile ?? tile(key), opt.open), at, opt); },
    /** A squared timber w (across) x h (up) from point a to point b. */
    beam(key, a, b, w, h, opt = {}) {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
      const X = new THREE.Vector3(dx, dy, dz).normalize();
      let Z = new THREE.Vector3().crossVectors(X, new THREE.Vector3(0, 1, 0));
      if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1); else Z.normalize();
      const Y = new THREE.Vector3().crossVectors(Z, X);
      const g = boxGeo(len, h, w, opt.tile ?? tile(key), opt.segs);
      g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
      return api.add(key, g, {}, opt);
    },
    /** A round rod or pole of radius r from a to b (r1 at b if given). */
    rod(key, a, b, r, opt = {}) {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
      const g = cylGeo(opt.r1 ?? r, r, len, opt.seg ?? 8, opt.tile ?? tile(key));
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()));
      g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      return api.add(key, g, {}, opt);
    },
    /** Repeats: one geometry drawn at each of list [{x, y, z, rx, ry, rz, s, sx, sy, sz, color}], one draw call. */
    inst(key, geo, list, opt = {}) {
      if (!list.length) { geo.dispose(); return null; }
      geo = prep(geo, 0xffffff, opt.fx);
      insts.push({ key, geo, list, opt });
      return geo;
    },
    /** Merge into a Group: one mesh per material, one InstancedMesh per set of repeats. */
    build(name = 'dressing') {
      const group = new THREE.Group();
      group.name = name;
      for (const [key, list] of parts) {
        const geo = mergeGeometries(list, false);
        for (const g of list) g.dispose();
        geo.computeBoundingSphere(); geo.computeBoundingBox();
        const mesh = new THREE.Mesh(geo, mats[key]);
        mesh.name = key;
        decorate(mesh, key);
        group.add(mesh);
      }
      parts.clear();
      const c = new THREE.Color();
      for (const { key, geo, list, opt } of insts) {
        const mesh = new THREE.InstancedMesh(geo, pi() && !mats[key].isShaderMaterial ? twinOf(mats, key) : mats[key], list.length);
        list.forEach((at, i) => {
          mesh.setMatrixAt(i, place(at));
          const k = lin(asTint(at.color ?? 0xffffff, mats[key].userData.base), at.k ?? 1);
          mesh.setColorAt(i, c.setRGB(k[0], k[1], k[2]));
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere(); mesh.computeBoundingBox?.();
        mesh.name = `${key}-${opt.name ?? 'repeats'}`;
        decorate(mesh, key);
        group.add(mesh);
      }
      insts.length = 0;
      return group;
    },
  };
  function decorate(mesh, key) {
    const m = mats[key];
    if (m.isShaderMaterial || m.isMeshBasicMaterial) { mesh.userData.noShadow = true; mesh.frustumCulled = false; }
    if (key === 'flame') mesh.renderOrder = 4;
    if (m.userData.depth) mesh.customDepthMaterial = m.userData.depth;
    if (key === 'water') mesh.userData.noCast = true;
  }
  return api;
}

/** A dressing's result from its group and materials: {group, update(t), dispose(), drawCalls}. */
export function finish(group, mats, extra = {}) {
  const timed = Object.values(mats).filter((m) => m.userData.time);
  let drawCalls = 0;
  group.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) drawCalls++; });
  return {
    group, drawCalls, ...extra,
    update(t) { for (const m of timed) m.userData.time.value = t; extra.onUpdate?.(t); },
    dispose() {
      // The dressing's materials and any other its meshes carry (a sky dome's), and the textures
      // they own; the surface maps and the foliage atlas are shared and stay.
      const done = new Set(Object.values(mats));
      group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material ?? [])) if (!done.has(m)) { done.add(m); m.dispose(); } } });
      for (const m of Object.values(mats)) { m.userData.depth?.dispose(); for (const t of m.userData.own ?? []) t.dispose(); m.dispose(); }
    },
  };
}

// ── Keeping the play clear: where nothing may stand (used by the tests, and a guide when placing).
/**
 * Boxes no dressing may enter: each bench with a margin round it (up to 3 m, so the invention
 * being built there has room), the spawn, the walk from the doorway to the spawn, and the walk
 * from the spawn to each bench's working place (up to head height).
 * Each is {name, min: [x, y, z], max: [x, y, z]} or a corridor {name, a: [x, z], b: [x, z], r, h}.
 */
export function keepClear(room, { margin = 0.9, benchH = 3.0, walkR = 0.55, walkH = 2.1 } = {}) {
  const out = [];
  for (const b of room.benches) {
    const bx = benchBox(b);
    out.push({ name: `bench ${b.id}`, min: [bx.min.x - margin, 0.04, bx.min.z - margin], max: [bx.max.x + margin, benchH, bx.max.z + margin] });
  }
  const s = room.spawn;
  out.push({ name: 'spawn', min: [s.x - 1.4, 0.04, s.z - 1.4], max: [s.x + 1.4, 2.3, s.z + 1.4] });
  const d = room.portalBack;
  out.push({ name: 'doorway to spawn', a: [d.x, d.z - 0.3], b: [s.x, s.z], r: 1.0, h: walkH });
  for (const b of room.benches) { const p = standPoint(b); out.push({ name: `walk to ${b.id}`, a: [s.x, s.z], b: [p.x, p.z], r: walkR, h: walkH }); }
  return out;
}
/** Whether a point [x, y, z] is inside a keep-clear zone. */
export function inZone(z, x, y, w) {
  if (z.min) return x > z.min[0] && x < z.max[0] && y > z.min[1] && y < z.max[1] && w > z.min[2] && w < z.max[2];
  if (y < 0.04 || y > z.h) return false;
  const [ax, az] = z.a, [bx, bz] = z.b, dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (w - az) * dz) / L)) : 0;
  return (x - ax - t * dx) ** 2 + (w - az - t * dz) ** 2 < z.r * z.r;
}

/** Seeded random helper for placing things: r() 0..1, r.range(a, b), r.pick(list). */
export function chance(seed) {
  const r = rng(seed);
  r.range = (a, b) => a + (b - a) * r();
  r.pick = (list) => list[Math.floor(r() * list.length)];
  return r;
}

// ── Common props, used by more than one room.
/** A pot from a profile, in a material, with a colour. Returns the geometry added. */
export function pot(d, key, profile, at, opt = {}) {
  return d.add(key, latheGeo(profile, opt.seg ?? 18, d.tile(key)), at, opt);
}
/** Standard profiles (metres), base at y = 0. */
export const PROFILES = {
  // A tall storage jar with a rolled rim (Egypt, the Aegean).
  storeJar: (s = 1) => [[0.0, 0], [0.08, 0.0], [0.15, 0.06], [0.24, 0.22], [0.27, 0.36], [0.25, 0.5], [0.18, 0.6], [0.1, 0.66], [0.095, 0.7], [0.12, 0.72], [0.115, 0.745], [0.085, 0.74], [0.08, 0.7]].map(([r, y]) => [r * s, y * s]),
  // A round-bodied water jar.
  waterJar: (s = 1) => [[0, 0], [0.07, 0], [0.18, 0.08], [0.22, 0.2], [0.2, 0.32], [0.12, 0.4], [0.08, 0.44], [0.1, 0.48], [0.095, 0.5], [0.07, 0.48]].map(([r, y]) => [r * s, y * s]),
  // A Roman transport amphora (Dressel 1 / 2-4 family): spike foot, long body, neck.
  amphora: (s = 1) => [[0.0, 0], [0.025, 0.0], [0.03, 0.08], [0.05, 0.14], [0.13, 0.32], [0.155, 0.48], [0.15, 0.62], [0.12, 0.74], [0.07, 0.8], [0.06, 0.96], [0.075, 0.99], [0.07, 1.01], [0.05, 0.99]].map(([r, y]) => [r * s, y * s]),
  // A crucible: a thick-walled bowl, a little lip.
  crucible: (s = 1) => [[0, 0], [0.04, 0], [0.065, 0.03], [0.07, 0.08], [0.064, 0.085], [0.055, 0.03], [0.0, 0.025]].map(([r, y]) => [r * s, y * s]),
  // A shallow bowl.
  bowl: (s = 1) => [[0, 0], [0.06, 0], [0.12, 0.04], [0.15, 0.08], [0.14, 0.085], [0.11, 0.04], [0, 0.02]].map(([r, y]) => [r * s, y * s]),
  // A basket: straight-sided, flaring a little.
  basket: (s = 1) => [[0, 0], [0.2, 0], [0.22, 0.05], [0.25, 0.3], [0.26, 0.32], [0.24, 0.32], [0.22, 0.06], [0.0, 0.04]].map(([r, y]) => [r * s, y * s]),
};
/** A basket full of lumps (charcoal, coal): the basket, its heaped top, lumps for the repeats list. */
export function fullBasket(d, x, z, s, r, lumps, { key = 'reed', fill = 'earth', fillColor = 0x161210, lumpColor = 0x2a2420 } = {}) {
  pot(d, key, PROFILES.basket(s), { x, z, ry: r() * 6 }, { color: mixc2(0xc8b080, 0x9a8458, r()) });
  d.add(key, new THREE.TorusGeometry(0.255 * s, 0.018 * s, 6, 24), { x, y: 0.32 * s, z, rx: Math.PI / 2 }, { color: 0xa08a5a });
  d.add(fill, heapGeo(0.24 * s, 0.12 * s, 0.24 * s, x * 7 + z, 0.5), { x, y: 0.28 * s, z }, { color: fillColor });
  for (let i = 0; i < 9; i++) { const a = r() * 6.3, rr = Math.sqrt(r()) * 0.2 * s; lumps.push({ x: x + Math.cos(a) * rr, y: 0.3 * s + (0.2 * s - rr) * 0.5, z: z + Math.sin(a) * rr, rx: r() * 3, ry: r() * 3, s: 0.6 + r() * 0.7, color: lumpColor }); }
}
/** Mix two sRGB hex colours by u (as a hex). */
export function mixc2(a, b, u) {
  const A = new THREE.Color(a), B = new THREE.Color(b);
  return A.lerp(B, u).getHex();
}
/** Lumps heaped over a mound (for a heap's repeats list). */
export function heapLumps(list, x, z, rx, h, rz, n, r, color, { y = 0, s = 1 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, rr = Math.sqrt(r());
    const px = Math.cos(a) * rr, pz = Math.sin(a) * rr, top = Math.sqrt(Math.max(0, 1 - rr * rr)) ** 0.8;
    list.push({ x: x + px * rx, y: y + top * h * 0.95, z: z + pz * rz, rx: r() * 3, ry: r() * 3, rz: r() * 3, s: s * (0.6 + r() * 0.9), color });
  }
}
/**
 * Distant scenery coloured as the sun and haze would show it, for the unlit glow material:
 * albedo lit by the sun and sky, fading into the haze with distance from the room.
 */
export function farPaint(geo, { albedo, haze, sun, sky = 0.45, dir, k = 0.006, from = [0, 0], hazeK = 1.5, vary = null, flat = null }) {
  const p = geo.attributes.position, n = geo.attributes.normal, a = lin(albedo), h = lin(haze, hazeK), L = new THREE.Vector3(...dir).normalize().negate();
  const sk = lin(sun ?? 0xffffff);
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const lam = flat ?? Math.max(0, n.getX(i) * L.x + n.getY(i) * L.y + n.getZ(i) * L.z);
    const dist = Math.hypot(p.getX(i) - from[0], p.getZ(i) - from[1]);
    const f = 1 - Math.exp(-((dist * k) ** 2));
    const v = vary ? vary(p.getX(i), p.getY(i), p.getZ(i)) : 1;
    for (let c = 0; c < 3; c++) col[i * 3 + c] = (a[c] * v * (sky + 1.1 * lam * sk[c])) * (1 - f) + h[c] * f;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
/** A ridge of hills: a strip from x0 to x1 at depth z, its top a jagged profile (fn(x) -> height). */
export function ridgeGeo(x0, x1, z, base, heightAt, segs = 120, depth = 30, rows = [[0, 0.2], [0.55, -0.1], [1, -0.5], [0.7, -1]]) {
  const pos = [], idx = [], n = rows.length;
  for (let i = 0; i <= segs; i++) {
    const x = x0 + (x1 - x0) * (i / segs), h = heightAt(x);
    for (const [hf, zf] of rows) pos.push(x, base + h * hf, z + depth * zf);
  }
  for (let i = 0; i < segs; i++) for (let k = 0; k < n - 1; k++) {
    const a = i * n + k, b = a + 1, c = a + n, d = a + n + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** A date palm into the dresser: a slightly curving trunk of `h` metres, a crown of fronds, old fronds hanging. */
export function palm(d, x, z, h, r, { lean = 0.3, fronds = 18, y = 0, dates = false } = {}) {
  const la = r() * Math.PI * 2, segs = Math.max(3, Math.round(h / 2.4));
  const at = (t) => [x + Math.cos(la) * lean * h * t * t * 0.5, y + h * t, z + Math.sin(la) * lean * h * t * t * 0.5];
  for (let i = 0; i < segs; i++) {
    const a = at(i / segs), b = at((i + 1) / segs), rr = 0.2 - (i / segs) * 0.03;
    const g = new THREE.CylinderGeometry(rr * 0.97, rr, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 10, 1, true);
    atlasUV(g, ATLAS.trunk);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()));
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    d.add('foliage', g, {}, { color: lin(mixc2(0xe8dcc8, 0xc8b8a0, r()), 1.5) });
  }
  const top = at(1);
  // The crown: live fronds radiating up and out, then old brown ones hanging round the trunk.
  for (let i = 0; i < fronds; i++) {
    const yaw = (i / fronds) * Math.PI * 2 + r() * 0.3, tilt = 0.9 - (i % 3) * 0.32 + r() * 0.2;
    const g = frondGeo(2.6 + r() * 1.1, 0.95 + r() * 0.3, 0.32 + r() * 0.25, i + x);
    d.add('foliage', g, { x: top[0], y: top[1], z: top[2], rz: tilt - 0.3, ry: yaw, order: 'YZX' }, { color: mixc2(0xe8f0d8, 0xc8d4b0, r()) });
  }
  for (let i = 0; i < 6; i++) {
    const yaw = r() * Math.PI * 2;
    const g = frondGeo(2.0 + r() * 0.6, 0.7, 0.1, i);
    d.add('foliage', g, { x: top[0], y: top[1] - 0.2, z: top[2], rz: -1.25 - r() * 0.3, ry: yaw, order: 'YZX' }, { color: 0xa08058, fx: 0 });
  }
  if (dates) for (let i = 0; i < 3; i++) {
    const a = r() * 6.3;
    d.add('clay', lumpGeo(0.1, i + x, { sy: 1.6, rough: 0.45 }), { x: top[0] + Math.cos(a) * 0.28, y: top[1] - 0.3, z: top[2] + Math.sin(a) * 0.28 }, { color: 0x8a4a22 });
  }
  return top;
}

/**
 * Take parts of the plain shell away where the dressing builds its own: every triangle of the
 * shell's merged meshes (keys) lying wholly inside one of the boxes [[x0, y0, z0], [x1, y1, z1]] is
 * dropped. drop: shell mesh names to remove outright (the iron vices on benches older than vices).
 * hide: a test for other shell meshes to remove (the plain glowing coals the dressing replaces).
 */
export function carveShell(scene, roomId, { cuts = [], keys = null, drop = [], hide = null } = {}) {
  const shell = scene.getObjectByName(`shell-${roomId}`);
  const e = 0.003;
  const inside = (x, y, z) => cuts.some(([a, b]) => x > a[0] - e && x < b[0] + e && y > a[1] - e && y < b[1] + e && z > a[2] - e && z < b[2] + e);
  if (shell) for (const mesh of [...shell.children]) {
    if (!mesh.isMesh) continue;
    if (drop.includes(mesh.name)) { shell.remove(mesh); mesh.geometry.dispose(); continue; }
    if (!cuts.length || (keys && !keys.includes(mesh.name))) continue;
    let g = mesh.geometry;
    if (g.index) { const f = g.toNonIndexed(); g.dispose(); g = f; }
    const p = g.attributes.position, keep = [];
    for (let t = 0; t < p.count; t += 3) {
      let all = true;
      for (let k = 0; k < 3 && all; k++) all = inside(p.getX(t + k), p.getY(t + k), p.getZ(t + k));
      if (!all) keep.push(t);
    }
    if (keep.length * 3 === p.count) { mesh.geometry = g; continue; }
    const out = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const n = attr.itemSize, src = attr.array, dst = new src.constructor(keep.length * 3 * n);
      keep.forEach((t, j) => dst.set(src.subarray(t * n, (t + 3) * n), j * 3 * n));
      out.setAttribute(name, new THREE.BufferAttribute(dst, n));
    }
    out.computeBoundingSphere();
    g.dispose();
    mesh.geometry = out;
  }
  if (hide) scene.traverse((o) => { if (o.isMesh && hide(o)) o.visible = false; });
}

/** Palms far off as simple silhouettes (a trunk, a star of drooping fronds), for the glow material with farPaint. */
export function farPalmsGeo(list, { base = 0.18, tip = 0.1 } = {}) {
  const pos = [];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (const [x, y, z, h, seed] of list) {
    const lean = Math.sin(seed * 7.1) * 0.08 * h, top = [x + lean, y + h, z];
    // the trunk as a cross of two upright strips, each faced both ways, so it reads from every side
    // (one strip alone is edge-on, or culled as a back face, and the crown floats)
    const strip = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); tri(a, c, b); tri(a, d, c); };
    strip([x - base, y, z], [x + base, y, z], [top[0] + tip, top[1], z], [top[0] - tip, top[1], z]);
    strip([x, y, z - base], [x, y, z + base], [top[0], top[1], z + tip], [top[0], top[1], z - tip]);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + seed, L = h * (0.28 + 0.06 * Math.sin(seed + k)), dx = Math.cos(a), dz = Math.sin(a) * 0.5;
      const tip = [top[0] + dx * L, top[1] - L * (0.15 + 0.4 * Math.abs(Math.sin(a * 0.5 + seed))), top[2] + dz * L];
      const mid = [top[0] + dx * L * 0.5, top[1] + L * 0.12, top[2] + dz * L * 0.5];
      tri(top, [mid[0], mid[1] + L * 0.09, mid[2]], tip);
      tri(top, tip, [mid[0], mid[1] - L * 0.09, mid[2]]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
