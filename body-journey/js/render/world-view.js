// Turns a world record into something to look at: the tube of wet tissue along its path, the pieces set on it, drifting
// specks, and a sparkle for every fact. Everything is one draw call per kind (the tube, each instanced piece, each point cloud),
// so the whole world is a dozen draw calls, which is what the Pi needs.
//   buildWorldView(world, quality, {startUp}) -> THREE.Group with .view = {frames, path, radiusAt(t), update(time), hotspots, setLearned,
//   setDocked(stopId), materials}. `quality` is a QUALITY entry or its name.
import * as THREE from 'three';
import { makePath } from '../core/path.js';
import { buildFrames } from '../core/frames.js';
import { QUALITY } from './quality.js';
import { createRng, makeTissueTexture, createTissueMaterial, tickTissue, buildTube } from './tissue.js';
import { lookFor } from './looks.js';
import { createSparkles } from './motes.js';

const tierOf = (q) => (typeof q === 'string' ? q : Object.entries(QUALITY).find(([, v]) => v === q)?.[0] ?? 'low');
const seedOf = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);

export function buildWorldView(world, quality = 'low', { startUp = null } = {}) {
  const tier = tierOf(quality), Q = QUALITY[tier];
  const path = makePath(world.path), frames = buildFrames(path, 0.4, startUp);
  const rand = createRng(seedOf(world.id));

  // The extent of the path, so the stomach knows where its acid pool lies.
  const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i <= 40; i++) { const p = path.at(i / 40).pos; for (let a = 0; a < 3; a++) { box.min[a] = Math.min(box.min[a], p[a]); box.max[a] = Math.max(box.max[a], p[a]); } }
  const maxR = world.tubeRadius * 1.5;
  const poolY = box.min[1] - 0.42 * maxR;
  const look = lookFor(world, frames, path.length, { poolY });

  const group = new THREE.Group();
  group.name = `world-${world.id}`;
  const materials = [];
  const tex = makeTissueTexture(tier === 'high' ? 512 : 256, seedOf(world.id) & 0xffff);
  const tileU = Math.max(3, Math.round(2 * Math.PI * world.tubeRadius / 3.2));
  const base = { tex, fancy: tier !== 'pi', ...look.style };
  const tissue = { base };
  const add = (obj, ...mats) => { group.add(obj); for (const m of mats) if (!materials.includes(m)) materials.push(m); };

  const dens = look.density?.[tier]; // a look may ask for a finer tube (the stomach's soft folds need more triangles to stay round)
  const spacing = dens?.spacing ?? { high: 0.75, low: 0.95, pi: 1.3 }[tier];
  const sides = dens?.sides ?? { high: 64, low: 44, pi: 32 }[tier];
  const rings = Math.max(12, Math.ceil(path.length / spacing));
  const tube = buildTube({ frames, length: path.length, radius: look.radius, colour: look.colour, rings, sides, tileU, tileV: 3.6 });
  const wallStyle = { ...base, patchK: [2 / tileU, 0.16], tile: tileU };
  const wallMat = look.wallMaterial ? look.wallMaterial(wallStyle) : createTissueMaterial(wallStyle); // whole turns of the texture round the tube, so no seam
  const tubeMesh = new THREE.Mesh(tube.geometry, wallMat);
  tubeMesh.frustumCulled = false;
  add(tubeMesh, wallMat);

  tissue.wallMat = wallMat;
  look.dress({ tube, add, tier, rand, tissue });
  const extras = look.extras?.({ tube, add, tissue, box, poolY, tex, tier, group, frames }) ?? null;

  // Drifting specks.
  const motes = look.makeMotes({ frames, n: Q.motes, rand, pathBox: box, poolY, tissue });
  for (const m of motes) group.add(m.points);

  // A sparkle for each fact, a little off the middle of the path toward one wall; tapping it reads the fact.
  const hotspots = world.facts.map((fact, i) => {
    const f = frames.at(fact.t), th = (i % 2 ? 1 : -1) * (0.8 + 0.5 * ((i * 7) % 3)), r = look.radius(fact.t, th) * 0.5;
    const pos = new THREE.Vector3(...[0, 1, 2].map((a) => f.pos[a] + (f.up[a] * Math.cos(th) + f.right[a] * Math.sin(th)) * r));
    return { fact, pos };
  });
  const sparkles = createSparkles(hotspots);
  group.add(sparkles.points);

  let flapTarget = 0;
  const view = {
    world, frames, path, hotspots, materials, tier,
    radiusAt: (t) => look.meanRadius(Math.min(1, Math.max(0, t))),
    update(time, dt = 0.016) {
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(time * 5.6), 4);
      tickTissue(materials, time, look.waveAt(time), pulse);
      extras?.tick?.(time, pulse, materials);
      for (const m of motes) m.update(time);
      sparkles.update(time);
      if (extras?.flap) extras.flap.rotation.x += (flapTarget - extras.flap.rotation.x) * (1 - Math.exp(-dt * 2.2));
    },
    /** Where the ship is (t along this world): lets a look react to it (the heart's valves open as it comes through). */
    setRide(t) { if (extras?.ride) { const p = frames.at(t).pos; extras.ride(t, p); } },
    setLearned(fact, on = true) { const i = world.facts.indexOf(fact); if (i >= 0) sparkles.setLearned(i, on); },
    setDocked(stopId) { extras?.dock?.(stopId); flapTarget = extras?.flap && stopId === 'swallow-watch' ? extras.closeAngle : 0; },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      for (const m of materials) m.dispose();
      tex.dispose();
    },
  };
  group.view = view;
  return group;
}
