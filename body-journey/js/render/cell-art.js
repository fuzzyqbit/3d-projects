// The white blood cell you play: a translucent, glowing blob with a purple lobed nucleus and golden granules inside. Jelly
// shader (fresnel rim, glows, no lights). It squashes and stretches so you can see what it is doing:
//   - moving: leans and stretches along its path; bobs on the acid,
//   - dash: a long streak of stretch, with two fading ghosts left where it started,
//   - slam: winds up flat and low (the glow builds), then bounces up as the shock ring goes out,
//   - engulf: puts out a pseudopod (an arm of cell) toward the germ and pulls it in, swelling,
//   - hurt: flickers red; heal: flashes bright.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createJellyMaterial } from './jelly.js';
import { stepYaw } from '../defenders/camera.js';

const R = 0.72;
export const CELL_Y = 0.8;
const ease = (x) => x * x * (3 - 2 * x);

export function createCellArt({ fog = 0x3a0c10, fogDen = 0.024 } = {}) {
  const group = new THREE.Group(); // positioned and turned: its +z is the way the cell faces
  const mats = [];
  const jelly = (opts) => { const m = createJellyMaterial({ fog, fogDen, ...opts }); mats.push(m); return m; };

  const bodyGeo = new THREE.SphereGeometry(R, 30, 22); bodyGeo.deleteAttribute('uv');
  const bodyMat = jelly({ color: 0xcfe6ff, rim: 0xbfeaff, alpha: 0.42, wobble: 0.04, seed: 1.3, glowColor: 0xfff0b0 });
  const body = new THREE.Mesh(bodyGeo, bodyMat); body.renderOrder = 6; body.frustumCulled = false;
  group.add(body);

  // inside: the lobed nucleus and a scatter of granules
  const lobe = (r, x, y, z, seg = 12) => { const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)); g.translate(x, y, z); g.deleteAttribute('uv'); return g; };
  const nucGeo = mergeGeometries([lobe(0.23, 0.0, 0.02, 0.14), lobe(0.2, 0.22, -0.02, 0.02), lobe(0.19, -0.2, 0.0, 0.0), lobe(0.16, 0.0, 0.04, -0.2)]);
  const nuc = new THREE.Mesh(nucGeo, jelly({ color: 0x7a56c8, rim: 0xb894ff, alpha: 1, wobble: 0.025, seed: 2.1 }));
  nuc.renderOrder = 5; nuc.frustumCulled = false;
  group.add(nuc);
  const grains = [];
  for (let i = 0; i < 14; i++) {
    const a = i * 2.399, y = ((i * 0.37) % 1) * 0.8 - 0.4, rr = 0.3 + 0.15 * ((i * 0.61) % 1);
    grains.push(lobe(0.04 + 0.015 * (i % 3), Math.cos(a) * rr, y, Math.sin(a) * rr, 6));
  }
  const gran = new THREE.Mesh(mergeGeometries(grains), jelly({ color: 0xffe08a, rim: 0xfff4c0, alpha: 1, wobble: 0.01, seed: 3, glowColor: 0xffd060 }));
  gran.material.uniforms.uGlow.value = 0.35;
  gran.renderOrder = 5; gran.frustumCulled = false;
  group.add(gran);

  // the pseudopod: a soft arm from the cell toward its prey, along +z
  const armGeo = new THREE.SphereGeometry(0.34, 16, 12); armGeo.deleteAttribute('uv');
  const arm = new THREE.Mesh(armGeo, jelly({ color: 0xcfe6ff, rim: 0xcfeeff, alpha: 0.5, wobble: 0.05, seed: 5, glowColor: 0xfff0b0 }));
  arm.renderOrder = 6; arm.frustumCulled = false; arm.visible = false;
  group.add(arm);

  // afterimages for a dash
  const ghosts = [0, 1].map((k) => {
    const m = jelly({ color: 0xcfe6ff, rim: 0xcfeeff, alpha: 0.3, wobble: 0.02, seed: 7 + k });
    const mesh = new THREE.Mesh(bodyGeo, m); mesh.renderOrder = 6; mesh.frustumCulled = false; mesh.visible = false;
    return { mesh, m, t: 9, dur: 0.32 };
  });

  const st = { yaw: 0, ox: 0, oz: 0, speed: 0, dashT: 9, dashDirX: 0, dashDirZ: 1, slamT: 9, hurtT: 9, healT: 9, hasPos: false, sx: 0, sz: 0 };
  const glowCol = new THREE.Color(), tmp = new THREE.Color();
  const _q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);

  return {
    group, ghosts, radius: R,
    addGhosts(parent) { for (const g of ghosts) parent.add(g.mesh); },
    /** The cell dashed from (x0, z0) to (x1, z1). */
    dash(x0, z0, x1, z1) {
      const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz) || 1;
      st.dashT = 0; st.dashDirX = dx / d; st.dashDirZ = dz / d;
      ghosts.forEach((g, i) => { g.t = 0; g.mesh.position.set(x0 + dx * (0.2 + 0.25 * i), CELL_Y, z0 + dz * (0.2 + 0.25 * i)); g.mesh.visible = true; });
    },
    slamBounce() { st.slamT = 0; },
    hurt() { st.hurtT = 0; },
    heal() { st.healT = 0; },
    /**
     * Pose the cell. player: the combat core's player; face {x, z}: where it points (movement or aim); time, dt; prey: the germ being
     * eaten ({pos}, with progress k 0..1) or null.
     */
    update({ player, face, time, dt, prey = null, preyK = 0 }) {
      const px = player.pos.x, pz = player.pos.z;
      if (!st.hasPos) { st.sx = px; st.sz = pz; st.hasPos = true; }
      const vx = (px - st.sx) / Math.max(dt, 1e-3), vz = (pz - st.sz) / Math.max(dt, 1e-3);
      st.sx = px; st.sz = pz;
      const sp = Math.min(12, Math.hypot(vx, vz));
      st.speed += (Math.min(1, sp / 6) - st.speed) * (1 - Math.exp(-dt * 10));
      st.dashT += dt; st.slamT += dt; st.hurtT += dt; st.healT += dt;
      if (face && (face.x || face.z)) st.yaw = stepYaw(st.yaw, Math.atan2(face.x, face.z), dt, 14);

      // squash and stretch: sx/sz across, sy up; "along" is the facing direction (local z)
      let along = 1 + 0.12 * st.speed, across = 1 - 0.05 * st.speed, up = 1 - 0.05 * st.speed;
      const bob = 0.04 * Math.sin(time * 2.4), br = 1 + 0.025 * Math.sin(time * 5.1);
      let glow = 0, gcol = 0xfff0b0;
      if (st.dashT < 0.3) { // a streak: long in the dash direction, thin across
        const k = 1 - st.dashT / 0.3, kk = k * k;
        along += 0.95 * kk; across -= 0.28 * kk; up -= 0.28 * kk; glow = 0.5 * kk;
      }
      if (player.slamWindup > 0) { // wound up: crouched and wide, glowing
        const w = 1 - Math.min(1, player.slamWindup / 0.2);
        up *= 1 - 0.38 * ease(w); across *= 1 + 0.22 * ease(w); along *= 1 + 0.22 * ease(w); glow = Math.max(glow, 0.9 * w);
      } else if (st.slamT < 0.4) { // the bounce back
        const k = st.slamT / 0.4, o = Math.sin(k * 9) * Math.exp(-k * 4) * 0.3;
        up *= 1 + o; across *= 1 - o * 0.5; along *= 1 - o * 0.5; glow = Math.max(glow, 0.6 * (1 - k));
      }
      let armLen = 0;
      if (player.engulfing && prey) { // reaching out
        const d = Math.hypot(prey.pos.x - px, prey.pos.z - pz);
        const reach = Math.max(0.2, (d - prey.r * 0.4)) * (1 - ease(Math.min(1, preyK)) * 0.85);
        armLen = reach; const swell = 1 + 0.18 * Math.sin(Math.min(1, preyK) * Math.PI);
        across *= swell; up *= swell; along *= swell; glow = Math.max(glow, 0.45 + 0.3 * Math.sin(time * 18));
        st.yaw = Math.atan2(prey.pos.x - px, prey.pos.z - pz);
      }
      if (st.healT < 0.5) { const k = 1 - st.healT / 0.5; glow = Math.max(glow, k); gcol = 0xa0ffc0; }
      if (st.hurtT < 0.45) { const k = 1 - st.hurtT / 0.45; glow = Math.max(glow, k * (0.5 + 0.5 * Math.sin(time * 40))); gcol = 0xff4a3a; }
      const blink = player.iframes > 0 && st.hurtT < 0.9 ? 0.55 + 0.45 * Math.sin(time * 36) : 1;

      group.position.set(px, CELL_Y + bob, pz);
      _q.setFromAxisAngle(Y, st.yaw);
      group.quaternion.copy(_q);
      group.scale.set(across * br, up * br, along * br);
      glowCol.set(gcol);
      for (const m of mats) m.uniforms.uTime.value = time;
      bodyMat.uniforms.uGlow.value = glow; bodyMat.uniforms.uGlowCol.value.copy(glowCol);
      bodyMat.uniforms.uAlpha.value = 0.42 * blink;
      if (armLen > 0) {
        arm.visible = true;
        arm.position.set(0, -0.05, R * 0.55 + armLen * 0.5);
        arm.scale.set(1, 1, Math.max(0.5, armLen / 0.34 * 0.55));
      } else arm.visible = false;
      for (const g of ghosts) {
        if (g.t >= g.dur) { g.mesh.visible = false; continue; }
        g.t += dt;
        const k = g.t / g.dur;
        g.mesh.visible = k < 1;
        g.mesh.scale.set(1 - 0.2 * k, 1 - 0.2 * k, 1 + 0.9 * (1 - k));
        g.mesh.rotation.y = Math.atan2(st.dashDirX, st.dashDirZ);
        g.m.uniforms.uAlpha.value = 0.34 * (1 - k); g.m.uniforms.uTime.value = time;
      }
      void tmp;
      return glow;
    },
    reset() { st.dashT = st.slamT = st.hurtT = st.healT = 9; st.hasPos = false; ghosts.forEach((g) => { g.t = 9; g.mesh.visible = false; }); },
    dispose() {
      bodyGeo.dispose(); nucGeo.dispose(); gran.geometry.dispose(); armGeo.dispose();
      for (const m of mats) m.dispose();
      for (const g of ghosts) g.m.dispose();
      group.removeFromParent();
    },
  };
}
