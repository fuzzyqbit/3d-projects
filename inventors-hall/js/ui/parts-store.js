// The parts store: a craftsman's cabinet of oak drawers with brass label plates. Each drawer
// opens onto a baize-lined tray of compartments, one a part: a small rendered picture of it, its
// name, its period and a line on what it is for, and the sizes it comes in as brass tokens.
// Choosing a part (or a size) puts it in the inventor's hands.
//
//   createPartsStore({parent, store, onTake, renderer?}) -> {el, open(drawerId), select(key|null), setOpen(bool), dispose()}
//     store: core/store.js storeCatalogue(); onTake(key) when a part or size is chosen.
// The pictures are drawn once each, off screen, by a small renderer of their own, a few a frame.
import * as THREE from 'three';
import { partModel, loadParts } from '../art/parts.js';

const CSS = `
.ips { position: fixed; right: 16px; top: 16px; bottom: 16px; width: min(430px, 44vw); z-index: 6; display: flex; flex-direction: column;
  font: 13px/1.35 Georgia, "Iowan Old Style", "Times New Roman", serif; color: #f1e8d8; pointer-events: auto; transition: transform .35s ease; }
.ips.shut { transform: translateX(calc(100% - 46px)); }
.ips .cab { flex: 1; min-height: 0; display: flex; flex-direction: column; border-radius: 5px; overflow: hidden;
  background: linear-gradient(90deg, rgba(0,0,0,.18), transparent 8%, transparent 92%, rgba(0,0,0,.22)),
    repeating-linear-gradient(92deg, #3b2614 0 7px, #42291a 7px 11px, #36230f 11px 19px, #3f2816 19px 23px);
  border: 1px solid #1c1108; box-shadow: 0 14px 40px rgba(0,0,0,.55), inset 0 0 0 4px #2a1a0c, inset 0 0 0 5px rgba(212,164,90,.35), inset 0 0 30px rgba(0,0,0,.45); }
.ips .head { display: flex; align-items: center; gap: 10px; padding: 11px 14px 9px; border-bottom: 1px solid rgba(0,0,0,.5); box-shadow: 0 1px 0 rgba(212,164,90,.18); }
.ips .plaque { flex: 1; text-align: center; font-variant: small-caps; letter-spacing: .18em; font-size: 14px; color: #2a1a08; padding: 4px 8px; border-radius: 3px;
  background: linear-gradient(180deg, #f0cf86, #c99a4c 45%, #a87a34 55%, #d8b066); box-shadow: inset 0 1px 0 rgba(255,255,255,.5), 0 1px 2px rgba(0,0,0,.6); text-shadow: 0 1px 0 rgba(255,240,200,.5); }
.ips .tog { width: 26px; height: 26px; border-radius: 50%; border: 1px solid #8a6a30; background: radial-gradient(circle at 35% 30%, #f6d690, #a87a34 60%, #6a4a18); color: #2a1a08; cursor: pointer; font: bold 13px Georgia; }
.ips .body { flex: 1; min-height: 0; display: flex; }
.ips .fronts { width: 112px; flex: none; padding: 8px 0 8px 8px; display: flex; flex-direction: column; gap: 6px; overflow-y: auto; }
.ips .front { position: relative; flex: none; height: 56px; border-radius: 3px 0 0 3px; cursor: pointer; transition: transform .25s, filter .25s;
  background: linear-gradient(180deg, rgba(255,255,255,.06), rgba(0,0,0,.18)), repeating-linear-gradient(90deg, #5a3a1e 0 9px, #62401f 9px 13px, #553519 13px 21px);
  box-shadow: inset 0 0 0 1px #24160a, inset 0 2px 0 rgba(255,220,160,.12), 0 2px 4px rgba(0,0,0,.5); }
.ips .front:hover { filter: brightness(1.12); }
.ips .front.on { transform: translateX(8px); filter: brightness(1.22); box-shadow: inset 0 0 0 1px #24160a, 0 0 0 1px rgba(240,200,120,.5), 0 4px 10px rgba(0,0,0,.6); }
.ips .label { position: absolute; left: 9px; right: 9px; top: 7px; height: 26px; border-radius: 2px; display: flex; align-items: center; justify-content: center; text-align: center;
  background: linear-gradient(180deg, #d8b066, #a87a34); padding: 2px; box-shadow: 0 1px 1px rgba(0,0,0,.6); }
.ips .label span { display: block; width: 100%; height: 100%; background: #efe3c6; color: #3a2a14; font-size: 10.5px; line-height: 1.05; display: flex; align-items: center; justify-content: center; border-radius: 1px; font-variant: small-caps; letter-spacing: .02em; }
.ips .pull { position: absolute; left: 50%; bottom: 6px; width: 34px; height: 9px; margin-left: -17px; border-radius: 0 0 9px 9px; border: 2px solid #c99a4c; border-top: none; box-shadow: 0 1px 1px rgba(0,0,0,.6); }
.ips .tray { flex: 1; min-width: 0; margin: 8px 8px 8px 0; border-radius: 0 3px 3px 3px; overflow-y: auto; padding: 8px;
  background: radial-gradient(ellipse at 50% 0%, rgba(255,255,255,.05), transparent 60%), repeating-linear-gradient(45deg, #1f3a2a 0 2px, #22402e 2px 4px);
  box-shadow: inset 0 0 0 1px #0e1a12, inset 0 6px 14px rgba(0,0,0,.55); }
.ips .tray h4 { margin: 0 0 7px; font-weight: normal; font-variant: small-caps; letter-spacing: .14em; color: #d8c08a; font-size: 13px; text-align: center; }
.ips .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
.ips .cell { position: relative; border-radius: 3px; padding: 6px 7px 7px; cursor: pointer; background: linear-gradient(180deg, rgba(255,250,235,.07), rgba(0,0,0,.12));
  box-shadow: inset 0 0 0 1px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.07); transition: background .2s, box-shadow .2s; }
.ips .cell:hover { background: linear-gradient(180deg, rgba(255,250,235,.13), rgba(0,0,0,.08)); }
.ips .cell.sel { box-shadow: inset 0 0 0 1px #e8c27a, 0 0 12px rgba(232,194,122,.35); background: linear-gradient(180deg, rgba(232,194,122,.16), rgba(0,0,0,.05)); }
.ips .pic { height: 92px; display: flex; align-items: center; justify-content: center; }
.ips .pic img, .ips .pic svg { max-width: 100%; max-height: 92px; filter: drop-shadow(0 4px 4px rgba(0,0,0,.55)); }
.ips .pic i { width: 30px; height: 30px; border-radius: 50%; border: 2px solid rgba(232,194,122,.25); border-top-color: rgba(232,194,122,.8); animation: ipsspin 1s linear infinite; }
@keyframes ipsspin { to { transform: rotate(360deg); } }
.ips .nm { font-variant: small-caps; letter-spacing: .04em; color: #f6e6c4; font-size: 13px; line-height: 1.15; margin-top: 2px; }
.ips .pd { font-style: italic; color: #cbb68a; font-size: 11px; margin-top: 1px; }
.ips .fo { font-size: 11px; color: #e4d8bf; opacity: .86; margin-top: 3px; line-height: 1.3; }
.ips .sizes { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 5px; }
.ips .tok { font: 10px/1 -apple-system, "Helvetica Neue", sans-serif; color: #2a1a08; padding: 3px 6px; border-radius: 9px; cursor: pointer; white-space: nowrap;
  background: linear-gradient(180deg, #f0cf86, #b88a3e); box-shadow: inset 0 1px 0 rgba(255,255,255,.45), 0 1px 1px rgba(0,0,0,.6); }
.ips .tok:hover { filter: brightness(1.12); }
.ips .tok.sel { background: linear-gradient(180deg, #fff1c8, #e0b860); box-shadow: 0 0 0 1px #fff1c8, 0 0 8px rgba(255,220,140,.6); }
.ips .src .nm { color: #ffd9a0; }
.ips .foot { padding: 6px 12px 9px; font: 11px/1.3 -apple-system, sans-serif; color: rgba(241,232,216,.6); border-top: 1px solid rgba(0,0,0,.5); box-shadow: inset 0 1px 0 rgba(212,164,90,.12); }
@media (max-height: 560px) { .ips { top: 8px; bottom: 8px; right: 8px; width: min(400px, 58vw); } .ips .front { height: 44px; } .ips .pic { height: 70px; } .ips .fo { display: none; } }
`;

