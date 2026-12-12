// The period rooms as shells for now (Task 15 dresses them): a floor, walls and a roof in the
// room's own materials, the arched way back to the hall, the benches, the period's light (its
// lamps, its daylight or open sky, its air) and a sky over the open yards. Also the workbench
// itself, shared with the hall.
import * as THREE from 'three';
import { createBuilder, uvBox, uvCylinder } from './kit.js';
import { surfaceMaterial, TILE_M } from './surfaces.js';
import { buildPortal, archedWall } from './portal.js';
import { buildAtmosphere } from './atmosphere.js';
import { benchBox, gatesOf, ROOMS } from '../core/rooms.js';
import { forwardOf } from '../core/geom.js';

const hexOf = (c) => (typeof c === 'string' ? new THREE.Color(c).getHex() : c);
export const lampsOf = (list = []) => list.map((l) => ({ ...l, color: hexOf(l.color) }));

/**
 * A heavy workbench into a builder: a thick oak top, square legs, rails and a shelf below, and an
 * iron vice at its right-hand end. bench: {x, z, yaw, w, d, top}.
 */
export function addBench(b, bench, { vice = true, wood = 'timber' } = {}) {
  const bx = benchBox(bench), top = bx.max.y;
  const w = bx.max.x - bx.min.x, d = bx.max.z - bx.min.z, cx = (bx.max.x + bx.min.x) / 2, cz = (bx.max.z + bx.min.z) / 2;
  const T = 0.09;
  b.box(wood, w, T, d, cx, top - T, cz);
  const lx = w / 2 - 0.1, lz = d / 2 - 0.09;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(wood, 0.09, top - T, 0.09, cx + sx * lx, 0, cz + sz * lz);
  b.box(wood, w - 0.2, 0.08, 0.05, cx, top - T - 0.1, cz - lz);
  b.box(wood, w - 0.2, 0.08, 0.05, cx, top - T - 0.1, cz + lz);
  b.box('planks', w - 0.24, 0.03, d - 0.2, cx, 0.18, cz);
  if (vice) {
    // The vice on the front edge at the right-hand end, facing the worker.
    const f = forwardOf(bench.yaw ?? 0), r = { x: -f.z, z: f.x };
    const vx = bench.x + r.x * (w > d ? w / 2 - 0.25 : d / 2 - 0.25) - f.x * (Math.min(w, d) / 2 + 0.06);
    const vz = bench.z + r.z * (w > d ? w / 2 - 0.25 : d / 2 - 0.25) - f.z * (Math.min(w, d) / 2 + 0.06);
    const ry = bench.yaw ?? 0;
    b.add('iron', uvBox(0.22, 0.16, 0.12, TILE_M.iron), { x: vx, y: top - 0.06, z: vz, ry });
    b.add('iron', uvCylinder(0.016, 0.016, 0.34, 8, TILE_M.iron), { x: vx - f.x * 0.12, y: top - 0.1, z: vz - f.z * 0.12, rx: Math.PI / 2, ry });
  }
  return bx;
}

/** A sky over an open yard: a dome graded from the haze at the horizon to the sky overhead, with the sun's glow. */
export function skyDome(look, sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSky: { value: new THREE.Color(look.sky) }, uHaze: { value: new THREE.Color(look.haze) }, uSun: { value: new THREE.Color(look.light) }, uDir: { value: new THREE.Vector3(...sunDir).normalize().negate() } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 uSky, uHaze, uSun, uDir; varying vec3 vDir;
      void main() { float h = max(vDir.y, 0.0); vec3 c = mix(uHaze * 1.1, uSky, pow(h, 0.55));
        float s = max(dot(normalize(vDir), uDir), 0.0); c += uSun * (pow(s, 600.0) * 30.0 + pow(s, 12.0) * 0.5);
        gl_FragColor = vec4(c * 1.4, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), mat);
  m.userData.noShadow = true;
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}

/**
 * A plain wall `len` long and `H` tall, `T` thick, with rectangular holes (windows) through it:
 * holes [{at, y, w, h}] with `at` measured along the wall from its middle. Its face at z = 0, its
 * back at z = -T, running along x. UVs in metres / tile.
 */
