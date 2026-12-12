// Background people: the men and women at work in a world (carrying, hauling, drawing water, hoeing,
// reaping, grinding, writing), each on his own loop. They are whole human figures (world-kit/figure.js,
// dressed by world-kit/costumes.js): a sculpted head with a painted face (world-kit/face-atlas.js), a
// body of natural proportions bound to a small skeleton, clothes that hang and fold. Each person has
// his own height and build, skin, hair, face and clothes' colours (core/people.js), and is posed every
// frame on the CPU (core/pose.js): feet planted where they step, hands on their tools, the head turning
// to whoever speaks to them. The poses go to the graphics card as one small texture of bone matrices;
// all of one kind of figure are two instanced meshes (those near the camera in full detail, the rest
// simpler), so thirty people cost a handful of draw calls. They have no collision: they never block the
// walker; a walker who steps in front of one makes him wait until the way is clear.
//
// A person in a world's data (docs/js/worlds/<id>.js, people: [...]):
//   {who: a costume's name (world-kit/costumes.js, or a world's own figure), act, path: [[x, z], ...] |
//    at: [x, z], yaw?, speed?, loop?, item?, phase?, skin?, cloth?, cloth2?, cloth3?, hair?, age?, looks?}
//   act: 'stand' | 'walk' | 'carry' (a load on the head or shoulder, a hand to it) | 'haul' | 'shaduf'
//        (working a sweep: give phase as the sweep's) | 'hoe' (a long tool swung, or swept, as the tool
//        is) | 'reap' | 'sit' (cross-legged, writing) | 'grind' (kneeling at a quern) | 'pour' | 'winnow'
//        | 'bellows' | 'pound' (kneeling, hammering) | 'sweep' | 'chisel' | 'tread'
//   path: walked at `speed` m/s (default 1.1), round and round if loop, else there and back.
//   item: 'jar' | 'basket' | 'hoe' | 'sickle' | 'staff' | 'sheaf' | 'palette' | 'pot' | null: what each
//         is, and how it is held, is the costume's (a jar on the head on the Nile, a pail in the hand in
//         the Bronze Age village).
//   looks: {hair: 'bun', hat: 'felt', beard: 'none', ...}: one of the costume's alternatives, by name.
// A team hauling a load: {team: 'sledge', path, speed, n, loop: true, load: 'block'} pulls a sledge
// with a stone block along the path: n haulers on two ropes, a man pouring water before the runners,
// an overseer with a staff.
//
// Talking to them (era lore, core/lore.js): people are numbered in the order core/lore.js's rosterOf
// lists them; where(i) says where one is now, and attend(i, {x, z}) makes one stop and turn to face
// that point until attend(i, null) (a team stops with him; a man at a shaduf keeps the sweep going).
// drive(i, {...}) lets a world's own machinery place someone (a treader on his wheel).
//
// In a fight (History Defender): setCower(Set of roster numbers) makes those people duck where they
// are (core/pose.js `cower`: a crouch, the arms over the head), down in COWER.in seconds and up again
// in COWER.out; a walker stops, a team waits, nobody turns to talk. flinch(i) is a start and no more.
// hide(i) takes one person out of the world (an exposed sneak) without renumbering anyone:
// positions()[i] and where(i) are then null. positions() is by roster number.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lin } from '../rooms/workshop-kit.js';
import { rng } from '../paint.js';
import { ACTS as POSE_ACTS, BONE, BONES, BONE_FLOATS, POSE, POSE_SIZE, skeleton, solve, poseOf, mixPose, lookToward, armTo, strideAt, buildOf } from '../../core/pose.js';
import { lodFor, looksFor, optionMask, PEOPLE_FAR as FAR, PEOPLE_NEAR, FACE_COLS, FACES } from '../../core/people.js';
import { piece, TONE as TONES, createBody } from './figure.js';
import { COSTUMES } from './costumes.js';
import { faceAtlas } from './face-atlas.js';

export const ACTS = POSE_ACTS;
export const ITEMS = Object.freeze({ jar: 1, basket: 2, hoe: 3, sickle: 4, staff: 5, sheaf: 6, palette: 7, pot: 8 });
/** How far off people are drawn, by quality. */
export const PEOPLE_FAR = FAR;
export { PEOPLE_NEAR };

