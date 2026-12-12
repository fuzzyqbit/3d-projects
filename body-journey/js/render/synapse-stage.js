// The synapse stop's stage: the floor inside the tip of a sending neuron to walk about on, with glowing packets of neurotransmitter
// drifting about, a row of release sites in the membrane at the far edge, and, across the synaptic gap beyond them, the face of the next
// neuron with receptors that light as your packets arrive. The ship is parked at the edge. Drawn from a synapse field
// (journey/synapse-field.js). It sits far off from the ride (STAGE_Y up, like the other stages) and is on only while stepped out.
// Draw calls: the floor, the sites, the vesicle clutter, the receiving face, 6 packets, the ship, specks and sparks.
import * as THREE from 'three';
import { QUALITY } from './quality.js';
import { createRng, makeTissueTexture, createTissueMaterial, tickTissue, smooth, instanceOnWall, lathe } from './tissue.js';
import { createJellyMaterial } from './jelly.js';
import { createMotes } from './motes.js';
import { createParticles } from './particles.js';
import { STAGE_Y } from './stage.js';
import { createBuilder, createSynapseMaterial, createCellMaterial, instanceCells } from './neuro.js';

const FOG = 0x0a0626, FOG_DEN = 0.032;
const PROFILE = [[0, 0], [7, 0.02], [11, 0.04], [13, 0.5], [14.2, 1.4], [15.4, 2.6], [17, 3.4]];
const KIND_COLOUR = { glutamate: { c: 0xffe08a, rim: 0xffffff, glow: 0xffd060 }, gaba: { c: 0x8ae8ff, rim: 0xe0ffff, glow: 0x60d0ff }, dopamine: { c: 0xff9ad8, rim: 0xffd8f0, glow: 0xff70c8 } };
const FACE_Z = -19, FACE_R = 13;   // the receiving neuron's face: an ellipsoid beyond the release sites

function floorGeometry(segs) {
  const geo = new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  const pos = geo.attributes.position, n = pos.count, per = PROFILE.length;
  const col = new Float32Array(n * 3), uv = new Float32Array(n * 2), c = new THREE.Color(), a = new THREE.Color(0x5a3aa8), b = new THREE.Color(0xa86ad8);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z), j = i % per;
    pos.setY(i, pos.getY(i) + 0.05 * Math.sin(x * 0.7) * Math.sin(z * 0.6) * (1 - smooth(12, 22, r)));
    c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(x * 0.4 + z * 0.3));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    uv[i * 2] = Math.floor(i / per) / segs * 14; uv[i * 2 + 1] = PROFILE[j][0] * 0.3 + PROFILE[j][1] * 0.2;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const nm = geo.attributes.normal.array;
  for (let j = 0; j < per; j++) {
    const p = j * 3, q = (segs * per + j) * 3, x = nm[p] + nm[q], y = nm[p + 1] + nm[q + 1], zz = nm[p + 2] + nm[q + 2], l = Math.hypot(x, y, zz) || 1;
    nm[p] = nm[q] = x / l; nm[p + 1] = nm[q + 1] = y / l; nm[p + 2] = nm[q + 2] = zz / l;
  }
  const probe = 4 * per + 2;
  if (nm[probe * 3 + 1] < 0) {
    for (let i = 0; i < nm.length; i++) nm[i] = -nm[i];
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    geo.index.needsUpdate = true;
  }
  geo.computeBoundingSphere();
  return geo;
}