function holedWall(len, H, T, holes, tile) {
  const s = new THREE.Shape();
  s.moveTo(-len / 2, 0); s.lineTo(len / 2, 0); s.lineTo(len / 2, H); s.lineTo(-len / 2, H); s.lineTo(-len / 2, 0);
  for (const o of holes) {
    const p = new THREE.Path();
    p.moveTo(o.at - o.w / 2, o.y); p.lineTo(o.at - o.w / 2, o.y + o.h); p.lineTo(o.at + o.w / 2, o.y + o.h); p.lineTo(o.at + o.w / 2, o.y); p.lineTo(o.at - o.w / 2, o.y);
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false });
  g.translate(0, 0, -T);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  return g;
}

/**
 * The plain blocks the shell draws for a room's solids, [{mat, x, z, w, d, h}]. The solids are the
 * room's furniture and fittings as the inventor bumps into them (cabinets, the treadwheel, the
 * charcoal heap, the ramp); a dressed room's dressing (render/rooms/<id>.js) draws every one of them
 * itself, so there the shell draws none (a block would swallow what the dressing drew). A room
 * without dressing shows each footprint as a block: brick in a lab, stone in a workshop.
 */
export function shellBlocks(room, { dressed = false } = {}) {
  if (dressed) return [];
  return (room.solids ?? []).map((s) => ({ mat: room.kind === 'lab' ? 'brick' : 'stone', x: s.x, z: s.z, w: s.w, d: s.d, h: s.h }));
}

/**
 * A period room's shell: {group, lamps, light, portals, update(t), dispose()}. A hub (a room with
 * `portals` and no way back: headquarters) is built the same way, plainly: an arched panel in the
 * wall round each of its portals, and each portal's doorway named for the room beyond.
 * openings: windows cut through the side and far walls, [{side: 'x0' | 'x1' | 'z0', at, y, w, h}]
 * with `at` the z (side walls) or x (far wall) of the window's middle; the room's dressing glazes
 * them. shafts: the daylight's shafts in the air, in place of the default one from the roof.
 * dressed: the room's dressing draws its solids (shellBlocks).
 */
