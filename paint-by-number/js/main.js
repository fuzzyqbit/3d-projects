import { parsePicture, newProgress, fill, remaining, nextColor, isComplete, percent } from "./logic.js";

const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const KEY = "paintbynumber.v1";

let pictures = [];
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { saved = {}; }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

let cur = null; // { pic, g, p, color, paths: [], view: {x,y,k} }

const el = (name, attrs = {}) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const isLight = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 175; };

async function start() {
  pictures = await (await fetch("pictures.json")).json();
  renderGallery();
}

function progressOf(pic) {
  const g = parsePicture(pic);
  const s = saved[pic.id];
  return { g, p: Array.isArray(s) && s.length === g.regions.length ? s : newProgress(g) };
}

// A washed-out grey version of a colour, so unpainted pictures are still recognisable in the gallery.
function grey(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lum = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
  const v = Math.round(150 + lum * 0.4);
  return `rgb(${v},${v},${v})`;
}

function thumb(g, p) {
  const svg = el("svg", { viewBox: `0 0 ${g.w} ${g.h}` });
  g.regions.forEach((r, i) => {
    const fillColor = p[i] ? g.palette[r.c] : grey(g.palette[r.c]);
    svg.appendChild(el("path", { d: r.d, "fill-rule": "evenodd", fill: fillColor, stroke: fillColor, "stroke-width": ".6" }));
  });
  return svg;
}

// Pictures are drawn as they come near the screen: well over a hundred at once would make the gallery crawl.
const nearby = new IntersectionObserver((seen) => {
  for (const e of seen) if (e.isIntersecting) { nearby.unobserve(e.target); e.target.draw(); }
}, { rootMargin: "600px" });

function renderGallery() {
  nearby.disconnect();
  const grid = $("grid"); grid.textContent = "";
  for (const pic of pictures) {
    const { g, p } = progressOf(pic);
    const card = document.createElement("button"); card.className = "card";
    const art = document.createElement("div"); art.className = "art";
    art.draw = () => art.appendChild(thumb(g, p));
    card.appendChild(art); nearby.observe(art);
    const name = document.createElement("div"); name.className = "name"; name.textContent = pic.name;
    const meta = document.createElement("div"); meta.className = "meta";
    if (isComplete(g, p)) { meta.textContent = "Finished ✓"; meta.classList.add("done"); }
    else meta.textContent = percent(g, p) ? percent(g, p) + "% painted" : g.palette.length + " colours";
    card.append(name, meta);
    card.onclick = () => open(pic);
    grid.appendChild(card);
  }
  $("gallery").hidden = false; $("play").hidden = true;
}

function open(pic) {
  const { g, p } = progressOf(pic);
  cur = { pic, g, p, color: 0, paths: [], texts: [], view: { x: 0, y: 0, k: 1 } };
  cur.color = Math.max(0, nextColor(g, p, 0));
  $("title").textContent = pic.name;
  $("gallery").hidden = true; $("play").hidden = false; $("done").hidden = true;
  buildArt(); buildPalette(); refresh();
}

function buildArt() {
  const svg = $("art"); svg.textContent = ""; svg.classList.remove("finished");
  svg.setAttribute("viewBox", `0 0 ${cur.g.w} ${cur.g.h}`);
  const world = el("g", { id: "world" });
  const labels = el("g");
  cur.g.regions.forEach((r, i) => {
    const path = el("path", { d: r.d, "fill-rule": "evenodd" });
    path.dataset.i = i; world.appendChild(path); cur.paths[i] = path;
    const size = Math.max(5, Math.min(18, r.lr * 1.15));
    const t = el("text", { x: r.lx, y: r.ly, "font-size": size.toFixed(1) });
    t.textContent = r.c + 1; labels.appendChild(t); cur.texts[i] = t;
  });
  world.appendChild(labels); svg.appendChild(world);
  cur.view = { x: 0, y: 0, k: 1 }; applyView();
}

function applyView() {
  const v = cur.view, g = cur.g;
  const s = $("art").getBoundingClientRect();
  const base = Math.min(s.width / g.w, s.height / g.h);
  // keep the picture on screen
  const maxX = (g.w * v.k - g.w) * 0.5 + 40, maxY = (g.h * v.k - g.h) * 0.5 + 40;
  v.x = Math.max(-maxX, Math.min(maxX, v.x)); v.y = Math.max(-maxY, Math.min(maxY, v.y));
  const cx = g.w / 2, cy = g.h / 2;
  $("world").setAttribute("transform", `translate(${cx + v.x} ${cy + v.y}) scale(${v.k}) translate(${-cx} ${-cy})`);
  // numbers are only worth showing once the shape is big enough on screen
  const px = base * v.k;
  cur.g.regions.forEach((r, i) => { cur.texts[i].style.display = !cur.p[i] && r.lr * px >= 4.2 ? "" : "none"; });
}

function buildPalette() {
  const pal = $("palette"); pal.textContent = "";
  cur.g.palette.forEach((hex, c) => {
    const b = document.createElement("button"); b.className = "sw" + (isLight(hex) ? " light" : ""); b.style.background = hex;
    const n = document.createElement("span"); n.className = "n"; n.textContent = c + 1;
    const left = document.createElement("span"); left.className = "left";
    b.append(n, left); b.onclick = () => { cur.color = c; refresh(); };
    pal.appendChild(b);
  });
}

