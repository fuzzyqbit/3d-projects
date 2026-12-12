// The painted faces of the background people: one square per face (core/people.js FACES), drawn with
// the 2-D canvas in the face's own coordinates (metres across, metres up from the eye line), so the
// eyes, brows, nostrils and lips land on the sculpted head's (render/world-kit/figure.js).
//
// Each face is painted as a portrait on a reference skin and then turned into a map the people shader
// applies to any skin: where alpha is 1 the colour multiplies the person's own skin (shadows, warmth,
// brows, lips, lines: stored halved, so it can lighten as well as darken); where alpha is 0 it is a
// colour of its own (the whites of the eyes, the irises, kohl).
import * as THREE from 'three';
import { FACES, FACE_COLS } from '../../core/people.js';
import { rng } from '../paint.js';
import { FACE_W, FACE_H, FACE_Y0 } from './figure.js';

const REF = [200, 160, 128];
const EYE_X = 0.031;
const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** A soft round patch of colour at (x, y), rx by ry. */
function blob(g, x, y, rx, ry, color, alpha, rot = 0) {
  g.save();
  g.translate(x, y); if (rot) g.rotate(rot); g.scale(rx, ry);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, rgba(color, alpha)); gr.addColorStop(0.55, rgba(color, alpha * 0.55)); gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
  g.restore();
}
function stroke(g, pts, color, alpha, w) {
  g.strokeStyle = rgba(color, alpha); g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  if (pts.length === 3) g.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
  else if (pts.length === 4) g.bezierCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1]);
  else for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
  g.stroke();
}
const blur = (g, mm) => { try { g.filter = mm > 0 ? `blur(${mm}px)` : 'none'; } catch { /* no filters here */ } };