/** The receiving neuron's face as one merged mesh: a big dome with a receptor field. Group ids in aD: 1 the body, 2 receptors (lit by uGrow thresholds). */
function faceGeometry(rand, nRec) {
  const B = createBuilder(), body = [0.78, 0.4, 0.86], body2 = [0.5, 0.32, 0.8], rec = [1, 0.95, 0.78];
  B.ball([0, 3, FACE_Z], FACE_R, body, { seg: 28, kind: 0, d: 1, squash: [1.25, 0.9, 0.45], bump: 0.03, seed: 8, colEnd: body2 });
  for (let i = 0; i < nRec; i++) {
    const a = (i / nRec) * Math.PI * 2 * 3.1, rr = 1.5 + Math.sqrt((i + 0.5) / nRec) * 7.5;
    const x = Math.cos(a) * rr * 1.3, y = 3 + Math.sin(a) * rr * 0.8;
    const fx = x / (FACE_R * 1.25), fy = (y - 3) / (FACE_R * 0.9);
    const z = FACE_Z + FACE_R * 0.45 * Math.sqrt(Math.max(0.02, 1 - fx * fx - fy * fy));
    const th = 3 + (i + rand() * 0.6) / nRec * 0.95;
    B.tube([[x, y, z - 0.1], [x, y, z + 0.5], [x, y, z + 0.95]], [0.16, 0.12, 0.12], { sides: 4, col: rec, kind: th, d0: 2, flat: true });
    B.ball([x, y, z + 1.1], 0.34, rec, { seg: 6, kind: th, d: 2 });
  }
  return B.build();
}

