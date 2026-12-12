// The background people's looks and levels of detail (render/world-kit/people.js): who is tall or
// broad, old or young, what colours they wear, which face and hair they have, and how near one must be
// to be drawn in full. Pure: no three.js, so it is tested in node.

/** Within this distance of the camera a person is drawn in full detail; beyond PEOPLE_FAR not at all. */
export const PEOPLE_NEAR = Object.freeze({ high: 22, low: 10 });
export const PEOPLE_FAR = Object.freeze({ high: 150, low: 80 });
const NEAR_SLACK = 1.5, FAR_SLACK = 4;

/**
 * The level of detail for someone `dist` metres from the camera: 'near', 'far' or 'none'. `prev` (what
 * he was drawn as last frame) keeps him there until he is clearly past the line, so nobody flickers.
 */
export function lodFor(dist, prev = null, quality = 'high') {
  const near = PEOPLE_NEAR[quality] ?? PEOPLE_NEAR.high, far = PEOPLE_FAR[quality] ?? PEOPLE_FAR.high;
  if (dist > far + (prev && prev !== 'none' ? FAR_SLACK : 0)) return 'none';
  if (dist < near + (prev === 'near' ? NEAR_SLACK : 0)) return 'near';
  return 'far';
}

// The painted faces (render/world-kit/face-atlas.js draws them in this order, FACE_COLS to a row).
export const FACE_COLS = 4;
export const FACES = Object.freeze([
  { sex: 'man', age: 'young', eyes: 'dark' }, { sex: 'man', age: 'adult', eyes: 'dark' }, { sex: 'man', age: 'adult', eyes: 'dark', stubble: 1 }, { sex: 'man', age: 'old', eyes: 'dark' },
  { sex: 'woman', age: 'young', eyes: 'dark' }, { sex: 'woman', age: 'adult', eyes: 'dark' }, { sex: 'woman', age: 'old', eyes: 'dark' }, { sex: 'man', age: 'adult', eyes: 'dark', heavy: 1 },
  { sex: 'man', age: 'young', eyes: 'dark', kohl: 1 }, { sex: 'man', age: 'adult', eyes: 'dark', kohl: 1 }, { sex: 'woman', age: 'young', eyes: 'dark', kohl: 1 }, { sex: 'woman', age: 'adult', eyes: 'dark', kohl: 1 },
  { sex: 'man', age: 'adult', eyes: 'light' }, { sex: 'man', age: 'old', eyes: 'light' }, { sex: 'woman', age: 'young', eyes: 'light' }, { sex: 'woman', age: 'adult', eyes: 'light' },
]);
const AGES = ['young', 'adult', 'old'];
export const ageClass = (age) => (age < 0.3 ? 'young' : age > 0.75 ? 'old' : 'adult');

/** The faces a person may have: by sex and age, with kohl only where it was worn, light eyes only where they are found. */
export function facesFor(sex, age, { kohl = false, eyes = 'dark' } = {}) {
  const cls = ageClass(age);
  const fits = (f, a) => f.sex === sex && f.age === a && !!f.kohl === !!kohl && (eyes === 'mixed' || f.eyes === 'dark');
  let out = FACES.map((f, i) => (fits(f, cls) ? i : -1)).filter((i) => i >= 0);
  // kohl is painted only on the young and the grown: the old of Egypt take the plain old face
  if (!out.length) out = FACES.map((f, i) => (f.sex === sex && f.age === cls && !f.kohl && (eyes === 'mixed' || f.eyes === 'dark') ? i : -1)).filter((i) => i >= 0);
  if (!out.length) out = FACES.map((f, i) => (f.sex === sex && !f.kohl ? i : -1)).filter((i) => i >= 0);
  return out;
}

const hexRgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const rgbHex = (c) => (Math.round(Math.min(1, Math.max(0, c[0])) * 255) << 16) | (Math.round(Math.min(1, Math.max(0, c[1])) * 255) << 8) | Math.round(Math.min(1, Math.max(0, c[2])) * 255);
/** A colour (0xrrggbb) lightened or darkened by k, and drawn toward `to` by u. */
export function shade(hex, k = 1, to = null, u = 0) {
  const c = hexRgb(hex), t = to === null ? c : hexRgb(to);
  return rgbHex([(c[0] + (t[0] - c[0]) * u) * k, (c[1] + (t[1] - c[1]) * u) * k, (c[2] + (t[2] - c[2]) * u) * k]);
}
const GREY = 0xb4b0a8;
const pick = (r, list) => list[Math.min(list.length - 1, Math.floor(r() * list.length))];
const asList = (v, fallback) => (Array.isArray(v) ? (v.length ? v : fallback) : v === undefined || v === null ? fallback : [v]);

/** An alternative of an option group by its weights: {name: w | [young, adult, old]}. */
export function chooseOption(r, weights, age = 0.4) {
  const a = AGES.indexOf(ageClass(age)), names = Object.keys(weights);
  const w = names.map((n) => { const v = weights[n]; return Math.max(0, Array.isArray(v) ? v[a] : v); });
  const sum = w.reduce((s, v) => s + v, 0);
  if (sum <= 0) return names[0] ?? null;
  let x = r() * sum;
  for (let i = 0; i < names.length; i++) { x -= w[i]; if (x <= 0) return names[i]; }
  return names[names.length - 1];
}

