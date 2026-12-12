// Catching gases: Hales's and Priestley's pneumatic trough (a wooden tub of water, or a small trough
// of quicksilver), the tall jar standing upside down in it on its shelf, full of water at the
// start, and the lead pipe through the shelf that leads the gas up into its mouth. As the gas
// bubbles up into the jar, the water inside it falls, exactly by the gas's volume
// (core/vessels.js). The tub, its shelf and pipe, and the jar are the glassware models
// (art/glassware.js 'water-trough' and 'mercury-trough', whose jar is a 'gas-jar' of its own); this
// file draws the water in them and moves the jar.
import * as THREE from 'three';
import { ORDER, glassPair, glassMeshes, mercuryMat } from './glass.js';
import { createLiquid } from './liquid.js';
import { flipProfile, profileOf, pointIn } from './models.js';

function waterSurfaceMaterial(mercury) {
  if (mercury) return mercuryMat();
  return new THREE.MeshPhysicalMaterial({ color: 0x1e2a24, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.62, depthWrite: false, envMapIntensity: 1.5, ior: 1.33 });
}

/**
 * createTrough({over: 'water'|'mercury', model}) on a trough model (render/lab/models.js model()).
 * -> {group, jar (the jar's object3D), jarModel, setGas(ml) (target), gasNow (ml shown), surfaceY,
 * interfaceY(), jarMouth, jarTop, jarCentre, pipeIn, pipeInDir, pipeOut (local to the group),
 * jarPose(up, at), placeJar(up, at), setLifted(up), jarMouthNow(), jarFloorNow(), update(dt, t), dispose()}.
 * The group's origin is the middle of the trough's base on the bench.
 */