// ── A world's own pieces (createPeople's `figures`) ─────────────────────────────────────────────
const limb = (r0, r1, len, seg = 7) => new THREE.CylinderGeometry(r1, r0, len, seg, 1).translate(0, -len / 2, 0);
const lathe = (pts, seg = 10, len = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y)), seg, 0, len);
/**
 * Pieces for a world's own figure. The whole way: createBody({sex, lod}) and its wardrobe (see
 * world-kit/costumes.js). By hand: tag(geometry, bone, tone, item?, colour?) binds a geometry to one
 * bone (PART), in a tone (TONE), shown only with an item of ITEMS if given.
 */
export const FIGURE_KIT = Object.freeze({
  tag: (g, part = BONE.chest, tone = TONES.cloth, item = 0, color = null) => piece(g, { bone: part, tone, opt: item, color: tone === TONES.own ? color ?? 0xffffff : null, out: false }),
  limb, lathe, piece, createBody,
  PART: Object.freeze({ ...BONE, body: BONE.chest }), TONE: TONES,
});

/** The kinds of figure built in, by `who` (the kit's old names; every costume's name works too). */
export const FIGURES = Object.freeze(['man', 'woman', 'tunic', 'coat', 'gown']);
/** A built-in figure's geometry: figureGeometry(who, 'near' | 'far'). */
export function figureGeometry(who = 'man', lod = 'near') { return (COSTUMES[who] ?? COSTUMES.man)(lod); }

// ── The shader: each vertex moved by its bones' matrices, read from the people's pose texture ────
const TEX_W = 80, HEAD = 5; // texels a row: five of colours and choices, then three a bone
const SKIN_GLSL = `
  attribute vec4 skinA; attribute vec4 skinB; attribute vec3 faceUv; attribute float iRow;
  uniform highp sampler2D uPose; uniform vec2 uFaceGrid;
  mat4 boneAt(float b, int row) {
    int x = ${HEAD} + int(b + 0.5) * 3;
    vec4 r0 = texelFetch(uPose, ivec2(x, row), 0), r1 = texelFetch(uPose, ivec2(x + 1, row), 0), r2 = texelFetch(uPose, ivec2(x + 2, row), 0);
    return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
  }`;
const SKIN_BODY = `
  int row = int(iRow + 0.5);
  float w1 = skinB.x, w2 = skinB.y, w3 = skinB.z;
  mat4 sk = boneAt(skinA.x, row) * (1.0 - w1 - w2 - w3);
  if (w1 > 0.0) sk += boneAt(skinA.y, row) * w1;
  if (w2 > 0.0) sk += boneAt(skinA.z, row) * w2;
  if (w3 > 0.0) sk += boneAt(skinA.w, row) * w3;
  float code = skinB.w + 0.01, opt = floor(code / 8.0), tone = code - opt * 8.0 - 0.01;
  vec4 h0 = texelFetch(uPose, ivec2(0, row), 0);
  // an option (a hair style, a hat, a thing carried) is drawn only for those who have it
  bool shown = opt < 0.5 || mod(floor(h0.w / exp2(opt - 1.0)), 2.0) > 0.5;
  vec3 pp = shown ? (sk * vec4(position, 1.0)).xyz : vec3(0.0);`;