// Engraved little pictures of the power sources (sepia line drawings).
const ICON = {
  worker: '<svg viewBox="0 0 120 92" width="110"><g fill="none" stroke="#e8c27a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="44" cy="16" r="7"/><path d="M44 23 L42 52 M42 52 L32 82 M42 52 L52 82 M43 32 L62 38 L74 30"/><circle cx="84" cy="44" r="16" stroke-dasharray="3 4"/><path d="M84 44 L74 30 M84 44 L104 44 M98 38 L104 44 L98 50"/><path d="M20 86 H110" stroke-width="1.4" opacity=".6"/></g></svg>',
  walker: '<svg viewBox="0 0 120 92" width="110"><g fill="none" stroke="#e8c27a" stroke-width="2.2" stroke-linecap="round"><circle cx="60" cy="46" r="40"/><circle cx="60" cy="46" r="34" opacity=".45"/><circle cx="60" cy="46" r="4"/><circle cx="60" cy="36" r="6"/><path d="M60 42 L60 62 M60 62 L52 76 M60 62 L68 74 M60 48 L70 56"/></g></svg>',
  weight: '<svg viewBox="0 0 120 92" width="110"><g fill="none" stroke="#e8c27a" stroke-width="2.2" stroke-linecap="round"><circle cx="60" cy="14" r="9"/><path d="M60 14 L60 44"/><rect x="44" y="44" width="32" height="30" rx="2"/><path d="M48 50 L72 50" opacity=".5"/><path d="M90 46 L90 76 M84 70 L90 78 L96 70"/></g></svg>',
  water: '<svg viewBox="0 0 120 92" width="110"><g fill="none" stroke="#e8c27a" stroke-width="2.2" stroke-linecap="round"><circle cx="60" cy="36" r="28"/><circle cx="60" cy="36" r="4"/><path d="M60 8 V64 M32 36 H88 M40 16 L80 56 M80 16 L40 56" opacity=".6"/><path d="M8 72 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0"/><path d="M8 82 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" opacity=".6"/></g></svg>',
  wind: '<svg viewBox="0 0 120 92" width="110"><g fill="none" stroke="#e8c27a" stroke-width="2.2" stroke-linecap="round"><path d="M70 46 L70 10 L80 12 L80 44 Z M70 46 L104 46 L102 56 L72 56 Z M70 46 L70 82 L60 80 L60 48 Z M70 46 L36 46 L38 36 L68 36 Z"/><circle cx="70" cy="46" r="3"/><path d="M6 24 q12 -6 24 0 M4 42 q14 -6 28 0 M8 62 q12 -6 24 0" opacity=".7"/></g></svg>',
  steam: '<svg viewBox="0 0 120 92" width="110"><g fill="none" stroke="#e8c27a" stroke-width="2.2" stroke-linecap="round"><path d="M34 70 V38 q0 -14 26 -14 q26 0 26 14 V70 Z"/><path d="M60 24 V10 M60 10 h18"/><path d="M78 6 q6 -4 10 2 q6 -4 10 2" opacity=".7"/><path d="M40 86 q4 -10 8 -4 q4 -12 8 -2 q4 -10 8 0 q4 -12 8 -2 q4 -8 8 4" stroke="#ff9a4a"/><path d="M28 74 H92"/></g></svg>',
};

