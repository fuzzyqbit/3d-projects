// Small helpers for textures painted in code on canvases (glows, puffs, the portal's views).
// Nothing is downloaded. Every painter is seeded, so the hall looks the same every run.
// (Adapted from Boarding Party's paint.js.)
import * as THREE from 'three';

/** A seeded random number generator: rng(seed)() gives 0..1. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function canvasTexture(size, draw, { repeat = 1, srgb = true, wrap = true, aniso = 4, h } = {}) {
  const c = document.createElement('canvas');
  c.width = size; c.height = h ?? size;
  const g = c.getContext('2d');
  draw(g, size, h ?? size);
  const t = new THREE.CanvasTexture(c);
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.repeat.set(repeat, repeat);
  return t;
}

/** A soft round glow, white on black, for additive sprites (lamp halos, flares). */
export const glowTex = () => canvasTexture(128, (g, n) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
  const rad = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  rad.addColorStop(0, 'rgba(255,255,255,1)'); rad.addColorStop(0.2, 'rgba(255,255,255,0.6)');
  rad.addColorStop(0.5, 'rgba(255,255,255,0.14)'); rad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rad; g.fillRect(0, 0, n, n);
}, { wrap: false });