export function createTrough({ over = 'water', model: tm }) {
  const mercury = over === 'mercury';
  const group = new THREE.Group();
  group.name = `trough-${over}`;
  group.add(tm.object3D);
  const P = tm.points, jm = tm.jar, jar = jm.object3D;
  const at = (p) => pointIn(tm, p, group);
  const { w: iw, d: id, y0 } = tm.inner;
  const depth = P.water.y;
  // The water (or quicksilver) in the tub, dark over the tub's dark floor, with a slow swell on its face.
  const surfMat = waterSurfaceMaterial(mercury);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(iw, id, 24, 16).rotateX(-Math.PI / 2), surfMat);
  surface.position.y = depth;
  surface.renderOrder = ORDER.liquid;
  surface.userData.noShadow = true;
  tm.object3D.add(surface);
  // The dark floor of the tub reads as depth under it.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(iw, id).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: mercury ? 0x6a6e74 : 0x16140f, roughness: 0.9 }));
  floor.position.y = y0 + 0.001;
  tm.object3D.add(floor);

  // In the jar's own frame (its mouth at y = 0, its closed end up at jarH): the water it holds up,
  // from the mouth to the top less the gas, and a coloured gas showing faintly above it.
  const inner = profileOf(jm.liquids.main);
  const h = jm.jarH, r = jm.jarRadius;
  const column = createLiquid(inner, {});
  column.setColour(mercury ? 0xc5ccd6 : 0xbfd4cf, { clear: true, now: true });
  column.setMercury(mercury);
  jar.add(column.group);
  const capacity = jm.liquids.main.capacity_mL;
  const gasMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  const gasBody = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.001, r - 0.001, 1, 32, 1, false).translate(0, -0.5, 0), gasMat);
  gasBody.renderOrder = ORDER.inside;
  gasBody.position.y = h - 0.001;
  jar.add(gasBody);
  // Liquid poured in while it stands mouth up lies against its closed end.
  const inJar = createLiquid(flipProfile(inner), {});
  inJar.group.rotation.x = Math.PI; inJar.group.position.y = h;
  inJar.group.visible = false;
  jar.add(inJar.group);
  let gasWant = 0, gasNow = 0, gasOpacity = 0, lifted = false, inJarMl = 0;
  const levelFor = (ml) => Math.max(inner[0][1] + 0.001, column.levelFor(Math.max(0, capacity - ml)));
  column.setLevel(levelFor(0));
  const mouth = at(P.jarMouth);
  return {
    group, jar, jarModel: jm, over, jarH: h, jarRadius: r, capacity,
    jarMouth: mouth, jarTop: at(P.jarTop),
    jarCentre: mouth.clone().lerp(at(P.jarTop), 0.55),
    pipeIn: at(P.pipeIn), pipeOut: at(P.pipeOut),
    pipeInDir: at({ x: P.pipeIn.x + P.pipeInDir.x, y: P.pipeIn.y + P.pipeInDir.y, z: P.pipeIn.z + P.pipeInDir.z }).sub(at(P.pipeIn)).normalize(),
    surfaceY: depth,
    /** The jar's place: on the shelf, or stood mouth up with its foot at `at` (the group's frame). */
    jarPose: (up, p = null) => tm.jarPose(up, p),
    placeJar: (up, p = null) => tm.placeJar(up, p),
    /** Where the jar's mouth and the inside of its closed end are now (the group's frame). */
    jarMouthNow: () => pointIn(jm, jm.points.mouth, group),
    jarFloorNow: () => pointIn(jm, jm.points.top, group),
    /** The jar lifted out (mouth up, on the bench): the water it held stays in the trough. */
    setLifted(up) { column.group.visible = !up; gasBody.visible = !up; lifted = up; inJar.group.visible = up && inJarMl > 0; },
    /** What has been poured into the jar while it stands mouth up. */
    setJarLiquid(ml, hex, opts = {}) { inJarMl = ml; inJar.setMl(ml); inJar.setColour(hex, opts); inJar.group.visible = lifted && ml > 0; },
    /** Where the gas meets the water in the jar (bubbles stop here), while it stands on the shelf. */
    interfaceY: () => mouth.y + column.level,
    within: () => r * 0.9, cx: mouth.x, cz: mouth.z,
    get gasNow() { return gasNow; }, get gasWant() { return gasWant; },
    /** More gas than the jar holds (the free lab can make more): the rest bubbles out round its mouth. */
    overflowing: () => gasNow >= capacity - 1,
    setGas(ml, { now = false, colour = null } = {}) {
      gasWant = Math.max(0, ml);
      if (now) { gasNow = gasWant; column.setLevel(levelFor(gasNow)); }
      if (colour) { gasMat.color.set(colour); gasOpacity = 0.22; } else gasOpacity = 0;
    },
    /** Tint the water left in the jar (limewater clouding). */
    setWater(hex, opts) { column.setColour(hex, opts); },
    /** ml a second the shown gas can follow the target (the collecting rate). */
    update(dt, t, rate = 400) {
      if (gasNow !== gasWant) {
        const step = rate * dt;
        gasNow = Math.abs(gasWant - gasNow) <= step ? gasWant : gasNow + Math.sign(gasWant - gasNow) * step;
        column.setLevel(levelFor(gasNow));
      }
      column.update(dt, t);
      inJar.update(dt, t);
      const gh = Math.max(0.0001, h - column.level);
      gasBody.scale.y = gh; gasMat.opacity += (gasOpacity * Math.min(1, gasNow / 200) - gasMat.opacity) * Math.min(1, dt * 2);
      gasBody.visible = !lifted && gasMat.opacity > 0.005;
      if (!mercury) {
        const p = surface.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, Math.sin(x * 40 + t * 1.3) * 0.0006 + Math.sin(z * 55 - t * 1.7) * 0.0005); }
        p.needsUpdate = true; surface.geometry.computeVertexNormals();
      }
    },
    dispose() { column.dispose(); inJar.dispose(); gasMat.dispose(); gasBody.geometry.dispose(); if (!mercury) surfMat.dispose(); surface.geometry.dispose(); floor.material.dispose(); floor.geometry.dispose(); },
  };
}

/** Straight runs between the points with rounded bends at the corners, as bent glass tubing is. */
export function bentPath(points, bend = 0.03) {
  const path = new THREE.CurvePath();
  let from = points[0].clone();
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (i === points.length - 1) { path.add(new THREE.LineCurve3(from, p.clone())); break; }
    const n = points[i + 1];
    const a = p.clone().sub(from), b = n.clone().sub(p);
    const r = Math.min(bend, a.length() * 0.45, b.length() * 0.45);
    const p0 = p.clone().addScaledVector(a.normalize(), -r), p2 = p.clone().addScaledVector(b.normalize(), r);
    path.add(new THREE.LineCurve3(from, p0));
    path.add(new THREE.QuadraticBezierCurve3(p0, p.clone(), p2));
    from = p2;
  }
  return path;
}

/** A glass delivery pipe along points (local space), bent at each corner. {group, curve, dispose()}. */
export function createPipe(points, { radius = 0.0035, tint = 0xdcebe0 } = {}) {
  const curve = bentPath(points);
  const geo = new THREE.TubeGeometry(curve, 120, radius, 10, false);
  const pair = glassPair({ tint, edge: 0.7, base: 0.08 });
  const g = glassMeshes(geo, pair);
  return { group: g, curve, dispose() { geo.dispose(); pair.back.dispose(); pair.front.dispose(); } };
}