function refresh() {
  const { g, p } = cur;
  const left = remaining(g, p);
  [...$("palette").children].forEach((b, c) => {
    b.classList.toggle("sel", c === cur.color);
    b.classList.toggle("empty", left[c] === 0);
    b.querySelector(".left").textContent = left[c] || "✓";
    b.querySelector(".left").style.background = left[c] ? "" : "#2e9e5b";
  });
  g.regions.forEach((r, i) => {
    const path = cur.paths[i];
    if (p[i]) { path.setAttribute("class", "filled"); path.setAttribute("fill", g.palette[r.c]); path.setAttribute("stroke", g.palette[r.c]); }
    else { path.setAttribute("class", "open" + (r.c === cur.color ? " glow" : "")); path.removeAttribute("fill"); path.removeAttribute("stroke"); }
  });
  $("pct").textContent = percent(g, p) + "%";
  applyView();
}

function paint(i) {
  const { g } = cur;
  const next = fill(g, cur.p, i, cur.color);
  if (next === cur.p) { // wrong colour: nudge
    const path = cur.paths[i]; path.classList.remove("blink"); void path.getBBox(); path.classList.add("blink");
    return;
  }
  cur.p = next; saved[cur.pic.id] = next; persist();
  const c = nextColor(g, next, cur.color);
  if (c >= 0) cur.color = c;
  refresh();
  if (isComplete(g, next)) finish();
}

function finish() {
  $("art").classList.add("finished");
  setTimeout(() => { $("doneName").textContent = cur.pic.name; $("done").hidden = false; }, 900);
}

// ---------------------------------------------------------------- touch: tap to paint, drag to move, pinch to zoom
const pointers = new Map();
let gesture = null;
const stage = $("stage");
function toWorld(clientX, clientY) { return { x: clientX, y: clientY }; }

stage.addEventListener("pointerdown", (e) => {
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
  gesture = { moved: false, target: e.target, startView: { ...cur.view }, dist: dist(), mid: mid(), multi: pointers.size > 1 };
  if (pointers.size > 1) gesture.multi = true;
});
stage.addEventListener("pointermove", (e) => {
  const pt = pointers.get(e.pointerId); if (!pt || !gesture) return;
  pt.x = e.clientX; pt.y = e.clientY;
  const s = $("art").getBoundingClientRect();
  const base = Math.min(s.width / cur.g.w, s.height / cur.g.h);
  if (pointers.size >= 2) {
    gesture.multi = true; gesture.moved = true;
    const d = dist(), m = mid();
    const k = Math.max(1, Math.min(8, gesture.startView.k * (d / gesture.dist)));
    cur.view.k = k;
    cur.view.x = gesture.startView.x + (m.x - gesture.mid.x) / base;
    cur.view.y = gesture.startView.y + (m.y - gesture.mid.y) / base;
    applyView();
  } else if (!gesture.multi) {
    const dx = e.clientX - pt.sx, dy = e.clientY - pt.sy;
    if (!gesture.moved && Math.hypot(dx, dy) > 8) gesture.moved = true;
    if (gesture.moved) { cur.view.x = gesture.startView.x + dx / base; cur.view.y = gesture.startView.y + dy / base; applyView(); }
  }
});
const end = (e) => {
  const pt = pointers.get(e.pointerId); if (!pt) return;
  pointers.delete(e.pointerId);
  if (gesture && !gesture.moved && !gesture.multi && e.type === "pointerup") {
    const t = document.elementFromPoint(e.clientX, e.clientY);
    const i = t && t.dataset && t.dataset.i;
    if (i !== undefined && i !== "") paint(+i);
  }
  if (pointers.size === 0) gesture = null;
  else if (gesture) { gesture.startView = { ...cur.view }; gesture.dist = dist(); gesture.mid = mid(); for (const q of pointers.values()) { q.sx = q.x; q.sy = q.y; } }
};
stage.addEventListener("pointerup", end);
stage.addEventListener("pointercancel", end);
function dist() { const a = [...pointers.values()]; return a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1 : 1; }
function mid() { const a = [...pointers.values()]; return a.length > 1 ? { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 } : { x: a[0] ? a[0].x : 0, y: a[0] ? a[0].y : 0 }; }
stage.addEventListener("wheel", (e) => { e.preventDefault(); cur.view.k = Math.max(1, Math.min(8, cur.view.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); applyView(); }, { passive: false });
addEventListener("resize", () => { if (cur && !$("play").hidden) applyView(); });

$("back").onclick = () => { renderGallery(); };
$("again").onclick = () => { renderGallery(); };
$("hint").onclick = () => {
  const i = cur.g.regions.findIndex((r, k) => !cur.p[k] && r.c === cur.color);
  if (i < 0) return;
  const r = cur.g.regions[i];
  cur.view = { x: (cur.g.w / 2 - r.lx) * 2.5, y: (cur.g.h / 2 - r.ly) * 2.5, k: 2.5 }; applyView();
  const path = cur.paths[i]; path.classList.remove("blink"); void path.getBBox(); path.classList.add("blink");
};
$("reset").onclick = () => {
  if (!confirm("Start this picture over?")) return;
  cur.p = newProgress(cur.g); delete saved[cur.pic.id]; persist();
  cur.color = 0; $("done").hidden = true; $("art").classList.remove("finished"); refresh();
};

start();
