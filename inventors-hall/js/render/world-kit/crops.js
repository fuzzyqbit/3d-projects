// Field plants for any world: ripe barley and wheat, flax in flower, stubble after the reaping, dry
// tussock grass and young green growth, painted in code on one atlas and drawn as crossed quads
// (rooms/workshop-kit.js clumpGeo) that stir in the wind. Use cropMaterial() as a world's material
// (key 'crop') and CROP regions for clumpGeo:
//   mats.crop = cropMaterial();  wb.inst('crop', clumpGeo(1, 1, CROP.barley, 3, 1), list, {lod: 'mid'});
// In node (no canvas) the material is plain and the shapes are the same.
import * as THREE from 'three';
import { HAS_DOM } from '../rooms/workshop-kit.js';
import { rng } from '../paint.js';

// A 3 x 2 grid on a 1024 x 512 canvas; regions in UV (v up) as [u0, v0, du, dv], inset a little.
const cell = (cx, cy, m = 0.01) => [cx / 3 + m, 1 - (cy + 1) / 2 + m, 1 / 3 - 2 * m, 1 / 2 - 2 * m];
export const CROP = Object.freeze({
  barley: cell(0, 0), wheat: cell(1, 0), flax: cell(2, 0),
  stubble: cell(0, 1), grass: cell(1, 1), green: cell(2, 1),
});

function paint() {
  const W = 1024, H = 512, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const r = rng(4417);
  const box = (reg) => ({ x: reg[0] * W, y: (1 - reg[1] - reg[3]) * H, w: reg[2] * W, h: reg[3] * H });
  const rgb = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  const stalk = (x0, y0, x1, y1, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + (x1 - x0) * 0.2, (y0 + y1) / 2, x1, y1); g.stroke(); };
  // Ripe barley: golden stalks, nodding ears with long awns.
  const ears = (R, n, { gold, awns, nod, len }) => {
    for (let k = 0; k < n; k++) {
      const bx = R.x + R.w * (0.08 + r() * 0.84), top = R.y + R.h * (0.12 + r() * 0.3), lean = (r() - 0.5) * 40;
      const tx = bx + lean, col = rgb(gold[0], gold[1], r());
      stalk(bx, R.y + R.h, tx, top, 1.6 + r(), col);
      // the ear: a row of grains down a curve, the awns fanning off it
      const L = len * (0.8 + r() * 0.4), ang = -Math.PI / 2 + (nod + (r() - 0.5) * 0.5) * (lean > 0 ? 1 : -1);
      for (let i = 0; i < 9; i++) {
        const t = i / 9, ex = tx + Math.cos(ang) * L * t, ey = top + Math.sin(ang) * L * t + t * t * 8;
        g.fillStyle = rgb(gold[0], gold[1], 0.3 + r() * 0.5);
        g.beginPath(); g.ellipse(ex, ey, 3.2, 5.5, ang + Math.PI / 2, 0, 6.3); g.fill();
        if (awns) { g.strokeStyle = 'rgba(230,205,140,0.8)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + Math.cos(ang - 0.2) * 26, ey + Math.sin(ang - 0.2) * 26); g.stroke(); }
      }
    }
  };
  ears(box(CROP.barley), 90, { gold: [[190, 150, 70], [232, 196, 112]], awns: true, nod: 0.9, len: 34 });
  ears(box(CROP.wheat), 80, { gold: [[180, 140, 66], [226, 186, 104]], awns: false, nod: 0.25, len: 30 });
  // Flax: slim blue-green stems branching at the top into small sky-blue flowers.
  {
    const R = box(CROP.flax);
    for (let k = 0; k < 110; k++) {
      const bx = R.x + R.w * (0.06 + r() * 0.88), top = R.y + R.h * (0.15 + r() * 0.3), tx = bx + (r() - 0.5) * 24;
      stalk(bx, R.y + R.h, tx, top, 1.3, rgb([84, 120, 92], [120, 150, 110], r()));
      for (let f = 0; f < 3; f++) {
        const fx = tx + (r() - 0.5) * 18, fy = top + (r() - 0.5) * 14;
        stalk(tx, top + 10, fx, fy, 0.8, 'rgb(100,130,96)');
        if (r() < 0.6) { g.fillStyle = rgb([110, 150, 210], [150, 180, 230], r()); g.beginPath(); g.arc(fx, fy, 3.2 + r() * 1.5, 0, 6.3); g.fill(); }
      }
    }
  }
  // Stubble: short cut stalks, pale gold, a few fallen straws and green weeds between.
  {
    const R = box(CROP.stubble);
    for (let k = 0; k < 220; k++) {
      const bx = R.x + R.w * (0.04 + r() * 0.92), h = R.h * (0.18 + r() * 0.22), lean = (r() - 0.5) * 10;
      stalk(bx, R.y + R.h, bx + lean, R.y + R.h - h, 1.4 + r(), rgb([196, 160, 92], [236, 210, 150], r()));
    }
    for (let k = 0; k < 30; k++) { const x = R.x + r() * R.w, y = R.y + R.h * (0.75 + r() * 0.25); stalk(x, y, x + (r() - 0.5) * 50, y + (r() - 0.5) * 6, 1, 'rgba(220,196,140,0.9)'); }
  }
  // Dry tussock grass (halfa): long arching blades, straw and grey-green.
  {
    const R = box(CROP.grass);
    for (let k = 0; k < 150; k++) {
      const bx = R.x + R.w * (0.3 + r() * 0.4), a = -Math.PI / 2 + (r() - 0.5) * 2.4, L = R.h * (0.4 + r() * 0.55);
      const ex = bx + Math.cos(a) * L, ey = R.y + R.h + Math.sin(a) * L;
      g.strokeStyle = rgb([150, 150, 100], [210, 196, 140], r()); g.lineWidth = 1.2 + r();
      g.beginPath(); g.moveTo(bx, R.y + R.h); g.quadraticCurveTo(bx + Math.cos(a) * L * 0.5, ey - 10, ex, ey + L * 0.15); g.stroke();
    }
  }
  // Young green growth and weeds: broad soft leaves, fresh green.
  {
    const R = box(CROP.green);
    for (let k = 0; k < 120; k++) {
      const bx = R.x + R.w * (0.08 + r() * 0.84), top = R.y + R.h * (0.3 + r() * 0.45), lean = (r() - 0.5) * 40;
      g.strokeStyle = rgb([70, 120, 50], [130, 170, 80], r()); g.lineWidth = 2.5 + r() * 2.5;
      g.beginPath(); g.moveTo(bx, R.y + R.h); g.quadraticCurveTo(bx, top + 20, bx + lean, top); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

let tex = null;
/** The field plants' material: alpha-tested, two-sided, stirring where fx > 0 (as the room foliage does). */
export function cropMaterial() {
  const time = { value: 0 };
  if (HAS_DOM && !tex) tex = paint();
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85, metalness: 0 });
  m.userData.time = time;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float fx; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wpC = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpC = instanceMatrix * wpC;
        #endif
        wpC = modelMatrix * wpC;
        float gust = sin(uTime * 0.9 + wpC.x * 0.08 + wpC.z * 0.05) * 0.5 + 0.5;
        float swC = fx * (sin(uTime * 2.1 + wpC.x * 0.7 + wpC.z * 0.4) * 0.5 + gust * 0.7);
        transformed += vec3(swC * 0.09, -abs(swC) * 0.02, swC * 0.05);`);
  };
  m.customProgramCacheKey = () => 'world-crop';
  if (tex) m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.4, side: THREE.DoubleSide });
  return m;
}