export function buildRoomShell(room, { motes = 1200, openings = [], shafts: ownShafts = null, dressed = false } = {}) {
  const group = new THREE.Group();
  group.name = `room-${room.id}`;
  const { x0, x1, z0, z1 } = room.size, H = room.size.height, W = x1 - x0, D = z1 - z0;
  const S = room.surfaces;
  const tints = { mud: room.id === 'nile' ? 0xf0d8b0 : 0x9a8070, stone: 0xf4ead4, plaster: room.id === 'lab1800' ? 0x6a8a76 : 0xe8dcc4, flags: room.id === 'steam' ? 0x9a948c : 0xd8ccb8 };
  const mats = {};
  for (const k of new Set([S.floor, S.wall, S.roof].filter(Boolean))) mats[k] = surfaceMaterial(k, tints[k] ? { color: tints[k] } : {}, `${k}-${room.id}`);
  const b = createBuilder(mats);
  b.box(S.floor, W + 1, 0.2, D + 1, (x0 + x1) / 2, -0.2, (z0 + z1) / 2);
  const T = 0.4;
  // The side and far walls, with any windows cut through them (each wall's face toward the room),
  // broken where a world's gates go through them (a lintel carries the wall over a gate lower than it).
  const cz = (z0 + z1) / 2, cx = (x0 + x1) / 2;
  const gates = gatesOf(room);
  // The way back (a period room's one arch, in its near wall) or a hub's portals, each in the wall it faces out of.
  const back = room.portalBack ?? null;
  const doors = back ? [] : room.portals ?? [];
  const doorSide = (p) => (Math.abs(p.x - x0) < 0.01 ? 'x0' : Math.abs(p.x - x1) < 0.01 ? 'x1' : Math.abs(p.z - z0) < 0.01 ? 'z0' : 'z1');
  const doorAt = (p) => (doorSide(p).startsWith('x') ? p.z : p.x);
  const pieces = (side, a, e) => {
    const gs = gates.filter((g) => g.side === side).map((g) => [g.at - g.w / 2, g.at + g.w / 2, g.h ?? H]).sort((p, q) => p[0] - q[0]);
    const walls = [], lintels = [];
    let at = a;
    for (const [g0, g1, h] of gs) { if (g0 > at) walls.push([at, g0]); if (h < H) lintels.push([g0, g1, h]); at = g1; }
    if (at < e) walls.push([at, e]);
    return { walls, lintels };
  };
  // side: its run along z (x0, x1) or x (z0); face: the room side's coordinate; out: +1 if the wall stands at larger x or z
  const wallRun = (side, a, e, face, ry, along) => {
    const { walls, lintels } = pieces(side, a, e), onX = side.startsWith('x'), out = side.endsWith('1') ? 1 : -1;
    for (const [s0, s1] of walls) {
      const m = (s0 + s1) / 2, len = s1 - s0;
      // A hub's portals in this run: plain wall between them, an arched panel round each.
      const ds = doors.filter((p) => doorSide(p) === side && doorAt(p) > s0 && doorAt(p) < s1).sort((p, q) => doorAt(p) - doorAt(q));
      if (ds.length) {
        const plain = (a0, a1) => { if (a1 - a0 < 0.001) return; if (onX) b.box(S.wall, T, H, a1 - a0, face + out * T / 2, 0, (a0 + a1) / 2); else b.box(S.wall, a1 - a0, H, T, (a0 + a1) / 2, 0, face + out * T / 2); };
        let at = s0;
        ds.forEach((p, i) => {
          const c = doorAt(p), half = Math.min(p.w / 2 + 1.5, c - at, (ds[i + 1] ? (c + doorAt(ds[i + 1])) / 2 : s1) - c);
          plain(at, c - half);
          b.add(S.wall, archedWall(half * 2, H, p.w, p.h, T, TILE_M[S.wall] ?? 1), onX ? { x: face, z: c, ry } : { x: c, z: face, ry });
          at = c + half;
        });
        plain(at, s1);
        continue;
      }
      const holes = openings.filter((o) => o.side === side && o.at > s0 && o.at < s1).map((o) => ({ ...o, at: along(o.at, m) }));
      if (holes.length) b.add(S.wall, holedWall(len, H, T, holes, TILE_M[S.wall] ?? 1), onX ? { x: face, z: m, ry } : { x: m, z: face, ry });
      else if (onX) b.box(S.wall, T, H, len, face + out * T / 2, 0, m);
      else b.box(S.wall, len, H, T, m, 0, face + out * T / 2);
    }
    for (const [g0, g1, h] of lintels) {
      if (onX) b.box(S.wall, T, H - h, g1 - g0, face + out * T / 2, h, (g0 + g1) / 2);
      else b.box(S.wall, g1 - g0, H - h, T, (g0 + g1) / 2, h, face + out * T / 2);
    }
  };
  wallRun('x0', z0 - T, z1 + T, x0, Math.PI / 2, (at, m) => m - at);
  wallRun('x1', z0 - T, z1 + T, x1, -Math.PI / 2, (at, m) => at - m);
  wallRun('z0', x0, x1, z0, 0, (at, m) => at - m);
  // The near wall, with the arch back to the hall in it (and any gates beside it).
  if (!back) wallRun('z1', x0, x1, z1, Math.PI, (at, m) => m - at);
  else {
    const { walls, lintels } = pieces('z1', x0, x1);
    for (const [s0, s1] of walls) {
      const m = (s0 + s1) / 2, len = s1 - s0;
      // the wall turned to face the room: its own x runs the other way, so the arch sits at m - back.x
      if (back.x > s0 && back.x < s1) b.add(S.wall, archedWall(len, H, back.w, back.h, T, TILE_M[S.wall], { x: m - back.x }), { x: m, z: z1, ry: Math.PI });
      else b.box(S.wall, len, H, T, m, 0, z1 + T / 2);
    }
    for (const [g0, g1, h] of lintels) b.box(S.wall, g1 - g0, H - h, T, (g0 + g1) / 2, h, z1 + T / 2);
  }
  // A roof of boards on heavy beams, unless it is an open yard.
  if (!room.sky && S.roof) {
    b.box('planks', W + 2 * T, 0.06, D + 2 * T, (x0 + x1) / 2, H, (z0 + z1) / 2);
    for (let z = z0 + 1.2; z < z1 - 0.5; z += 2.2) b.box(S.roof, W, 0.3, 0.24, (x0 + x1) / 2, H - 0.3, z);
  } else {
    // a timber coping along the wall tops
    for (const [w, d, x, z] of [[T + 0.1, D + 2 * T, x0 - T / 2, (z0 + z1) / 2], [T + 0.1, D + 2 * T, x1 + T / 2, (z0 + z1) / 2], [W, T + 0.1, (x0 + x1) / 2, z0 - T / 2]]) b.box('timber', w, 0.12, d, x, H, z);
  }
  for (const bench of room.benches) addBench(b, bench, { vice: room.kind === 'workshop' });
  for (const s of shellBlocks(room, { dressed })) b.box(s.mat, s.w, s.h, s.d, s.x, 0, s.z);
  group.add(b.build(`shell-${room.id}`));

  // Fires: the coals of a hearth or furnace glow where a low lamp burns.
  const coals = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.38, 0.08).multiplyScalar(3.2) });
  for (const l of lampsOf(room.lamps).filter((q) => q.y < 1.2)) {
    const g = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 8), coals);
    g.scale.set(1, 0.35, 1);
    g.position.set(l.x, l.y - 0.12, l.z);
    g.userData.noShadow = true;
    group.add(g);
  }
  const ways = back ? [buildPortal(back, { name: ROOMS[back.to]?.name ?? '', period: 'the way back' })] : doors.map((p) => buildPortal(p, { name: ROOMS[p.to]?.name ?? '', period: ROOMS[p.to]?.period ?? '' }));
  for (const w of ways) group.add(w.group);
  const lamps = [...lampsOf(room.lamps), ...ways.flatMap((w) => w.lamps)];
  // (a room in a world has the world's sky, drawn with the world: render/world-kit/sky.js)
  if (room.sky && !room.world) group.add(skyDome(room.look, room.sun?.dir ?? [0.3, -1, 0.2]));

  // The air: cones under the lamps, a shaft of daylight where the roof lets the sun in, dust.
  const cones = lampsOf(room.lamps).filter((l) => l.y > 2).map((l) => ({ x: l.x, y: l.y, z: l.z, h: l.y, r: 1.6, color: l.color, power: 0.5 }));
  const shafts = ownShafts ? ownShafts.map((k) => ({ ...k, color: hexOf(k.color) })) : room.sun && !room.sky ? [{ x: (x0 + x1) / 2 + 1, y: H, z: (z0 + z1) / 2, len: H * 1.3, w: 0.9, d: 1.4, dir: room.sun.dir, color: hexOf(room.sun.color), power: 0.9 }] : [];
  const vents = room.id === 'steam' ? [{ x: 1.2, y: 2.4, z: -14, dx: 0.1, dy: 0.6, dz: 0.2 }] : room.id === 'smithy' ? [{ x: 0, y: 0.6, z: -8.6, dx: 0, dy: 0.5, dz: 0.1 }] : [];
  const air = buildAtmosphere({ cones, shafts, vents, motes: cones.length + shafts.length ? motes : 0 });
  group.add(air.group);
  const light = { lamps, area: room.area, sun: room.sun ? { ...room.sun, color: hexOf(room.sun.color), box: [x0, z0, x1, z1], height: H } : null, hemi: room.hemi ? { sky: hexOf(room.hemi.sky), ground: hexOf(room.hemi.ground), intensity: room.hemi.intensity } : null };
  return {
    group, lamps, light, portals: ways,
    update(t) { for (const w of ways) w.update(t); air.update(t); },
    dispose() {
      for (const w of ways) w.dispose(); air.dispose();
      group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.isShaderMaterial) o.material.dispose(); } });
      // the builder's materials (the walls', and those it made as it went: the roof boards, the
      // benches' timber and iron) and the coals' glow
      for (const m of new Set([...Object.values(mats), ...Object.values(b.materials)])) m.dispose();
      coals.dispose();
    },
  };
}