function figureMaterial(pose, faces) {
  const uniforms = { uPose: { value: pose }, uFaceGrid: { value: new THREE.Vector2(faces.cols, faces.rows) }, uFaces: { value: faces.texture } };
  const patch = (sh, lit) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${SKIN_GLSL}\n${lit ? 'varying vec3 vFace; varying float vRough; varying vec4 vRest;' : ''}`);
    if (lit) {
      sh.vertexShader = sh.vertexShader
        // (three.js works the colour out before the normal: the bones are read there, and used for all three)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(sk) * normal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = pp;')
        .replace('#include <color_vertex>', `#include <color_vertex>
          ${SKIN_BODY}
          vec4 h1 = texelFetch(uPose, ivec2(1, row), 0);
          vec3 own = tone < 0.5 ? h0.rgb : tone < 1.5 ? h1.rgb : tone < 2.5 ? texelFetch(uPose, ivec2(3, row), 0).rgb : tone < 3.5 ? vec3(1.0) : tone < 4.5 ? texelFetch(uPose, ivec2(2, row), 0).rgb : texelFetch(uPose, ivec2(4, row), 0).rgb;
          vColor = color * own;
          // skin is a little smoother than cloth, hair glossier
          vRough = tone < 0.5 ? 0.62 : tone > 1.5 && tone < 2.5 ? 0.56 : 0.9;
          vRest = vec4(position, tone);
          float cell = h1.w;
          vFace = vec3((faceUv.x + mod(cell, uFaceGrid.x)) / uFaceGrid.x, (faceUv.y + uFaceGrid.y - 1.0 - floor(cell / uFaceGrid.x + 0.001)) / uFaceGrid.y, tone < 0.5 ? faceUv.z : 0.0);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uFaces; varying vec3 vFace; varying float vRough; varying vec4 vRest;
          float pHash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float pNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(pHash(i), pHash(i + vec3(1, 0, 0)), f.x), mix(pHash(i + vec3(0, 1, 0)), pHash(i + vec3(1, 1, 0)), f.x), f.y),
                       mix(mix(pHash(i + vec3(0, 0, 1)), pHash(i + vec3(1, 0, 1)), f.x), mix(pHash(i + vec3(0, 1, 1)), pHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            // the grain of what he is made of, fixed to him (so it does not swim as he moves): the weave and
            // wear of cloth, the strands of hair, a little unevenness in skin; fading out with distance
            float tn = vRest.w, near = 1.0 - smoothstep(6.0, 22.0, length(vViewPosition));
            if (tn > 1.5 && tn < 2.5) diffuseColor.rgb *= 1.0 + near * (0.5 * (pNoise(vRest.xyz * vec3(420.0, 26.0, 420.0)) - 0.5) + 0.25 * (pNoise(vRest.xyz * vec3(120.0, 9.0, 120.0)) - 0.5));
            else if (tn > 0.5) diffuseColor.rgb *= 1.0 + near * (0.13 * (pNoise(vRest.xyz * 520.0) - 0.5) + 0.12 * (pNoise(vRest.xyz * vec3(31.0, 17.0, 31.0)) - 0.5)) + 0.07 * (pNoise(vRest.xyz * 7.0) - 0.5);
            else diffuseColor.rgb *= 1.0 + near * 0.06 * (pNoise(vRest.xyz * 260.0) - 0.5);
          }
          if (vFace.z > 0.004) {
            // the painted face: where its alpha is 1 it shades the person's own skin, where 0 it is its own colour (the eyes)
            vec4 f = texture2D(uFaces, vFace.xy);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(f.rgb, diffuseColor.rgb * f.rgb * 2.0, f.a), vFace.z);
          }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vRough;');
    } else {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `${SKIN_BODY}\nvec3 transformed = pp;`);
    }
  };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => patch(sh, true);
  m.customProgramCacheKey = () => 'world-people-3';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => patch(sh, false);
  depth.customProgramCacheKey = () => 'world-people-2-depth';
  return { m, depth };
}

// ── Paths: where a walker is after walking `d` metres along a path.
/** A path's points with the running length at each: {pts, run, length, loop}. */
export function pathOf(points, loop) {
  const pts = loop ? [...points, points[0]] : points, run = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, run, length: run[run.length - 1], loop: !!loop };
}
/** {x, z, yaw} at distance d along a path (round it if a loop, there and back if not). */
export function alongPath(path, d) {
  const L = path.length;
  if (L <= 0) return { x: path.pts[0][0], z: path.pts[0][1], yaw: 0 };
  let s = d, back = false;
  if (path.loop) s = ((d % L) + L) % L;
  else { const u = ((d % (2 * L)) + 2 * L) % (2 * L); back = u > L; s = back ? 2 * L - u : u; }
  let i = 1;
  while (i < path.run.length - 1 && path.run[i] < s) i++;
  const [ax, az] = path.pts[i - 1], [bx, bz] = path.pts[i], seg = path.run[i] - path.run[i - 1] || 1e-9, t = (s - path.run[i - 1]) / seg;
  let dx = bx - ax, dz = bz - az;
  if (back) { dx = -dx; dz = -dz; }
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw: Math.atan2(-dx, -dz) };
}

const SKIN = { man: [0xa06a42, 0x94603a, 0xac7648, 0x86542e, 0x9a6238], woman: [0xb07a50, 0xa46e46, 0xba8458, 0x9a6640] };
const CLOTH = [0xe8e2d2, 0xe0d8c4, 0xd8ccb2, 0xeee8da, 0xcfc4a8];
const SHADUF_CYCLE = 7;
/** Ducking in a fight: seconds to go down, to get up, and how long a flinch lasts and how deep it goes (0..1 of the crouch, upper body only). */
export const COWER = Object.freeze({ in: 0.4, out: 1.2, flinch: 0.6, start: 0.45 });
const smooth = (u) => u * u * (3 - 2 * u);
const hexOf = (c) => (typeof c === 'number' ? c : new THREE.Color(c).getHex());
const WALKS = new Set([ACTS.walk, ACTS.carry, ACTS.haul, ACTS.pour, ACTS.reap]);
const DOWN = new Set([ACTS.sit, ACTS.grind, ACTS.bellows, ACTS.pound]);
// the pace of each work loop, cycles a second
const RATE = { [ACTS.hoe]: 0.5, [ACTS.reap]: 0.5, [ACTS.grind]: 0.6, [ACTS.winnow]: 0.45, [ACTS.bellows]: 0.7, [ACTS.pound]: 1.0, [ACTS.sweep]: 0.5, [ACTS.chisel]: 1.25 };

