import { SIZE, emptyBoard, canPlace, place, clearLines, scoreFor, dealHand, isGameOver } from "./logic.js";

const $ = (id) => document.getElementById(id);
const boardEl = $("board"), trayEl = $("tray");
const KEY = "blockpuzzle.state.v1", BEST = "blockpuzzle.best.v1";

let state;            // { board, hand, score, combo }
let best = Number(localStorage.getItem(BEST)) || 0;
let busy = false;     // true while a clear animation plays
const cellEls = [];

// ---------- sizing ----------
function fit() {
  const w = window.innerWidth - 24;
  const h = window.innerHeight - 190;   // header, tray, button and padding
  const cell = Math.max(24, Math.floor(Math.min((w - 27) / 8, (h - 27) / 11.4)));
  document.documentElement.style.setProperty("--cell", cell + "px");
}
const cellSize = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--cell"));

// ---------- state ----------
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.board?.length === SIZE && Array.isArray(s.hand) && s.hand.length === 3) return s;
  } catch {}
  return null;
}
function newGame() {
  const board = emptyBoard();
  state = { board, hand: dealHand(board), score: 0, combo: 0 };
  $("over").hidden = true;
  save(); render();
}

// ---------- drawing ----------
function buildBoard() {
  for (let i = 0; i < SIZE * SIZE; i++) {
    const d = document.createElement("div");
    d.className = "cell"; d.dataset.v = "0";
    boardEl.appendChild(d); cellEls.push(d);
  }
}
function render() {
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    const el = cellEls[r * SIZE + c];
    el.dataset.v = state.board[r][c];
    el.className = "cell";
  }
  $("score").textContent = state.score;
  $("best").textContent = best;
  trayEl.replaceChildren();
  state.hand.forEach((p, i) => {
    const slot = document.createElement("div");
    slot.className = "slot" + (p ? "" : " empty");
    slot.dataset.i = i;
    if (p) slot.appendChild(pieceEl(p, cellSize() * 0.6, 2));
    trayEl.appendChild(slot);
  });
}
function pieceEl(p, size, gap) {
  const h = Math.max(...p.cells.map((c) => c[0])) + 1, w = Math.max(...p.cells.map((c) => c[1])) + 1;
  const el = document.createElement("div");
  el.className = "piece";
  el.style.gridTemplateColumns = `repeat(${w}, ${size}px)`;
  el.style.gridTemplateRows = `repeat(${h}, ${size}px)`;
  if (gap !== undefined) el.style.gap = gap + "px";
  const has = new Set(p.cells.map((c) => c.join(",")));
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const b = document.createElement("div");
    b.className = has.has(r + "," + c) ? "blk c" + p.id : "gap";
    el.appendChild(b);
  }
  return el;
}

// ---------- dragging ----------
let drag = null; // { i, piece, el, w, h, lift, target }
trayEl.addEventListener("pointerdown", (e) => {
  if (busy || drag) return;
  const slot = e.target.closest(".slot");
  if (!slot) return;
  const i = Number(slot.dataset.i), piece = state.hand[i];
  if (!piece) return;
  e.preventDefault();
  const size = cellSize();
  const el = document.createElement("div");
  el.id = "float";
  el.appendChild(pieceEl(piece, size));
  document.body.appendChild(el);
  const h = Math.max(...piece.cells.map((c) => c[0])) + 1, w = Math.max(...piece.cells.map((c) => c[1])) + 1;
  drag = { i, piece, el, w, h, lift: size * 2.2, target: null, pid: e.pointerId };
  slot.classList.add("empty");
  trayEl.setPointerCapture?.(e.pointerId);
  moveDrag(e);
});
trayEl.addEventListener("pointermove", (e) => { if (drag && e.pointerId === drag.pid) moveDrag(e); });
trayEl.addEventListener("pointerup", endDrag);
trayEl.addEventListener("pointercancel", endDrag);

