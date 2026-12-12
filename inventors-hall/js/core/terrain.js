// The ground of a world: a height for every point (x, z), made from a short list of features in
// the world's data (docs/js/worlds/<id>.js) and sampled once onto a grid so walking, the camera,
// the people and the drawing all read the same heights cheaply. Pure: no drawing.
//
// A feature is one of (all lengths in metres; `line` is [[x, z], ...]):
//   {kind: 'noise', amp, scale}                     gentle rolling ground (sum of sines, seeded by scale)
//   {kind: 'hill', x, z, r, h, rz?}                  a smooth bump of height h (negative: a hollow), radius r (rz: an oval)
//   {kind: 'slope', from: [x, z], to: [x, z], h0, h1} a ramp: h0 at `from`, h1 at `to`, level beyond either end
//   {kind: 'line', line, profile: [[d, h], ...]}     a profile across a polyline (d its distance from the line,
//                                                    signed: + to the right of travel on the map, x right and z down).
//                                                    Banks, channels, dykes, causeways, terraces. Beyond the
//                                                    profile's ends the end heights hold, so a river bank keeps
//                                                    its river bed all the way out.
//   {kind: 'rect', x0, z0, x1, z1, h, blend?}        a flat area set to h, easing into the ground round it over
//                                                    `blend` metres (a building plot, a yard, a quay); blend may
//                                                    be {x0, x1, z0, z1}, one per side, 0 for a sheer edge
// Features add to the height in order, except 'rect', which sets it. Every world also gets a last
// 'rect' at h = 0 over its room (the original workshop or lab), so benches and the room's floor
// stay exactly at y = 0.

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Signed distance from (x, z) to a polyline: + on the right of travel (x right, z down on the map). */
export function lineDistance(line, x, z) {
  let best = Infinity, sign = 1;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) {
      best = d;
      // which side: the cross product of the segment and the point (a point off an end takes the end's side)
      const c = (x - ax) * -dz + (z - az) * dx;
      sign = c >= 0 ? 1 : -1;
    }
  }
  return best * sign;
}

/** A profile [[d, h], ...] (d ascending) read at d, eased between points, the ends held beyond. */
export function profileAt(profile, d) {
  if (d <= profile[0][0]) return profile[0][1];
  for (let i = 1; i < profile.length; i++) {
    const [d1, h1] = profile[i];
    if (d <= d1) {
      const [d0, h0] = profile[i - 1];
      return h0 + (h1 - h0) * smooth((d - d0) / (d1 - d0 || 1e-9));
    }
  }
  return profile[profile.length - 1][1];
}

function featureHeight(f, x, z, h) {
  switch (f.kind) {
    case 'noise': {
      const s = f.scale ?? 40, k = (2 * Math.PI) / s;
      return h + (f.amp ?? 0.3) * (Math.sin(x * k * 0.71 + 1.3) * Math.sin(z * k * 0.53 + 0.4) * 0.6
        + Math.sin(x * k * 1.37 + z * k * 0.91 + 2.1) * 0.3 + Math.sin(z * k * 2.3 - x * k * 0.4) * 0.1);
    }
    case 'hill': {
      const rz = f.rz ?? f.r, d = Math.hypot((x - f.x) / f.r, (z - f.z) / rz);
      return d >= 1 ? h : h + f.h * 0.5 * (1 + Math.cos(Math.PI * d));
    }
    case 'slope': {
      const [ax, az] = f.from, [bx, bz] = f.to, dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
      if (f.width !== undefined) {
        // a ramp of limited width: full height within width/2 of its axis, easing out over `blend`
        const px = ax + dx * t, pz = az + dz * t, off = Math.hypot(x - px, z - pz), b = f.blend ?? 2;
        const w = 1 - smooth((off - f.width / 2) / b);
        return h + w * (f.h0 + (f.h1 - f.h0) * t);
      }
      return h + f.h0 + (f.h1 - f.h0) * t;
    }
    case 'line': return h + profileAt(f.profile, lineDistance(f.line, x, z));
    case 'rect': {
      // blend: metres, or {x0, x1, z0, z1} per side (0: a sheer edge on that side)
      const b = f.blend ?? 4, bs = typeof b === 'number' ? { x0: b, x1: b, z0: b, z1: b } : b;
      const out = (o, w) => (o <= 0 ? 0 : w > 0 ? o / w : Infinity);
      const u = x < f.x0 ? out(f.x0 - x, bs.x0) : out(x - f.x1, bs.x1), v = z < f.z0 ? out(f.z0 - z, bs.z0) : out(z - f.z1, bs.z1);
      const o = Math.hypot(u, v);
      if (o >= 1) return h;
      return h + (f.h - h) * (1 - smooth(o));
    }
    default: throw new Error(`no ground feature ${f.kind}`);
  }
}

/** The exact height at (x, z) from a feature list over a base height. */
export function exactHeight(features, x, z, base = 0) {
  let h = base;
  for (const f of features) h = featureHeight(f, x, z, h);
  return h;
}

/**
 * A ground: {heightAt(x, z), exact(x, z), cell, extent, flat}. heightAt reads a grid sampled every
 * `cell` metres over `extent` {x0, x1, z0, z1} (bilinear between, exact outside); flat is true for
 * the plain floor at y = 0 that rooms without a world stand on.
 */
export function makeGround({ features = [], base = 0, cell = 1, extent = null } = {}) {
  if (!features.length && !base) {
    const zero = () => 0;
    return { heightAt: zero, exact: zero, slope: () => 0, cell, extent, flat: true };
  }
  const exact = (x, z) => exactHeight(features, x, z, base);
  let grid = null, nx = 0, nz = 0;
  const E = extent;
  function build() {
    nx = Math.floor((E.x1 - E.x0) / cell) + 2; nz = Math.floor((E.z1 - E.z0) / cell) + 2;
    grid = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) grid[j * nx + i] = exact(E.x0 + i * cell, E.z0 + j * cell);
  }
  function heightAt(x, z) {
    if (!E) return exact(x, z);
    if (!grid) build();
    const u = (x - E.x0) / cell, v = (z - E.z0) / cell;
    if (u < 0 || v < 0 || u >= nx - 1 || v >= nz - 1) return exact(x, z);
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = j * nx + i;
    const a = grid[k], b = grid[k + 1], c = grid[k + nx], d = grid[k + nx + 1];
    return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
  }
  /** The steepest rise over the ground at (x, z), as rise over run. */
  const slope = (x, z, e = 0.5) => Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  return { heightAt, exact, slope, cell, extent: E, flat: false, features };
}

/** The plain floor at y = 0, for rooms without a world. */
export const FLAT = makeGround();