/**
 * The people of a world: {group, update(t, camera, player?), dispose(), count, positions(), where(i),
 * attend(i, point), drive(i, how)}.
 * defs: the world's people (see above); ground: {heightAt}; seed: for their looks.
 * skins (by who, or by 'man' and 'woman'), cloths, hair: the world's colours; palette: more of them
 * ({hairs, cloths2, cloths3 (hats and trim), kohl, eyes: 'dark' | 'mixed', old (the share of old people)});
 * figures: a world's own costumes {who: (lod) => geometry}.
 */
export function createPeople(defs = [], { ground, quality = 'high', seed = 1, skins = SKIN, cloths = CLOTH, hair = 0x16110c, figures = {}, palette = {} } = {}) {
  const r = rng(seed);
  const group = new THREE.Group();
  group.name = 'world-people';
  // Expand teams into their people and their loads.
  const people = [], loads = [];
  for (const d of defs) {
    if (d.team) {
      const path = pathOf(d.path, d.loop ?? true), speed = d.speed ?? 0.45, n = d.n ?? 6;
      const load = { path, speed, d: d.start ?? 0, kind: d.load ?? 'block', wait: 0 };
      loads.push(load);
      for (let i = 0; i < n; i++) people.push({ who: 'man', act: 'haul', load, ahead: 3.2 + Math.floor(i / 2) * 1.15, across: (i % 2 ? 1 : -1) * 0.56, left: i % 2 === 0, speed });
      load.crew = people.slice(-n);
      people.push({ who: 'man', act: 'pour', item: 'pot', load, ahead: 1.6, across: 0.0, speed });
      people.push({ who: 'man', act: 'walk', item: 'staff', load, ahead: 2.0, across: 2.0, speed, looks: { hair: 'wig' } });
      load.crew.push(people[people.length - 2], people[people.length - 1]);
      continue;
    }
    people.push({ ...d, path: d.path ? pathOf(d.path, d.loop ?? false) : null, speed: d.speed ?? 1.1, d: (d.start ?? r() * 100) });
  }
  for (const p of people) { p.who = p.who ?? 'man'; p.phase = p.phase ?? r(); p.wait = 0; p.attend = null; p.look = 0; p.glance = 0; p.faceYaw = 0; p.walked = (p.d ?? 0) + r() * 3; p.drive = null; p.hidden = false; p.cower = false; p.duck = 0; p.flinch = 0; }

  // The pose texture: a row a person.
  const rows = Math.max(1, people.length), data = new Float32Array(TEX_W * rows * 4);
  const pose = new THREE.DataTexture(data, TEX_W, rows, THREE.RGBAFormat, THREE.FloatType);
  pose.minFilter = pose.magFilter = THREE.NearestFilter; pose.generateMipmaps = false; pose.name = 'people-pose';
  const { m: material, depth } = figureMaterial(pose, faceAtlas(quality));

  // The kinds: each a figure near and far, its people's looks, and two instanced meshes.
  const kinds = [...new Set(people.map((p) => p.who))].map((who) => {
    const list = people.filter((p) => p.who === who), n = list.length;
    const make = figures[who] ?? COSTUMES[who] ?? COSTUMES.man;
    const near = make('near'), far = make.length ? make('far') : near;
    const figure = near.userData.figure ?? { sex: 'man', options: {}, items: {} }, S = skeleton(figure.sex);
    const sk = skins[who] ?? skins[figure.sex] ?? SKIN[figure.sex];
    // someone with a load on his head wears no brimmed hat under it: a cap, a coif, or nothing
    const bare = ['none', 'cap', 'coif'].find((n) => figure.options?.hat?.some((e) => e.name === n));
    const looks = looksFor(r, figure, { ...palette, skins: sk, cloths, hairs: palette.hairs ?? [hexOf(hair)] }, list.map((p) => ({
      skin: p.skin, cloth: p.cloth, cloth2: p.cloth2, cloth3: p.cloth3, hair: p.hair, age: p.age, scale: p.scale, girth: p.girth, face: p.face,
      looks: figure.items?.[p.item]?.hold === 'head' && bare && !p.looks?.hat ? { ...(p.looks ?? {}), hat: bare } : p.looks,
    })));
    list.forEach((p, i) => {
      const L = looks[i], it = figure.items?.[p.item] ?? null;
      p.S = S; p.look_ = L; p.scale = L.scale; p.build = buildOf(L.build);
      p.hold = it?.hold ?? ''; p.tool = it?.tool ?? null;
      p.stride = strideAt(p.speed / L.scale, S);
      p.row = people.indexOf(p);
      // the row's first five texels: skin and the options shown; cloth and the face; second cloth; hair; hat and trim
      let mask = optionMask(figure, L, p.item);
      if (!figure.items && ITEMS[p.item]) mask += 2 ** (ITEMS[p.item] - 1);
      const at = p.row * TEX_W * 4, put = (k, c, w) => { const v = lin(c); data[at + k * 4] = v[0]; data[at + k * 4 + 1] = v[1]; data[at + k * 4 + 2] = v[2]; data[at + k * 4 + 3] = w; };
      put(0, L.skin, mask); put(1, L.cloth, L.face); put(2, L.cloth2, L.age); put(3, L.hair, 0); put(4, L.cloth3, 0);
      p.ctx = { S, t: 0, ph: p.phase, gait: 0, stride: p.stride, speed: p.speed, moving: 0, hold: p.hold, tool: p.tool, age: L.age, left: !!p.left || (p.row % 3 === 1 && !p.load), lift: 0.5, rate: null, halt: !!p.path || !!p.load, rope: !!p.load };
      p.poseA = new Float64Array(POSE_SIZE); p.poseB = new Float64Array(POSE_SIZE); p.poseC = null; p.key = null; p.keyA = null; p.mixT = 1; p.lod = null;
    });
    const meshes = [near, far].map((geo, k) => {
      if (k === 1 && far === near) geo = near.clone();
      geo.setAttribute('faceUv', geo.attributes.uv); geo.deleteAttribute('uv');
      geo.setAttribute('iRow', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
      const mesh = new THREE.InstancedMesh(geo, material, n);
      mesh.customDepthMaterial = depth;
      mesh.frustumCulled = false; // they move about: their bounds are the world's
      mesh.name = `people-${who}${k ? '-far' : ''}`;
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.count = 0; mesh.visible = false;
      group.add(mesh);
      return mesh;
    });
    return { who, list, figure, S, near: meshes[0], far: meshes[1] };
  });

  // The loads: a sledge of timber with a block of limestone lashed on, and the two hauling ropes.
  const loadMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const loadMeshes = loads.map((L) => {
    const parts = [];
    const col = (g, hex) => { g = g.index ? g.toNonIndexed() : g; const c = lin(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set(c, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
    for (const s of [-1, 1]) parts.push(col(new THREE.BoxGeometry(0.14, 0.16, 3.0).translate(s * 0.45, 0.08, 0), 0x6a4a2e));
    for (let i = 0; i < 5; i++) parts.push(col(new THREE.BoxGeometry(1.1, 0.07, 0.12).translate(0, 0.19, -1.1 + i * 0.55), 0x7a5a3a));
    parts.push(col(new THREE.BoxGeometry(1.0, 0.9, 1.6).translate(0, 0.68, 0.1), 0xd8ccb0));
    // the ropes: up from the sledge's nose to the first pair's shoulders, then along over each file's inner shoulder
    const lead = 3.2 + Math.floor(((L.crew.length - 2) - 1) / 2) * 1.15 + 0.5, yRope = 1.27;
    for (const s of [-1, 1]) {
      const x = s * 0.42, rise = Math.hypot(2.9 - 1.4, yRope - 0.3);
      parts.push(col(new THREE.CylinderGeometry(0.02, 0.02, rise, 4).rotateX(Math.PI / 2 - Math.atan2(yRope - 0.3, 1.5)).translate(x, (yRope + 0.3) / 2, -(1.4 + 2.9) / 2), 0xa08858));
      parts.push(col(new THREE.CylinderGeometry(0.02, 0.02, lead - 2.9, 4).rotateX(Math.PI / 2).translate(x, yRope, -(2.9 + lead) / 2), 0xa08858));
    }
    const g = mergeGeometries(parts, false);
    for (const q of parts) q.dispose();
    const mesh = new THREE.Mesh(g, loadMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  });

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const bones = new Float32Array(BONES.length * BONE_FLOATS);
  let lastT = null, frame = 0;
  /** Whether the walker stands in the way just ahead of (x, z, yaw). */
  const inWay = (player, x, z, yaw, reach = 1.6) => {
    if (!player) return false;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), dx = player.x - x, dz = player.z - z;
    const along = dx * fx + dz * fz, across = Math.abs(dx * fz - dz * fx);
    return along > -0.3 && along < reach && across < 0.85;
  };
  const place = (p) => {
    if (p.load) {
      const L = p.load, a = alongPath(L.path, L.d + p.ahead);
      return { x: a.x + Math.cos(a.yaw) * p.across, z: a.z - Math.sin(a.yaw) * p.across, yaw: a.yaw };
    }
    if (p.path) return alongPath(p.path, p.d);
    return { x: p.at[0], z: p.at[1], yaw: p.drive?.yaw ?? p.yaw ?? 0 };
  };
  const heightOf = (p, x, z) => p.drive?.y ?? ground.heightAt(x, z);
  const state = { positions: [], near: 0, far: 0 };

  function update(t, camera, player = null) {
    const dt = lastT === null ? 0 : Math.min(0.1, Math.max(0, t - lastT));
    lastT = t; frame++;
    const cam = camera?.position;
    // the loads first: a team waits while someone stands in front of its leaders
    for (const L of loads) {
      const lead = alongPath(L.path, L.d + 6.5);
      const stop = inWay(player, lead.x, lead.z, lead.yaw, 2.2) || L.crew.some((p) => !p.hidden && (p.attend || p.cower || p.duck > 0)) || people.some((p) => { if (p.load !== L) return false; const q = place(p); return inWay(player, q.x, q.z, q.yaw, 1.2); });
      L.stopped = stop;
      if (!stop) L.d += L.speed * dt;
    }
    loads.forEach((L, i) => {
      const a = alongPath(L.path, L.d), y = ground.heightAt(a.x, a.z);
      const m = loadMeshes[i];
      m.position.set(a.x, y, a.z); m.rotation.set(0, a.yaw, 0);
      m.visible = !cam || Math.hypot(cam.x - a.x, cam.z - a.z) < FAR[quality];
    });
    state.positions.length = people.length; state.near = 0; state.far = 0;
    for (const k of kinds) {
      let nNear = 0, nFar = 0;
      for (const p of k.list) {
        let moved = 0;
        // ducked in a fight: down quickly, up slowly; a start (flinch) runs out by itself
        p.duck = p.cower && !p.hidden ? Math.min(1, p.duck + dt / COWER.in) : Math.max(0, p.duck - dt / COWER.out);
        p.flinch = Math.max(0, p.flinch - dt / COWER.flinch);
        const ducked = p.cower || p.duck > 0;
        if (!p.load && p.path) {
          const here = alongPath(p.path, p.d);
          if (inWay(player, here.x, here.z, here.yaw) || p.attend || ducked) p.wait = 0.6; else p.wait = Math.max(0, p.wait - dt);
          if (p.wait <= 0) { p.d += p.speed * dt; moved = p.speed * dt; }
        } else if (p.load && !p.load.stopped) moved = p.load.speed * dt;
        const at = place(p), y = heightOf(p, at.x, at.z);
        state.positions[p.row] = p.hidden ? null : { x: at.x, y, z: at.z };
        if (p.hidden) continue;
        // Spoken to: he turns to face the walker (easing round, and back again after). Not while ducked.
        const keeps = p.act === 'shaduf' || ducked;
        if (p.attend && !keeps) p.faceYaw = Math.atan2(-(p.attend.x - at.x), -(p.attend.z - at.z));
        p.look += ((p.attend && !keeps ? 1 : 0) - p.look) * Math.min(1, dt * 5);
        if (p.look > 0.002) { let dy = p.faceYaw - at.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); at.yaw += dy * p.look; }
        const dist = cam ? Math.hypot(cam.x - at.x, cam.z - at.z) : 30;
        const lod = cam ? lodFor(dist, p.lod, quality) : 'far';
        p.lod = lod;
        if (lod === 'none') continue;
        // ── what he is doing now
        const act0 = ACTS[p.drive?.act ?? p.act] ?? 0;
        const moving = ducked ? false : p.drive?.moving !== undefined ? !!p.drive.moving : p.load ? !p.load.stopped : !!p.path && p.wait <= 0;
        if (p.drive?.moving && !ducked) moved = (p.drive.speed ?? p.speed) * dt;
        p.walked += moved;
        const talking = !!p.attend && !keeps && !DOWN.has(act0);
        const act = talking ? ACTS.talk : act0;
        const c = p.ctx;
        c.t = t; c.gait = p.phase + p.walked / p.stride; c.moving = moving ? 1 : 0; c.rate = p.drive?.rate ?? RATE[act] ?? null;
        if (act0 === ACTS.shaduf) { const cy = (((t / SHADUF_CYCLE + p.phase) % 1) + 1) % 1; c.lift = p.drive?.lift ?? (cy < 0.45 ? cy / 0.45 : cy < 0.6 ? 1 : 1 - (cy - 0.6) / 0.4); }
        // far off, a pose every other frame is plenty
        if (lod === 'far' && dist > 45 && (frame + p.row) % 2 && p.posed) { /* keep last frame's bones */ } else {
          const key = act * 2 + (moving ? 1 : 0);
          if (p.key === null) { p.key = key; p.keyA = key; p.mixT = 1; }
          if (key !== p.key) { p.keyA = p.key; p.key = key; p.mixT = 0; }
          p.mixT = Math.min(1, p.mixT + dt / 0.38);
          const P = poseOf(act, c, p.poseB);
          if (p.mixT < 1) {
            const mv = c.moving; c.moving = p.keyA % 2;
            poseOf(p.keyA >> 1, c, p.poseA); c.moving = mv;
            const u = p.mixT * p.mixT * (3 - 2 * p.mixT);
            mixPose(p.poseA, P, u, P);
          }
          // hands a world's machinery holds (a pump's handle): both go to that point
          const toOwn = (wx, wy, wz) => { const dx = wx - at.x, dz = wz - at.z, cs = Math.cos(-at.yaw), sn = Math.sin(-at.yaw); return [(dx * cs + dz * sn) / p.scale, (wy - y) / p.scale, (-dx * sn + dz * cs) / p.scale]; };
          if (p.drive?.hands && !talking) {
            const h = toOwn(...p.drive.hands), gap = p.drive.gap ?? 0.07, stack = p.drive.stack ?? 0;
            armTo(k.S, P, 1, [h[0] + gap, h[1] + stack, h[2]], [0.8, -0.5, 0.4], [0.5, 0, 0]); armTo(k.S, P, -1, [h[0] - gap, h[1] - stack, h[2]], [-0.8, -0.5, 0.4], [0.5, 0, 0]);
          }
          // ducked (or starting at a bolt): toward the crouch; someone already down on the ground keeps his legs where they are
          const startle = p.flinch > 0 ? COWER.start * Math.sin(Math.PI * (1 - p.flinch)) : 0;
          if (p.duck > 0 || startle > 0) {
            const C = poseOf(ACTS.cower, c, p.poseC ?? (p.poseC = new Float64Array(POSE_SIZE)));
            const u = smooth(p.duck);
            if (u > 0) {
              if (DOWN.has(act0)) { for (let j = 0; j < 3; j++) C[j] = P[j]; for (let j = POSE.legL; j < POSE.prop; j++) C[j] = P[j]; }
              mixPose(P, C, u, P);
            }
            if (startle > u) { const f = (startle - u) / (1 - u); for (let j = POSE.chest; j < POSE.legL; j++) P[j] += (C[j] - P[j]) * f; P[1] -= 0.05 * f * k.S.k; }
          }
          // the head: to whoever is spoken to; a glance at a walker who comes close
          let target = null, much = 0;
          if (p.attend && !keeps) { target = p.attend; much = Math.min(1, p.look * 1.4); }
          const seen = player && !p.attend && !ducked && Math.hypot(player.x - at.x, player.z - at.z) < 4.2 && act !== ACTS.haul;
          p.glance += ((seen ? (WALKS.has(act0) || act0 === ACTS.stand ? 0.6 : 0.3) : 0) - p.glance) * Math.min(1, dt * 2.5);
          if (!target && p.glance > 0.01) { target = player; much = p.glance; }
          if (target) lookToward(k.S, P, toOwn(target.x, (target.y ?? ground.heightAt(target.x, target.z)) + 1.6, target.z), much);
          solve(k.S, P, p.build, bones, 0);
          data.set(bones, (p.row * TEX_W + HEAD) * 4);
          p.posed = true;
        }
        const mesh = lod === 'near' ? k.near : k.far, i = lod === 'near' ? nNear++ : nFar++;
        S3.setScalar(p.scale);
        Q.setFromAxisAngle(UP, at.yaw);
        P3.set(at.x, y, at.z);
        mesh.setMatrixAt(i, M.compose(P3, Q, S3));
        mesh.geometry.attributes.iRow.array[i] = p.row;
      }
      for (const [mesh, n] of [[k.near, nNear], [k.far, nFar]]) {
        mesh.count = n; mesh.visible = n > 0;
        if (n) { mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.iRow.needsUpdate = true; }
      }
      state.near += nNear; state.far += nFar;
    }
    pose.needsUpdate = true;
  }
  update(0, null, null);
  return {
    group, update, count: people.length,
    positions: () => state.positions,
    /** How many are drawn near and far just now. */
    drawn: () => ({ near: state.near, far: state.far }),
    /** Where person i (in core/lore.js rosterOf's order) stands now: {x, y, z, yaw, eye (his eyes' height above his feet, standing)}. */
    where(i) { const p = people[i]; if (!p || p.hidden) return null; const a = place(p); return { x: a.x, y: heightOf(p, a.x, a.z), z: a.z, yaw: a.yaw, eye: p.S.eye[1] * p.scale }; },
    /** Make person i stop and face {x, z} (null lets him go back to his work). */
    attend(i, point) { const p = people[i]; if (p) p.attend = point ? { x: point.x, y: point.y, z: point.z } : null; },
    /**
     * A world's machinery places person i: {y (his feet's height), yaw, act, moving (walking, or treading,
     * now), speed, rate (his work's cycles a second), lift (a shaduf's bucket, 0 down to 1 up), hands ([x, y, z]
     * in the world: what both hands hold, gap: half the distance between them, stack: one above the other by this much)}; null gives him back to his own loop.
     */
    drive(i, how) { const p = people[i]; if (p) p.drive = how ? { ...(p.drive ?? {}), ...how } : null; },
    /** Take person i out of the world (an exposed sneak), or put him back: nobody else's number moves; positions()[i] and where(i) are null while he is out. */
    hide(i, on = true) { const p = people[i]; if (p) { p.hidden = !!on; if (on) { p.attend = null; state.positions[p.row] = null; } } },
    hidden(i) { return !!people[i]?.hidden; },
    /** Who ducks while a fight is near (a Set, or a list, of roster numbers; null or empty: nobody). Everyone else gets up. */
    setCower(set) { const has = set instanceof Set ? (i) => set.has(i) : Array.isArray(set) ? (i) => set.includes(i) : () => false; for (const p of people) p.cower = has(p.row); },
    /** Whether person i is ducked, or still getting up (a world's machinery may stop for him). */
    cowering(i) { const p = people[i]; return !!p && !p.hidden && (p.cower || p.duck > 0); },
    /** A start: person i ducks his head and shoulders for a moment (a bolt stopped short of him) and goes on. */
    flinch(i) { const p = people[i]; if (p && !p.hidden) p.flinch = 1; },
    /**
     * Where a point of person i's bone is now, in the world (for checking): a bone's name (core/pose.js BONES)
     * and a point of the figure's rest pose [x, y, z] (the right wrist at rest is [shoulder, wristY, 0]).
     */
    boneAt(i, bone, rest) {
      const p = people[i]; if (!p) return null;
      const o = (p.row * TEX_W + HEAD + BONE[bone] * 3) * 4, m = data, a = place(p), y = heightOf(p, a.x, a.z);
      let yaw = a.yaw; if (p.look > 0.002) { let dy = p.faceYaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += dy * p.look; }
      const fx = m[o] * rest[0] + m[o + 1] * rest[1] + m[o + 2] * rest[2] + m[o + 3], fy = m[o + 4] * rest[0] + m[o + 5] * rest[1] + m[o + 6] * rest[2] + m[o + 7], fz = m[o + 8] * rest[0] + m[o + 9] * rest[1] + m[o + 10] * rest[2] + m[o + 11];
      const c = Math.cos(yaw), sn = Math.sin(yaw), k = p.scale;
      return { x: a.x + (fx * c + fz * sn) * k, y: y + fy * k, z: a.z + (-fx * sn + fz * c) * k };
    },
    /** A person's skeleton (core/pose.js skeleton), for checking. */
    skeletonOf(i) { return people[i]?.S ?? null; },
    /** A person's looks (core/people.js lookOf), for checking. */
    look(i) { return people[i]?.look_ ?? null; },
    dispose() {
      for (const k of kinds) { k.near.geometry.dispose(); k.far.geometry.dispose(); }
      material.dispose(); depth.dispose(); pose.dispose();
      for (const m of loadMeshes) m.geometry.dispose();
      loadMat.dispose();
    },
  };
}
export { FACES, FACE_COLS };