/** buildSynapseStage(quality) -> {group, ship, update(time, dt, field), burst(x, z), reset(), dispose()} */
export function buildSynapseStage(quality = 'low', { packets = 6, sites = 4 } = {}) {
  const tier = typeof quality === 'string' ? quality : 'low', Q = QUALITY[tier];
  const rand = createRng(173);
  const group = new THREE.Group();
  group.position.set(0, STAGE_Y, 0);
  group.visible = false;
  const tex = makeTissueTexture(256, 173);
  const materials = [];

  const floorMat = createTissueMaterial({ tex, fancy: tier !== 'pi', fog: FOG, fogDen: FOG_DEN, rim: 0x9a8cff, glow: 0xc070ff, veinCol: 0x4a2a9a, glowK: 0.8, rimK: 0.55, bump: 0.14, lit: 0.55, gloss: 50, breath: 0.02, patchK: [2 / 14, 0.16] });
  const floor = new THREE.Mesh(floorGeometry({ high: 64, low: 48, pi: 36 }[tier]), floorMat);
  floor.frustumCulled = false;
  group.add(floor); materials.push(floorMat);

  // release sites: gold-rimmed funnels in the membrane (they light when a packet goes through)
  const siteMat = createTissueMaterial({ tex, fancy: tier !== 'pi', fog: FOG, fogDen: FOG_DEN, veins: 0, bump: 0.18, gloss: 90, spec: 0.9, rimK: 1.5, rim: 0xffe8b0, glowK: 1.4, glow: 0xffc060, breath: 0, lit: 0.7 });
  materials.push(siteMat);
  const siteSpots = Array.from({ length: sites }, () => ({ pos: [0, -9, 0], n: [0, 1, 0], scale: [1, 1, 1], spin: 0, colour: [0.7, 0.55, 0.3] }));
  const siteMesh = instanceOnWall(lathe([[1.15, 0], [1.1, 0.5], [0.9, 1.2], [0.78, 1.9], [0.98, 2.1], [0.9, 2.2], [0.5, 2.15], [0.001, 2.0]], 14), siteMat, siteSpots);
  group.add(siteMesh);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  let sitesPlaced = false;

  // clutter: vesicles stacked about the floor's rim, so the clearing looks lived in
  const cellMat = createCellMaterial({ fog: FOG, fogDen: FOG_DEN, rim: 0xd8a0ff, glow: 0xffd070, glowK: 0.5, sweep: 0, wiggle: 0, breath: 0.03, base: 0.3 });
  const cb = createBuilder();
  cb.ball([0, 0, 0], 0.7, [0.9, 0.8, 1], { seg: 10, kind: 0, bump: 0.05, seed: 3, colEnd: [0.7, 0.55, 1] });
  const clutterSpots = [];
  const nCl = Math.round({ high: 70, low: 46, pi: 24 }[tier]);
  for (let i = 0; i < nCl; i++) {
    const a = rand() * Math.PI * 2, r = 12.5 + rand() * 2.2, k = 0.8 + rand() * 1.5;
    clutterSpots.push({ pos: [Math.sin(a) * r, 0.5 + rand() * 0.9, Math.cos(a) * r], scale: k, colour: [0.9 + 0.1 * rand(), 0.8, 1], key: a });
  }
  for (const m of instanceCells(cb.build(), cellMat, clutterSpots, { chunks: 1 })) group.add(m);
  materials.push(cellMat);

  // the receiving neuron
  const faceMat = createSynapseMaterial({ fog: FOG, fogDen: FOG_DEN * 0.35, grow: 0.2, rim: 0xb8a0ff, sig: 0xffd070 });
  const face = new THREE.Mesh(faceGeometry(rand, { high: 40, low: 30, pi: 20 }[tier]), faceMat);
  face.frustumCulled = false;
  group.add(face); materials.push(faceMat);

  // specks of mist in the gap, and sparks
  const mSpots = [];
  for (let i = 0; i < Q.motes * 0.6; i++) mSpots.push({ pos: [(rand() - 0.5) * 30, 0.4 + rand() * 7, -9 - rand() * 6], dir: [0, 0.3, -1] });
  for (let i = 0; i < Q.motes * 0.4; i++) { const a = rand() * 6.283, r = Math.sqrt(rand()) * 18; mSpots.push({ pos: [Math.sin(a) * r, 0.4 + rand() * 12, Math.cos(a) * r], dir: [0, 1, 0] }); }
  const motes = createMotes({ spots: mSpots, size: 0.1, colour: 0xc8b8ff, flow: 0.3, cycle: 4, fogDen: FOG_DEN, seed: 71 });
  group.add(motes.points);
  const sparks = createParticles(90, { additive: true, soft: 1.5, maxPx: 90, rise: 0.6, drag: 1.2, alpha: (k) => k, color: (k, o) => { o[0] = 1; o[1] = 0.75 + 0.25 * k; o[2] = 0.45 + 0.35 * k; } });
  group.add(sparks.points);

  // packets of neurotransmitter
  const kinds = ['glutamate', 'gaba', 'dopamine'];
  const pGeo = new THREE.SphereGeometry(0.46, 20, 14); pGeo.deleteAttribute('uv');
  const pMats = [], pMeshes = [];
  for (let i = 0; i < packets; i++) {
    const k = KIND_COLOUR[kinds[i % 3]];
    const m = createJellyMaterial({ color: k.c, rim: k.rim, alpha: 0.85, wobble: 0.05, seed: i * 1.3, glowColor: k.glow, fog: FOG, fogDen: FOG_DEN });
    m.uniforms.uGlow.value = 0.35;
    const mesh = new THREE.Mesh(pGeo, m); mesh.frustumCulled = false; mesh.renderOrder = 3;
    group.add(mesh); pMats.push(m); pMeshes.push(mesh);
  }

  // the ship, parked behind where you step out
  const shipMat = createJellyMaterial({ color: 0xcfeaf0, rim: 0x9ff0ff, alpha: 1, wobble: 0, fog: FOG, fogDen: FOG_DEN });
  const hull = new THREE.CapsuleGeometry(0.7, 1.6, 6, 14); hull.rotateZ(Math.PI / 2); hull.deleteAttribute('uv');
  const ship = new THREE.Mesh(hull, shipMat); ship.position.set(0, 0.8, 10.7); ship.frustumCulled = false;
  const lampMat = createJellyMaterial({ color: 0xfff0b0, rim: 0xffffff, alpha: 1, wobble: 0, fog: FOG, fogDen: FOG_DEN });
  lampMat.uniforms.uGlow.value = 0.8;
  const lampGeo = new THREE.SphereGeometry(0.45, 12, 9); lampGeo.deleteAttribute('uv');
  const lamp = new THREE.Mesh(lampGeo, lampMat); lamp.position.set(0, 0.25, -0.35); ship.add(lamp);
  group.add(ship);

  const jelly = [...pMats, shipMat, lampMat];
  const flying = new Array(packets).fill(null);   // a sent packet's flight across the gap
  let lastDelivered = 0, flash = -9, grow = 0.2;
  const siteGlow = new Float32Array(sites);

  return {
    group, ship,
    burst(x, z, y = 1.2) {
      for (let i = 0; i < 18; i++) { const a = rand() * 6.283, s = 0.5 + rand() * 1.6; sparks.emit(x, y, z, Math.cos(a) * s, 0.6 + rand() * 1.4, Math.sin(a) * s, 0.3 + rand() * 0.2, 0.9 + rand() * 0.5, [1, 1, 1]); }
    },
    update(time, dt, field) {
      if (!sitesPlaced) { // the release sites stand where the field put them (its layout is chosen when the stop starts)
        field.sites.forEach((v, i) => { _m.compose(_p.set(v.x, 0, v.z), _q.identity(), _s.setScalar(1)); siteMesh.setMatrixAt(i, _m); siteMesh.setColorAt(i, _c.setRGB(0.75, 0.6, 0.32)); });
        siteMesh.instanceMatrix.needsUpdate = true; siteMesh.instanceColor.needsUpdate = true; sitesPlaced = true;
      }
      tickTissue(materials.filter((m) => m !== faceMat), time, undefined, Math.pow(0.5 + 0.5 * Math.sin(time * 5.6), 4));
      motes.update(time);
      for (const m of jelly) m.uniforms.uTime.value = time;
      // each delivery lights the receiving face a moment later, and a few more receptors stay lit
      if (field.delivered > lastDelivered) { lastDelivered = field.delivered; flash = time; }
      grow += (Math.min(1, 0.2 + field.delivered / 4 * 0.75 + (field.delivered >= 4 ? 0.05 : 0)) - grow) * (1 - Math.exp(-dt * 2));
      const since = time - flash, post = smooth(0.35, 0.55, since) * (1 - smooth(0.7, 1.8, since)), rec = smooth(0.4, 0.6, since) * (1 - smooth(0.9, 2.2, since));
      faceMat.uniforms.uGrow.value = grow;
      faceMat.uniforms.uFlash.value.set(0, post * 0.7, rec);
      faceMat.uniforms.uTime.value = time;
      field.sites.forEach((v, i) => { siteGlow[i] = Math.max(0, v.fired ? Math.max(siteGlow[i] - dt * 0.6, 0) : 0); });
      field.packets.forEach((n, i) => {
        const mesh = pMeshes[i]; if (!mesh) return;
        if (n.state === 'sent') {
          flying[i] ??= { t0: time, site: field.sites[n.site] };
          const f = flying[i], k = Math.min(1, (time - f.t0) / 1.4);
          mesh.visible = k < 1;
          if (k >= 1) { if (flying[i].burst !== true) { flying[i].burst = true; this.burst(f.site.x, f.site.z - 4.5, 1.6); } return; }
          // squeezes through the site and drifts across the gap toward the receptors
          mesh.position.set(f.site.x + Math.sin(k * 9) * 0.1, 1.2 + 0.6 * k, f.site.z - k * 6);
          mesh.scale.setScalar(0.6 * (1 - 0.5 * k));
          pMats[i].uniforms.uGlow.value = 0.9;
          return;
        }
        flying[i] = null;
        mesh.visible = true;
        const carried = n.state === 'carried';
        mesh.position.set(n.x, 0.7 + 0.08 * Math.sin(time * 2 + i), n.z);
        mesh.scale.setScalar(carried ? 0.42 : 1);
        pMats[i].uniforms.uGlow.value = carried ? 0.35 : 0.3 + 0.1 * Math.sin(time * 3 + i);
      });
      sparks.update(dt);
    },
    reset() { flying.fill(null); pMeshes.forEach((m) => { m.visible = true; }); sparks.clear(); sitesPlaced = false; lastDelivered = 0; flash = -9; grow = 0.2; faceMat.uniforms.uGrow.value = 0.2; },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      tex.dispose();
      group.removeFromParent();
    },
  };
}