// ── The pictures ─────────────────────────────────────────────────────────────────────────────
const pictures = new Map(); // partId|key -> data URL
let painter = null;
function getPainter() {
  if (painter) return painter;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 200;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(200, 200, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  // A soft studio: a warm sky above, a dark floor below, for the metal and the varnish to catch.
  const env = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  const pos = sky.geometry.attributes.position, cols = [];
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 10; const k = Math.max(0, y); cols.push(0.25 + 0.9 * k, 0.2 + 0.8 * k, 0.14 + 0.6 * k); }
  sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  env.add(sky);
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  lamp.position.set(4, 6, 4); lamp.lookAt(0, 0, 0); env.add(lamp);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.02).texture;
  scene.add(new THREE.HemisphereLight(0xfff0d8, 0x2a1c10, 0.9));
  const key = new THREE.DirectionalLight(0xfff2dc, 2.6); key.position.set(2.5, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0xc8d8ff, 1.0); rim.position.set(-3, 2, -2.5); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 200);
  painter = { renderer, scene, camera, canvas, queue: [], busy: false };
  return painter;
}
function paint(entry) {
  const P = getPainter();
  let model;
  try { model = partModel(entry.partId, { params: entry.params }); } catch { return null; }
  const obj = model.object3D;
  // Stood the way it is used, then turned three-quarters to the camera.
  const rest = entry.rest ? new THREE.Quaternion(entry.rest.x, entry.rest.y, entry.rest.z, entry.rest.w) : new THREE.Quaternion();
  const holder = new THREE.Group();
  holder.add(obj);
  obj.quaternion.copy(rest);
  holder.rotation.y = -0.6;
  P.scene.add(holder);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const r = Math.max(0.05, 0.5 * Math.hypot(s.x, s.y, s.z));
  const dir = new THREE.Vector3(0.55, 0.5, 1).normalize();
  P.camera.position.copy(c).addScaledVector(dir, (r / Math.tan((P.camera.fov * Math.PI) / 360)) * 1.02);
  P.camera.near = r * 0.05; P.camera.far = r * 20; P.camera.updateProjectionMatrix();
  P.camera.lookAt(c);
  P.renderer.render(P.scene, P.camera);
  const url = P.canvas.toDataURL('image/png');
  P.scene.remove(holder);
  model.dispose?.();
  return url;
}
function paintSoon(entry, img) {
  const id = `${entry.partId}|${JSON.stringify(entry.params || {})}`;
  if (pictures.has(id)) { img(pictures.get(id)); return; }
  const P = getPainter();
  P.queue.push({ entry, id, img });
  if (P.busy) return;
  P.busy = true;
  const tick = () => {
    for (let n = 0; n < 2 && P.queue.length; n++) {
      const job = P.queue.shift();
      if (!pictures.has(job.id)) { const url = paint(job.entry); if (url) pictures.set(job.id, url); }
      if (pictures.has(job.id)) job.img(pictures.get(job.id));
    }
    if (P.queue.length) setTimeout(tick, 16); else P.busy = false;
  };
  // A timer, not animation frames: the pictures come even while the page is behind another.
  loadParts().then(() => setTimeout(tick, 16));
}