function moveDrag(e) {
  const size = cellSize(), step = size + 3;
  const pw = drag.w * size + (drag.w - 1) * 3, ph = drag.h * size + (drag.h - 1) * 3;
  const left = e.clientX - pw / 2, top = e.clientY - ph / 2 - drag.lift;
  drag.el.style.transform = `translate(${left}px, ${top}px)`;
  const b = boardEl.getBoundingClientRect();
  const col = Math.round((left - b.left - 3) / step), row = Math.round((top - b.top - 3) / step);
  clearHints();
  drag.target = null;
  const near = row > -drag.h && col > -drag.w && row < SIZE && col < SIZE;
  if (!near) return;
  if (canPlace(state.board, drag.piece.cells, row, col)) {
    drag.target = { row, col };
    const placed = place(state.board, drag.piece.cells, row, col, drag.piece.id).board;
    const res = clearLines(placed);
    for (const [dr, dc] of drag.piece.cells) cellEls[(row + dr) * SIZE + col + dc].classList.add("ghost");
    for (const r of res.rows) for (let c = 0; c < SIZE; c++) cellEls[r * SIZE + c].classList.add("willclear");
    for (const c of res.cols) for (let r = 0; r < SIZE; r++) cellEls[r * SIZE + c].classList.add("willclear");
  }
}
function clearHints() { for (const el of cellEls) el.classList.remove("ghost", "willclear", "bad"); }

function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.pid)) return;
  const { target, piece, i, el } = drag;
  el.remove(); drag = null; clearHints();
  if (target) commit(i, piece, target.row, target.col);
  else render();
}

// ---------- a move ----------
function commit(i, piece, row, col) {
  const placed = place(state.board, piece.cells, row, col, piece.id);
  const res = clearLines(placed.board);
  const lines = res.rows.length + res.cols.length;
  const gain = scoreFor({ placed: placed.placed, lines, combo: state.combo });
  const hand = state.hand.slice(); hand[i] = null;

  const finish = () => {
    state.board = res.board;
    state.score += gain;
    state.combo = lines > 0 ? state.combo + 1 : 0;
    state.hand = hand.every((p) => p === null) ? dealHand(state.board) : hand;
    if (state.score > best) { best = state.score; try { localStorage.setItem(BEST, String(best)); } catch {} }
    save(); render(); busy = false;
    if (isGameOver(state.board, state.hand)) gameOver();
  };

  if (lines === 0) { finish(); return; }

  // Show the piece, flash the cleared lines, then remove them.
  busy = true;
  state.board = placed.board; state.hand = hand;
  render();
  for (const r of res.rows) for (let c = 0; c < SIZE; c++) cellEls[r * SIZE + c].classList.add("clearing");
  for (const c of res.cols) for (let r = 0; r < SIZE; r++) cellEls[r * SIZE + c].classList.add("clearing");
  pop(lines, gain, state.combo);
  setTimeout(finish, 300);
}

function pop(lines, gain, combo) {
  const el = $("pop");
  const words = ["", "", "Nice!", "Great!", "Amazing!", "Incredible!"];
  el.textContent = (words[Math.min(lines, 5)] ? words[Math.min(lines, 5)] + "\n" : "") + "+" + gain + (combo > 0 ? "\nCombo x" + (combo + 1) : "");
  el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
}

function gameOver() {
  $("final").textContent = state.score;
  $("newbest").hidden = !(state.score > 0 && state.score >= best);
  $("over").hidden = false;
  try { localStorage.removeItem(KEY); } catch {}
}

// ---------- start ----------
$("again").addEventListener("click", newGame);
$("restart").addEventListener("click", () => { if (!busy) newGame(); });
window.addEventListener("resize", () => { fit(); if (!drag) render(); });
window.addEventListener("orientationchange", () => { fit(); if (!drag) render(); });
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("dblclick", (e) => e.preventDefault());

fit();
buildBoard();
state = load();
if (state) { render(); if (isGameOver(state.board, state.hand)) gameOver(); } else newGame();