/** One face, painted in metres about the middle of the eye line (y up). b: the portrait; o: what keeps its own colour. */
function paintFace(b, o, f, r, px) {
  const woman = f.sex === 'woman', old = f.age === 'old', young = f.age === 'young';
  const ageK = old ? 1 : young ? 0.15 : 0.5;
  const j = (a) => (r() - 0.5) * 2 * a; // a little of each face's own
  const eyeOpen = (woman ? 1.06 : 0.96) * (old ? 0.86 : 1) * (1 + j(0.07)), eyeTilt = (woman ? 0.0009 : 0.0003) + j(0.0005);
  const browLift = (woman ? 0.0018 : -0.0006) + j(0.001), browW = (woman ? 0.66 : 1.22) * (f.heavy ? 1.3 : 1) * (1 + j(0.15)) * (old ? 0.85 : 1);
  const lipFull = (woman ? 1.16 : 0.92) * (old ? 0.78 : 1) * (1 + j(0.1)), lipW = 1 + j(0.05);
  const lightHue = Math.floor(r() * 3); // one colour for both eyes
  // ── the portrait: warmth and shade over the reference skin
  blur(b, px * 2.2);
  blob(b, 0, 0.052, 0.055, 0.026, [214, 178, 146], 0.3);                       // the forehead, paler
  for (const s of [-1, 1]) {
    blob(b, s * 0.045, -0.03, 0.024, 0.02, [206, 120, 102], woman ? 0.3 : 0.2);  // the cheeks' colour
    blob(b, s * (EYE_X - 0.011), 0.007, 0.01, 0.009, [140, 96, 84], 0.42);        // the socket's inner corner
    blob(b, s * EYE_X, 0.0105, 0.017, 0.006, [150, 106, 90], 0.3);                // under the brow
    blob(b, s * EYE_X, -0.0085, 0.014, 0.0045, [160, 118, 112], 0.22 + 0.3 * ageK); // under the eye
    blob(b, s * 0.0105, -0.02, 0.0045, 0.02, [150, 108, 90], 0.25);               // the nose's sides
    blob(b, s * 0.0155, -0.045, 0.006, 0.006, [160, 110, 92], 0.3);               // round the wings
    blob(b, s * 0.066, -0.01, 0.014, 0.05, [150, 110, 92], 0.22);                 // the temples and jaw's sides
  }
  blob(b, 0, -0.033, 0.0085, 0.01, [214, 136, 116], 0.34);                      // the nose's tip, warm
  blob(b, 0, -0.012, 0.0042, 0.02, [226, 190, 160], 0.3);                       // the bridge, lit
  blob(b, 0, -0.0555, 0.011, 0.0034, [128, 84, 72], 0.5);                       // under the nose
  blob(b, 0, -0.0915, 0.016, 0.0042, [150, 104, 90], 0.42);                     // under the lower lip
  blob(b, 0, -0.108, 0.014, 0.01, [212, 160, 134], 0.26);                       // the chin
  if (!woman) {
    // the shadow of a shaven beard, heavier for some
    const k = f.stubble ? 0.5 : 0.2 + (old ? 0.08 : 0);
    blob(b, 0, -0.1, 0.06, 0.036, [120, 104, 98], k);
    for (const s of [-1, 1]) blob(b, s * 0.045, -0.075, 0.03, 0.04, [120, 104, 98], k * 0.8);
    blob(b, 0, -0.064, 0.026, 0.0075, [118, 100, 94], k * 1.1);
  }
  blur(b, px * 0.9);
  // lines of age: across the forehead, between the brows, from the nose to the mouth's corners, at the eyes
  if (ageK > 0.3) {
    for (const y of [0.04, 0.05, 0.0595]) stroke(b, [[-0.034, y + j(0.001)], [-0.01, y + 0.0014], [0.012, y - 0.001], [0.034, y + j(0.001)]], [150, 104, 88], 0.16 + 0.34 * (ageK - 0.3), 0.0007);
    for (const s of [-1, 1]) {
      stroke(b, [[s * 0.0165, -0.043], [s * 0.026, -0.058], [s * 0.0285, -0.079]], [140, 92, 80], 0.14 + 0.42 * (ageK - 0.3), 0.001);
      if (old) {
        for (const a of [-0.35, 0.0, 0.35]) stroke(b, [[s * (EYE_X + 0.0155), -0.0005], [s * (EYE_X + 0.0155 + 0.008 * Math.cos(a)), -0.0005 + 0.008 * Math.sin(a) - 0.0015]], [140, 96, 84], 0.42, 0.0006);
        stroke(b, [[s * 0.0245, -0.079], [s * 0.027, -0.09], [s * 0.025, -0.099]], [140, 92, 80], 0.36, 0.0009);
        stroke(b, [[s * 0.004, 0.012], [s * 0.0048, 0.02], [s * 0.004, 0.027]], [140, 96, 84], woman ? 0.2 : 0.4, 0.0008);
        blob(b, s * EYE_X, -0.012, 0.012, 0.0036, [150, 110, 108], 0.36);
      }
    }
  }
  // nostrils
  blur(b, px * 0.6);
  for (const s of [-1, 1]) blob(b, s * 0.0075, -0.0508, 0.0036, 0.002, [70, 36, 30], 0.92, s * -0.25);
  // ── the mouth: the upper lip darker, the lower fuller and lit, the line between them
  const my = -0.0748, hw = 0.0235 * lipW, up = 0.0072 * lipFull, dn = 0.0098 * lipFull;
  const lip = woman ? [176, 92, 86] : [168, 108, 96];
  blur(b, px * 0.7);
  b.fillStyle = rgba(lip, woman ? 0.82 : 0.6);
  b.beginPath(); b.moveTo(-hw, my + 0.0004);
  b.bezierCurveTo(-hw * 0.6, my + up * 0.75, -0.007, my + up * 1.08, -0.004, my + up);
  b.quadraticCurveTo(0, my + up * 0.78, 0.004, my + up);
  b.bezierCurveTo(0.007, my + up * 1.08, hw * 0.6, my + up * 0.75, hw, my + 0.0004);
  b.quadraticCurveTo(0, my - 0.0012, -hw, my + 0.0004); b.fill();
  b.fillStyle = rgba(woman ? [190, 104, 96] : [180, 118, 104], woman ? 0.8 : 0.55);
  b.beginPath(); b.moveTo(-hw * 0.94, my);
  b.bezierCurveTo(-hw * 0.6, my - dn * 0.95, hw * 0.6, my - dn * 0.95, hw * 0.94, my);
  b.quadraticCurveTo(0, my - 0.001, -hw * 0.94, my); b.fill();
  blob(b, 0, my - dn * 0.45, 0.009, 0.0026, [226, 160, 146], 0.4);
  blur(b, px * 0.45);
  stroke(b, [[-hw, my + 0.0005], [-hw * 0.4, my - 0.0006], [0, my + 0.0004], [hw * 0.4, my - 0.0006], [hw, my + 0.0005]], [92, 48, 44], 0.85, 0.0011);
  for (const s of [-1, 1]) blob(b, s * hw, my + 0.0002, 0.0026, 0.0022, [110, 66, 58], 0.5);
  // ── the brows: a soft bar of shade under many short hairs
  const browC = old ? [118, 104, 96] : [58, 40, 28];
  for (const s of [-1, 1]) {
    const at = (t) => { const x = 0.0105 + 0.0485 * t, y = 0.0172 + browLift + (0.0068 + browLift * 0.6) * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) - 0.0048 * Math.max(0, t - 0.7) / 0.3; return [s * x, y]; };
    blur(b, px * 1.1);
    for (let t = 0.02; t < 1; t += 0.045) { const p = at(t), h = (0.0027 - 0.0017 * t ** 1.2) * browW; blob(b, p[0], p[1], 0.0042, h, browC, 0.5 * browW); }
    blur(b, px * 0.3);
    for (let n = 0; n < 70 * browW; n++) {
      const t = r() ** 0.9, p = at(t), h = (0.0026 - 0.0018 * t) * browW, y0 = p[1] + (r() - 0.5) * 2 * h, len = 0.0026 + 0.002 * r(), a = (0.9 - 0.9 * t + j(0.2)) * (0.6 + 0.4 * t);
      stroke(b, [[p[0], y0], [p[0] + s * len * Math.cos(a), y0 + len * Math.sin(a) * (1 - t)]], browC, 0.55, 0.00055);
    }
  }
  // ── the eyes
  for (const s of [-1, 1]) {
    const cx = s * EYE_X, inX = cx - s * 0.0142, outX = cx + s * 0.0148, cy = 0.0002, inY = cy - 0.0013, outY = cy + eyeTilt * 2;
    const top = 0.006 * eyeOpen, bot = 0.0046 * eyeOpen;
    const almond = (g) => { g.beginPath(); g.moveTo(inX, inY); g.bezierCurveTo(cx - s * 0.007, cy + top * 1.25, cx + s * 0.006, cy + top * 1.3, outX, outY); g.bezierCurveTo(cx + s * 0.007, cy - bot * 1.2, cx - s * 0.006, cy - bot * 1.25, inX, inY); g.closePath(); };
    // the fold of the upper lid, and the lower lid's edge (in the portrait)
    blur(b, px * 0.5);
    stroke(b, [[inX + s * 0.002, cy + top * 0.95], [cx - s * 0.004, cy + top * 1.62 + 0.0008], [cx + s * 0.007, cy + top * 1.6 + 0.0008], [outX + s * 0.001, outY + 0.0022]], [112, 72, 60], 0.62, 0.0009);
    stroke(b, [[inX + s * 0.003, cy - bot * 0.9], [cx, cy - bot * 1.32], [outX - s * 0.001, outY - 0.0014]], [150, 100, 92], 0.4, 0.0007);
    // the white, the iris and the pupil (their own colours), inside the lids
    o.save(); blur(o, px * 0.28); almond(o); o.fillStyle = rgba([196, 186, 174], 1); o.fill(); o.clip();
    blur(o, 0);
    blob(o, inX, inY, 0.006, 0.006, [176, 132, 122], 0.75); blob(o, outX, outY, 0.006, 0.006, [150, 130, 122], 0.6);
    const ir = 0.0064, ix = cx + s * 0.0002, iy = cy + 0.0008;
    const dark = f.eyes !== 'light', hue = dark ? [[74, 46, 24], [38, 22, 12], [24, 14, 8]] : [[[104, 120, 132], [66, 82, 96], [36, 44, 54]], [[116, 116, 88], [82, 80, 54], [44, 40, 26]], [[118, 126, 128], [80, 88, 92], [40, 44, 48]]][lightHue];
    const gr = o.createRadialGradient(ix, iy, 0, ix, iy, ir);
    gr.addColorStop(0, rgba(hue[1])); gr.addColorStop(0.42, rgba(hue[0])); gr.addColorStop(0.8, rgba(hue[1])); gr.addColorStop(0.93, rgba(hue[2])); gr.addColorStop(1, rgba(hue[2], 0.0));
    o.fillStyle = gr; o.beginPath(); o.arc(ix, iy, ir, 0, Math.PI * 2); o.fill();
    o.fillStyle = rgba([10, 7, 6]); o.beginPath(); o.arc(ix, iy, 0.0023, 0, Math.PI * 2); o.fill();
    // the lid's shadow across the top of the eye, and a small light in it
    const sh = o.createLinearGradient(0, cy + top * 1.2, 0, cy - bot * 0.2);
    sh.addColorStop(0, rgba([30, 18, 14], 0.85)); sh.addColorStop(0.5, rgba([40, 26, 20], 0.36)); sh.addColorStop(1, rgba([40, 26, 20], 0));
    o.fillStyle = sh; o.fillRect(cx - 0.02, cy - 0.01, 0.04, 0.02);
    o.fillStyle = rgba([250, 248, 244], 0.9); o.beginPath(); o.arc(ix - 0.0017, iy + 0.0021, 0.00085, 0, Math.PI * 2); o.fill();
    o.restore();
    // the lashes along the upper lid; kohl round the whole eye, drawn out toward the temple
    blur(o, px * 0.3);
    const lash = f.kohl ? 0.0024 : woman ? 0.0012 : 0.00085;
    stroke(o, [[inX, inY + 0.0002], [cx - s * 0.007, cy + top * 1.27], [cx + s * 0.006, cy + top * 1.32], [outX + s * 0.0006, outY + 0.0003]], [26, 16, 12], f.kohl ? 0.96 : woman ? 0.9 : 0.74, lash);
    if (f.kohl) {
      stroke(o, [[inX - s * 0.001, inY - 0.0002], [cx - s * 0.006, cy - bot * 1.27], [cx + s * 0.007, cy - bot * 1.22], [outX, outY]], [26, 16, 12], 0.95, 0.0017);
      stroke(o, [[outX - s * 0.001, outY], [outX + s * 0.005, outY + 0.0006], [outX + s * 0.0105, outY + 0.0012]], [26, 16, 12], 0.95, 0.0021);
      stroke(b, [[s * 0.012, 0.0205 + browLift], [s * 0.04, 0.0262 + browLift * 1.6], [s * 0.066, 0.0188 + browLift]], [30, 20, 14], 0.5, 0.0019);
    } else stroke(o, [[inX + s * 0.004, cy - bot * 0.98], [cx, cy - bot * 1.26], [outX - s * 0.001, outY - 0.0006]], [70, 44, 38], woman ? 0.34 : 0.22, 0.00055);
  }
  blur(b, 0); blur(o, 0);
  // a little of the skin's own unevenness
  for (let n = 0; n < 160; n++) blob(b, (r() - 0.5) * 0.15, FACE_Y0 + 0.012 + r() * (FACE_H - 0.03), 0.0011 + r() * 0.002, 0.0011 + r() * 0.002, r() < 0.6 ? [176, 126, 104] : [214, 176, 148], 0.07 + 0.08 * ageK * r());
}