export function createPartsStore({ parent = document.body, store, onTake = () => {} } = {}) {
  if (!document.getElementById('ips-css')) { const st = document.createElement('style'); st.id = 'ips-css'; st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div');
  el.className = 'ips';
  el.innerHTML = `<div class="cab"><div class="head"><div class="plaque">The parts cabinet</div><button class="tog" title="Close or open the cabinet">›</button></div>
    <div class="body"><div class="fronts"></div><div class="tray"></div></div>
    <div class="foot">Choose a part and it is in your hands. Sizes are the catalogue's: click a token.</div></div>`;
  parent.appendChild(el);
  const $ = (s) => el.querySelector(s);
  // The cabinet is for clicking, not for looking round the build behind it.
  for (const t of ['pointerdown', 'wheel', 'click']) el.addEventListener(t, (e) => e.stopPropagation());
  let openId = store.drawers[0].id, selected = null;
  const fronts = $('.fronts');
  for (const d of store.drawers) {
    const f = document.createElement('div');
    f.className = 'front';
    f.dataset.id = d.id;
    f.innerHTML = `<div class="label"><span>${d.name}</span></div><div class="pull"></div>`;
    f.onclick = () => { open(d.id); setOpen(true); };
    fronts.appendChild(f);
  }
  $('.tog').onclick = () => setOpen(el.classList.contains('shut'));

  function open(id) {
    openId = id;
    for (const f of fronts.children) f.classList.toggle('on', f.dataset.id === id);
    const d = store.drawers.find((x) => x.id === id);
    const tray = $('.tray');
    tray.innerHTML = `<h4>${d.name}</h4><div class="grid"></div>`;
    const grid = tray.querySelector('.grid');
    for (const e of d.entries) {
      const cell = document.createElement('div');
      cell.className = `cell${e.source ? ' src' : ''}`;
      cell.dataset.key = e.key;
      const sizes = e.sizes.length > 1 ? `<div class="sizes">${e.sizes.map((s) => `<span class="tok" data-key="${s.key}">${s.label}</span>`).join('')}</div>` : '';
      cell.innerHTML = `<div class="pic">${e.source ? ICON[e.source] ?? '' : '<i></i>'}</div><div class="nm">${e.name}</div>${e.period || e.size ? `<div class="pd">${[e.period, e.sizes.length === 1 ? e.size : ''].filter(Boolean).join(' · ')}</div>` : ''}<div class="fo">${e.for}</div>${sizes}`;
      cell.onclick = (ev) => { const k = ev.target.closest('.tok')?.dataset.key ?? e.key; choose(k); };
      grid.appendChild(cell);
      if (!e.source) paintSoon(e, (url) => { const pic = cell.querySelector('.pic'); if (pic) pic.innerHTML = `<img alt="" src="${url}">`; });
    }
    mark();
  }
  // On a small screen the cabinet starts closed and closes again once a part is chosen.
  const small = () => innerWidth < 900;
  function choose(key) { selected = key; mark(); onTake(key); if (small()) setOpen(false); }
  function mark() {
    const base = selected ? store.entries.get(selected) : null;
    for (const c of el.querySelectorAll('.cell')) c.classList.toggle('sel', !!base && (c.dataset.key === selected || c.dataset.key === base.partId && !base.source));
    for (const t of el.querySelectorAll('.tok')) t.classList.toggle('sel', t.dataset.key === selected);
  }
  function setOpen(on) { el.classList.toggle('shut', !on); $('.tog').textContent = on ? '›' : '‹'; }
  open(openId);
  if (small()) setOpen(false);
  return {
    el, open, setOpen,
    select(key) { selected = key; mark(); },
    /** The drawer a key lives in. */
    drawerOf: (key) => store.entries.get(key)?.drawer ?? null,
    dispose() { el.remove(); },
  };
}
