// The shelves of the period's substances: a tall oak rack behind the bench, with a glass jar or
// bottle for each, its contents showing through the glass in the lab data's colour, and a paper
// label in the period's own name (oil of vitriol, spelter, fixed air) with today's name beneath.
// Three kinds of vessel (a wide jar for solids, a narrow bottle for liquids, a stoppered jar for
// airs), each drawn as a few instanced meshes, so forty jars cost about fifteen draw calls.
import * as THREE from 'three';
import { glassMaterial, ORDER, woodDark, woodBox, cork, packStatic } from './glass.js';

const KINDS = {
  solid: { r: 0.034, h: 0.085, neck: 0.026, neckH: 0.012 },
  liquid: { r: 0.03, h: 0.1, neck: 0.011, neckH: 0.035 },
  gas: { r: 0.032, h: 0.13, neck: 0.016, neckH: 0.01 },
};
const ATLAS = { cols: 8, rows: 8, w: 1024, h: 512 };
const HIDDEN = new THREE.Vector3(0, -50, 0);

function bottleGeometry(k) {
  const pts = [[0.0001, 0], [k.r * 0.92, 0], [k.r, 0.006], [k.r, k.h], [k.neck + 0.004, k.h + 0.012], [k.neck, k.h + 0.016], [k.neck, k.h + 0.016 + k.neckH], [k.neck + 0.002, k.h + 0.018 + k.neckH]];
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 28);
  g.computeVertexNormals();
  return g;
}

function labelAtlas(items) {
  const c = document.createElement('canvas');
  c.width = ATLAS.w; c.height = ATLAS.h;
  const g = c.getContext('2d');
  const cw = ATLAS.w / ATLAS.cols, ch = ATLAS.h / ATLAS.rows;
  items.forEach((it, i) => {
    const x = (i % ATLAS.cols) * cw, y = Math.floor(i / ATLAS.cols) * ch;
    g.fillStyle = '#e6d8b8'; g.fillRect(x, y, cw, ch);
    // Foxing and a ruled border, as on old apothecary labels.
    for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(140,100,50,${0.04 + Math.random() * 0.05})`; g.beginPath(); g.arc(x + Math.random() * cw, y + Math.random() * ch, 3 + Math.random() * 9, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(70,40,20,0.7)'; g.lineWidth = 1.5; g.strokeRect(x + 4, y + 4, cw - 8, ch - 8);
    g.fillStyle = '#26170a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const big = it.label;
    let size = 21;
    g.font = `italic ${size}px Georgia, serif`;
    while (g.measureText(big).width > cw - 14 && size > 11) { size--; g.font = `italic ${size}px Georgia, serif`; }
    g.fillText(big, x + cw / 2, y + ch * (it.sub ? 0.42 : 0.52));
    if (it.sub) { g.font = '12px Georgia, serif'; g.fillStyle = 'rgba(38,23,10,0.75)'; g.fillText(it.sub, x + cw / 2, y + ch * 0.74); }
    // A hazard (the substance's own warning, shown in full when the jar is pointed at): a red rule
    // inside the border and a red mark in the corner, as poisons were labelled.
    if (it.hazard) {
      g.strokeStyle = 'rgba(150,28,14,0.85)'; g.lineWidth = 2.5; g.strokeRect(x + 8, y + 8, cw - 16, ch - 16);
      g.fillStyle = '#9a1c0e'; g.font = 'bold 15px Georgia, serif'; g.fillText('⚠', x + cw - 17, y + 18);
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function labelMaterial(atlas) {
  const m = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.92 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_INSTANCING
          vMapUv = vec2((uv.x + aCell.x) / ${ATLAS.cols.toFixed(1)}, 1.0 - (aCell.y + 1.0 - uv.y) / ${ATLAS.rows.toFixed(1)});
        #endif`);
  };
  m.customProgramCacheKey = () => 'lab-label';
  return m;
}