let cached = null;
/**
 * The atlas of painted faces: {texture, cols, rows} (one for the page; it is never freed). Made in the
 * browser; in node the canvas draws nothing and the map is blank.
 */
export function faceAtlas(quality = 'high') {
  if (cached) return cached;
  const N = quality === 'low' ? 128 : 256, cols = FACE_COLS, rows = Math.ceil(FACES.length / cols);
  if (typeof document === 'undefined') {
    // no canvas (node): a plain map that changes nothing
    const texture = new THREE.DataTexture(new Uint8Array([188, 188, 188, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.colorSpace = THREE.SRGBColorSpace; texture.needsUpdate = true;
    cached = { texture, cols, rows, portrait: null };
    return cached;
  }
  const mk = () => { const c = document.createElement('canvas'); c.width = cols * N; c.height = rows * N; return c; };
  const base = mk(), over = mk(), b = base.getContext('2d'), o = over.getContext('2d');
  b.fillStyle = rgba(REF); b.fillRect(0, 0, base.width, base.height);
  FACES.forEach((f, i) => {
    const cx = i % cols, cy = Math.floor(i / cols), r = rng(7001 + i * 131);
    for (const g of [b, o]) {
      g.save();
      g.beginPath(); g.rect(cx * N, cy * N, N, N); g.clip();
      // metres about the middle of the eye line, y up
      g.setTransform(N / FACE_W, 0, 0, -N / FACE_H, cx * N + N / 2, cy * N + ((FACE_Y0 + FACE_H) / FACE_H) * N);
    }
    paintFace(b, o, f, r, N / 256);
    b.restore(); o.restore();
  });
  // the portrait as a multiplier of any skin (halved), the eyes and kohl as their own colours
  const W = base.width, Hh = base.height;
  const B = b.getImageData(0, 0, W, Hh), O = o.getImageData(0, 0, W, Hh), out = b.createImageData(W, Hh);
  const ref = REF.map((v) => toLin(v / 255));
  for (let p = 0; p < W * Hh * 4; p += 4) {
    const a = O.data[p + 3] / 255;
    for (let c = 0; c < 3; c++) {
      const tint = Math.min(1, toLin(B.data[p + c] / 255) / ref[c] / 2);
      out.data[p + c] = Math.round((toSrgb(tint) * (1 - a) + (O.data[p + c] / 255) * a) * 255);
    }
    out.data[p + 3] = Math.round((1 - a) * 255);
  }
  // (not back through a canvas: a canvas keeps its colours multiplied by their alpha, which would lose the eyes')
  const data = new Uint8Array(W * Hh * 4);
  for (let y = 0; y < Hh; y++) data.set(out.data.subarray((Hh - 1 - y) * W * 4, (Hh - y) * W * 4), y * W * 4); // the bottom row first
  const texture = new THREE.DataTexture(data, W, Hh, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.name = 'people-faces';
  texture.needsUpdate = true;
  cached = { texture, cols, rows, portrait: base };
  return cached;
}
