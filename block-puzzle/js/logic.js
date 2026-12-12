// Block Puzzle rules. Pure functions, no screen code, so they can be tested.

export const SIZE = 8;

export const emptyBoard = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(0));

const bar = (n) => Array.from({ length: n }, (_, i) => [0, i]);
const col = (n) => Array.from({ length: n }, (_, i) => [i, 0]);
const rect = (h, w) => Array.from({ length: h * w }, (_, i) => [Math.floor(i / w), i % w]);
// Corner shapes: an L made of a row and a column of the given lengths.
const corner = (n, flipRow, flipCol) => {
  const cells = [];
  for (let i = 0; i < n; i++) cells.push([flipRow ? 0 : n - 1, i]);
  for (let i = 0; i < n - 1; i++) cells.push([flipRow ? i + 1 : n - 2 - i, flipCol ? n - 1 : 0]);
  return cells;
};

export const SHAPES = [
  [[0, 0]],
  bar(2), col(2), bar(3), col(3), bar(4), col(4), bar(5), col(5),
  rect(2, 2), rect(3, 3), rect(2, 3), rect(3, 2),
  corner(2, true, false), corner(2, true, true), corner(2, false, false), corner(2, false, true),
  corner(3, true, false), corner(3, true, true), corner(3, false, false), corner(3, false, true),
  // T pieces
  [[0, 0], [0, 1], [0, 2], [1, 1]], [[1, 0], [1, 1], [1, 2], [0, 1]],
  [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 1], [1, 1], [2, 1], [1, 0]],
  // S and Z pieces
  [[0, 1], [0, 2], [1, 0], [1, 1]], [[0, 0], [0, 1], [1, 1], [1, 2]],
  [[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 1], [1, 1], [1, 0], [2, 0]],
  // Long L pieces
  [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 1], [1, 1], [2, 1], [2, 0]],
  [[0, 0], [0, 1], [1, 0], [2, 0]], [[0, 0], [0, 1], [1, 1], [2, 1]],
];

export function canPlace(board, cells, r, c) {
  return cells.every(([dr, dc]) => {
    const rr = r + dr, cc = c + dc;
    return rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[rr][cc] === 0;
  });
}

// Returns { board, placed } and leaves the old board alone.
export function place(board, cells, r, c, id) {
  const next = board.map((row) => row.slice());
  for (const [dr, dc] of cells) next[r + dr][c + dc] = id;
  return { board: next, placed: cells.length };
}

// Clears every full row and column at once (a crossing square clears once).
export function clearLines(board) {
  const rows = [], cols = [];
  for (let r = 0; r < SIZE; r++) if (board[r].every((v) => v !== 0)) rows.push(r);
  for (let c = 0; c < SIZE; c++) if (board.every((row) => row[c] !== 0)) cols.push(c);
  const next = board.map((row) => row.slice());
  for (const r of rows) for (let c = 0; c < SIZE; c++) next[r][c] = 0;
  for (const c of cols) for (let r = 0; r < SIZE; r++) next[r][c] = 0;
  return { board: next, rows, cols };
}

// placed: squares in the piece. lines: rows+columns cleared by this move.
// combo: how many moves in a row (before this one) also cleared something.
export function scoreFor({ placed, lines, combo }) {
  let score = placed + 10 * lines * lines;
  if (lines > 0) score += 5 * combo * lines;
  return score;
}

export function hasMove(board, hand) {
  return hand.some((p) => {
    if (!p) return false;
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (canPlace(board, p.cells, r, c)) return true;
    return false;
  });
}

// Out of moves only when the hand still has pieces and none of them fits.
export function isGameOver(board, hand) {
  const left = hand.filter(Boolean);
  return left.length > 0 && !hasMove(board, left);
}

// Three pieces. Every hand has at least one piece that can be placed, so a
// new hand never ends the game on its own.
export function dealHand(board, rng = Math.random) {
  const pick = () => ({
    cells: SHAPES[Math.floor(rng() * SHAPES.length)],
    id: 1 + Math.floor(rng() * 7),
  });
  for (let tries = 0; tries < 60; tries++) {
    const hand = [pick(), pick(), pick()];
    if (hasMove(board, hand)) return hand;
  }
  // Very crowded board: hand out the smallest pieces.
  return [0, 1, 2].map((i) => ({ cells: i === 0 ? SHAPES[0] : SHAPES[i], id: 1 + Math.floor(rng() * 7) }));
}