/**
 * One person's looks, from a seeded random r():
 *   {sex, age, scale (height), build {girth, shoulders, hips, head}, skin, cloth, cloth2, cloth3, hair
 *    (0xrrggbb), face (an index into FACES), options {group: name}}
 * figure: {sex, options: {group: [{name, bit}]}, weights: {group: {name: w}}} (a figure's userData.figure);
 * palette: {skins, cloths, cloths2, cloths3, hairs, kohl, eyes, old (the share of old people)};
 * def: the person's own choices (skin, cloth, cloth2, cloth3, hair, age, scale, girth, looks: {group: name}).
 */
export function lookOf(r, figure = {}, palette = {}, def = {}) {
  const sex = figure.sex ?? 'man';
  const oldShare = palette.old ?? 0.18;
  const a = r(), age = def.age ?? (a < oldShare ? 0.8 + 0.2 * r() : a < oldShare + 0.3 ? 0.08 + 0.2 * r() : 0.32 + 0.4 * r());
  const cls = ageClass(age);
  const scale = def.scale ?? (0.955 + 0.095 * r()) * (cls === 'old' ? 0.985 : 1);
  const g = r(), girth = def.girth ?? (cls === 'young' ? 0.92 + 0.14 * g : cls === 'old' ? 0.93 + 0.24 * g * g + 0.02 : 0.94 + 0.2 * g * g + 0.02);
  const build = { girth, shoulders: 0.96 + 0.08 * r(), hips: 0.97 + 0.07 * r(), head: [0.97 + 0.06 * r(), 0.975 + 0.05 * r(), 0.98 + 0.04 * r()] };
  const skins = asList(palette.skins, [0xc89878]);
  const skin = def.skin ?? shade(pick(r, skins), 0.95 + 0.1 * r());
  const cloths = asList(palette.cloths, [0xd8ccb2]), cloths2 = asList(palette.cloths2, cloths), cloths3 = asList(palette.cloths3, [0x2a2420, 0x3a3028, 0x4a4036]);
  const cloth = def.cloth ?? shade(pick(r, cloths), 0.93 + 0.12 * r());
  let c2 = pick(r, cloths2);
  if (cloths2.length > 1 && c2 === cloth) c2 = cloths2[(cloths2.indexOf(c2) + 1) % cloths2.length];
  const cloth2 = def.cloth2 ?? shade(c2, 0.93 + 0.12 * r());
  const cloth3 = def.cloth3 ?? shade(pick(r, cloths3), 0.92 + 0.14 * r());
  // hair: the person's own, greying with age
  const hairs = asList(palette.hairs, [0x241c16]);
  const grey = cls === 'old' ? 0.55 + 0.45 * r() : age > 0.6 ? 0.25 * r() : 0;
  const base = def.hair ?? shade(pick(r, hairs), 0.9 + 0.25 * r());
  const hair = def.hair !== undefined && def.hair !== null && cls !== 'old' ? base : shade(base, 1, GREY, grey);
  const faces = facesFor(sex, age, palette), face = def.face ?? pick(r, faces);
  const options = {};
  for (const group of Object.keys(figure.options ?? {})) {
    if (group === 'item') continue;
    const names = figure.options[group].map((e) => e.name);
    const w = figure.weights?.[group] ?? Object.fromEntries(names.map((n) => [n, 1]));
    const want = def.looks?.[group];
    options[group] = want !== undefined && names.includes(want) ? want : chooseOption(r, Object.fromEntries(names.map((n) => [n, w[n] ?? 0])), age);
  }
  return { sex, age, scale, build, skin, cloth, cloth2, cloth3, hair, face, options };
}

/** How alike two people look (0..5): the same cloth, hair colour, face, hair style, hat. */
export function alike(a, b) {
  const near = (x, y) => { const p = hexRgb(x), q = hexRgb(y); return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 0.1; };
  let n = 0;
  if (near(a.cloth, b.cloth)) n++;
  if (near(a.hair, b.hair)) n++;
  if (a.face === b.face) n++;
  if ((a.options.hair ?? '') === (b.options.hair ?? '') && (a.options.beard ?? '') === (b.options.beard ?? '')) n++;
  if ((a.options.hat ?? '') === (b.options.hat ?? '') && near(a.cloth3, b.cloth3)) n++;
  return n;
}
/**
 * Looks for a whole crowd of one kind of figure: each drawn afresh until it is not a copy of the few
 * before it (at most two things alike with the last, and never all the same as any of the last three).
 */
export function looksFor(r, figure, palette, defs) {
  const out = [];
  for (const def of defs) {
    let best = null, bestScore = Infinity;
    for (let tries = 0; tries < 8; tries++) {
      const L = lookOf(r, figure, palette, def);
      const score = out.slice(-3).reduce((s, q, i, arr) => Math.max(s, alike(L, q) + (i === arr.length - 1 ? 0.5 : 0)), 0);
      if (score < bestScore) { best = L; bestScore = score; }
      if (score <= 2.5) break;
    }
    out.push(best);
  }
  return out;
}

/** The option bits a look shows of a figure, with the thing carried (an item's name) if any. */
export function optionMask(figure, look, item = null) {
  let mask = 0;
  for (const [group, name] of Object.entries(look.options ?? {})) { const o = figure.options?.[group]?.find((e) => e.name === name); if (o?.bit) mask += 2 ** (o.bit - 1); }
  const it = item ? figure.items?.[item] : null;
  if (it?.bit) mask += 2 ** (it.bit - 1);
  return mask;
}
