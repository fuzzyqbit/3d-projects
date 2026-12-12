// Where an order to the squad went: a ring on the ground that pings out and fades, with a thin
// beam above it. Brass for "go there", the blaster's blue round a Collector for "all on my target"
// (it follows the Collector). Drawing only: it reads field.squadOrder, set by combat/squad.js as
// {kind: 'move', pos, at} or {kind: 'focus', target, at}. (After Boarding Party's render/orders.js.)
import * as THREE from 'three';

const LIFE = 2.2; // seconds the marker shows
export const ORDER_COLOURS = Object.freeze({ move: 0xf0c060, focus: 0x7fdcff });

export function createOrderMarker(scene) {
  const group = new THREE.Group();
  group.name = 'order-marker';
  group.visible = false;
  const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, fog: false });
  const ringGeo = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, mat(ORDER_COLOURS.move, 0.9));
  const pulse = new THREE.Mesh(ringGeo, mat(ORDER_COLOURS.move, 0.6));
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20).rotateX(-Math.PI / 2), mat(ORDER_COLOURS.move, 0.9));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8, 1, true).translate(0, 0.5, 0), mat(ORDER_COLOURS.move, 0.5));
  for (const m of [ring, pulse, dot, beam]) { m.userData.noShadow = true; m.renderOrder = 5; group.add(m); }
  scene.add(group);
  let shown = null;

  return {
    group,
    sync(field) {
      const order = field.squadOrder;
      const age = order ? field.time - order.at : Infinity;
      if (!order || age > LIFE || age < 0) { group.visible = false; shown = null; return; }
      const focus = order.kind === 'focus';
      const at = focus ? (order.target?.alive ? order.target.pos : null) : order.pos;
      if (!at) { group.visible = false; return; }
      group.visible = true;
      if (shown !== order) {
        shown = order;
        for (const m of [ring, pulse, dot, beam]) m.material.color.setHex(ORDER_COLOURS[order.kind] ?? ORDER_COLOURS.move);
      }
      const r = focus ? Math.max(0.8, (order.target?.radius ?? 0.5) * 1.8) : 0.9;
      // On the ground as it really lies there (a bank, a quay), a hand's breadth up.
      const y = at.y ?? field.collider?.ground?.heightAt?.(at.x, at.z) ?? 0;
      group.position.set(at.x, y + 0.06, at.z);
      const fade = Math.min(1, (LIFE - age) / 0.6);
      const k = (age % 0.7) / 0.7; // the ping: a ring running out, every 0.7 s
      ring.scale.setScalar(r * (1 + 0.15 * Math.sin(age * 9)));
      pulse.scale.setScalar(r * (1 + k * 1.8));
      pulse.material.opacity = 0.6 * (1 - k) * fade;
      ring.material.opacity = 0.9 * fade;
      dot.material.opacity = focus ? 0 : 0.9 * fade;
      beam.scale.set(1, focus ? 0.001 : 3.2 * Math.min(1, age * 4), 1);
      beam.material.opacity = focus ? 0 : 0.5 * fade;
    },
    dispose() {
      group.removeFromParent();
      ringGeo.dispose(); dot.geometry.dispose(); beam.geometry.dispose();
      for (const m of [ring, pulse, dot, beam]) m.material.dispose();
    },
  };
}