/**
 * createShelves(items, {width}) -> {group, slotOf(id) (local position of the jar's base), pickId(hit),
 * setOut(id, out), proxy(id) (a free-standing copy to carry), pickables, dispose()}.
 * items: [{id, label, sub, state: 'solid'|'liquid'|'gas', colour, clear, hazard?}].
 */
export function createShelves(items, { width = 2.4, levels = [1.12, 1.42, 1.72, 2.02], depth = 0.24 } = {}) {
  const group = new THREE.Group();
  group.name = 'shelves';
  // The rack.
  const wood = woodDark();
  const H = levels.at(-1) + 0.3;
  const rack = [woodBox(wood, 0.035, H, depth, -width / 2, 0, 0), woodBox(wood, 0.035, H, depth, width / 2, 0, 0)];
  rack.push(woodBox(wood, width + 0.035, 0.02, depth, 0, H - 0.02, 0));
  rack.push(woodBox(wood, width, H, 0.012, 0, 0, -depth / 2));
  for (const y of levels) {
    rack.push(woodBox(wood, width, 0.022, depth, 0, y - 0.022, 0));
    // A rail along the front to keep the jars from sliding off.
    rack.push(woodBox(wood, width, 0.012, 0.01, 0, y + 0.02, depth / 2 - 0.006));
  }
  group.add(...packStatic(rack));
  // Place the jars, filling each shelf from the left.
  const per = Math.ceil(items.length / levels.length);
  const slots = new Map();
  items.forEach((it, i) => {
    const level = Math.floor(i / per), k = i % per, n = Math.min(per, items.length - level * per);
    const gap = Math.min(0.2, (width - 0.16) / Math.max(1, n));
    slots.set(it.id, { item: it, index: i, pos: new THREE.Vector3(-((n - 1) * gap) / 2 + k * gap, levels[level], 0.01) });
  });
  const atlas = labelAtlas(items);
  const labelMat = labelMaterial(atlas);
  const glassBack = glassMaterial({ side: THREE.BackSide, edge: 0.65, base: 0.05 }), glassFront = glassMaterial({ side: THREE.FrontSide, edge: 0.65, base: 0.05 });
  const fillSolid = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const fillLiquid = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false });
  const fillGas = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false });
  const meshes = [];
  const parts = {};
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  for (const [state, k] of Object.entries(KINDS)) {
    const list = items.filter(it => it.state === state);
    if (!list.length) continue;
    const bottle = bottleGeometry(k);
    const fillFrac = state === 'solid' ? 0.6 : state === 'liquid' ? 0.72 : 0.95;
    const fill = new THREE.CylinderGeometry(k.r - 0.002, k.r - 0.002, k.h * fillFrac, 24).translate(0, 0.004 + (k.h * fillFrac) / 2, 0);
    const stopper = new THREE.CylinderGeometry(k.neck + 0.002, k.neck - 0.001, 0.02, 14).translate(0, k.h + 0.016 + k.neckH + 0.006, 0);
    const label = new THREE.PlaneGeometry(k.r * 1.5, k.r * 0.95).translate(0, k.h * 0.48, k.r + 0.0012);
    label.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2));
    const mk = (geo, mat, order) => { const m = new THREE.InstancedMesh(geo, mat, list.length); m.renderOrder = order ?? 0; m.userData.noShadow = order != null; m.userData.state = state; group.add(m); meshes.push(m); return m; };
    const back = mk(bottle, glassBack, ORDER.back);
    const fillM = mk(fill, state === 'solid' ? fillSolid : state === 'liquid' ? fillLiquid : fillGas, state === 'solid' ? undefined : ORDER.liquid);
    const front = mk(bottle, glassFront, ORDER.front);
    const stop = mk(stopper, cork());
    const lab = mk(label, labelMat);
    const col = new THREE.Color();
    list.forEach((it, j) => {
      const slot = slots.get(it.id);
      slot.state = state; slot.j = j;
      m4.compose(slot.pos, q.identity(), s.set(1, 1, 1));
      for (const m of [back, fillM, front, stop, lab]) m.setMatrixAt(j, m4);
      col.set(it.colour ?? (state === 'gas' ? 0xeef4f6 : 0xd8d4cc));
      fillM.setColorAt(j, col);
      // A clear air shows nothing through the glass.
      slot.noFill = state === 'gas' && (it.clear || !it.colour);
      if (slot.noFill) { m4.compose(HIDDEN, q.identity(), s.setScalar(1e-4)); fillM.setMatrixAt(j, m4); }
      const i = slot.index;
      label.attributes.aCell.setXY(j, i % ATLAS.cols, Math.floor(i / ATLAS.cols));
    });
    fillM.instanceColor.needsUpdate = true;
    parts[state] = { back, fillM, front, stop, lab, bottle, fill, stopper, label, k };
  }
  const pickables = meshes;
  return {
    group, pickables, slots,
    slotOf(id) { return slots.get(id)?.pos.clone() ?? null; },
    /** The substance a ray hit belongs to. */
    pickId(hit) {
      const st = hit?.object?.userData?.state;
      if (!st || hit.instanceId == null) return null;
      for (const [id, s0] of slots) if (s0.state === st && s0.j === hit.instanceId) return id;
      return null;
    },
    /** Take a jar off its shelf (hide it there) or put it back. */
    setOut(id, out) {
      const slot = slots.get(id); if (!slot) return;
      const p = parts[slot.state];
      // Hidden: tiny and far below (a zero scale would make the ray test divide by zero and hit everything).
      m4.compose(out ? HIDDEN : slot.pos, q.identity(), s.setScalar(out ? 1e-4 : 1));
      for (const m of [p.back, p.fillM, p.front, p.stop, p.lab]) { m.setMatrixAt(slot.j, m4); m.instanceMatrix.needsUpdate = true; }
      if (slot.noFill) { m4.compose(HIDDEN, q.identity(), s.setScalar(1e-4)); p.fillM.setMatrixAt(slot.j, m4); }
    },
    /** A jar to carry, the same as the one on the shelf. */
    proxy(id) {
      const slot = slots.get(id); if (!slot) return null;
      const p = parts[slot.state];
      const g = new THREE.Group();
      const back = new THREE.Mesh(p.bottle, glassBack), front = new THREE.Mesh(p.bottle, glassFront);
      back.renderOrder = ORDER.back; front.renderOrder = ORDER.front;
      const fm = p.fillM.material.clone();
      const c = new THREE.Color(); p.fillM.getColorAt(slot.j, c); fm.color.copy(c);
      if (slot.noFill) fm.opacity = 0;
      const fill = new THREE.Mesh(p.fill, fm); fill.renderOrder = slot.state === 'solid' ? 0 : ORDER.liquid;
      const stop = new THREE.Mesh(p.stopper, cork());
      const lm = new THREE.MeshStandardMaterial({ map: atlas.clone(), roughness: 0.92 });
      lm.map.repeat.set(1 / ATLAS.cols, 1 / ATLAS.rows);
      lm.map.offset.set((slot.index % ATLAS.cols) / ATLAS.cols, 1 - (Math.floor(slot.index / ATLAS.cols) + 1) / ATLAS.rows);
      lm.map.needsUpdate = true;
      const lab = new THREE.Mesh(p.label, lm);
      g.add(back, fill, front, stop, lab);
      g.userData.dispose = () => { fm.dispose(); lm.map.dispose(); lm.dispose(); };
      g.userData.kind = p.k;
      g.userData.state = slot.state;
      return g;
    },
    dispose() {
      for (const p of Object.values(parts)) { p.bottle.dispose(); p.fill.dispose(); p.stopper.dispose(); p.label.dispose(); }
      for (const m of meshes) m.dispose();
      atlas.dispose(); labelMat.dispose(); glassBack.dispose(); glassFront.dispose(); fillSolid.dispose(); fillLiquid.dispose(); fillGas.dispose();
    },
  };
}
