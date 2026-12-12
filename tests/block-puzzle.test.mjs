import { test } from "node:test";
import assert from "node:assert/strict";
import { SIZE, emptyBoard, SHAPES, canPlace, place, clearLines, scoreFor, dealHand, hasMove, isGameOver } from "../block-puzzle/js/logic.js";

const seeded = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const line = (cells) => ({ cells, id: 0 });

test("the board is 8 by 8 and starts empty", () => {
  const b = emptyBoard();
  assert.equal(SIZE, 8);
  assert.equal(b.length, 8);
  assert.ok(b.every((row) => row.length === 8 && row.every((c) => c === 0)));
});

test("a piece fits on empty squares and not off the edge or on a filled square", () => {
  const b = emptyBoard();
  const bar = [[0, 0], [0, 1], [0, 2]];
  assert.equal(canPlace(b, bar, 0, 0), true);
  assert.equal(canPlace(b, bar, 0, 6), false);   // runs off the right edge
  assert.equal(canPlace(b, bar, -1, 0), false);  // above the board
  const filled = place(b, bar, 0, 0, 3).board;
  assert.equal(canPlace(filled, bar, 0, 1), false);
  assert.equal(canPlace(filled, bar, 1, 0), true);
});

test("placing a piece does not change the old board", () => {
  const b = emptyBoard();
  const { board } = place(b, [[0, 0]], 4, 4, 2);
  assert.equal(b[4][4], 0);
  assert.equal(board[4][4], 2);
});

test("a full row clears, and so does a full column", () => {
  let b = emptyBoard();
  for (let c = 0; c < 8; c++) b[3][c] = 1;
  for (let r = 0; r < 8; r++) b[r][5] = 1;
  const res = clearLines(b);
  assert.deepEqual(res.rows, [3]);
  assert.deepEqual(res.cols, [5]);
  assert.ok(res.board.every((row) => row.every((c) => c === 0)));
});

test("a row and a column that cross both clear in the same move", () => {
  let b = emptyBoard();
  for (let c = 0; c < 8; c++) b[0][c] = 1;
  for (let r = 0; r < 8; r++) b[r][0] = 1;
  b[4][4] = 2; // untouched
  const res = clearLines(b);
  assert.equal(res.rows.length + res.cols.length, 2);
  assert.equal(res.board[4][4], 2);
  assert.equal(res.board[0][0], 0);
});

test("score counts the squares placed, a bonus for lines, and more for combos", () => {
  assert.equal(scoreFor({ placed: 4, lines: 0, combo: 0 }), 4);
  const one = scoreFor({ placed: 4, lines: 1, combo: 0 });
  const two = scoreFor({ placed: 4, lines: 2, combo: 0 });
  assert.ok(one > 4 && two > 2 * (one - 4) + 4, "two lines beat two separate single lines");
  assert.ok(scoreFor({ placed: 4, lines: 1, combo: 2 }) > one, "combo adds to the score");
});

test("every shape is a connected set of squares starting at the top-left", () => {
  for (const s of SHAPES) {
    assert.ok(s.length >= 1 && s.length <= 9);
    assert.equal(Math.min(...s.map((c) => c[0])), 0);
    assert.equal(Math.min(...s.map((c) => c[1])), 0);
    const key = new Set(s.map((c) => c.join(",")));
    assert.equal(key.size, s.length, "no repeated squares");
    // connected: flood fill from the first cell
    const seen = new Set([s[0].join(",")]); const stack = [s[0]];
    while (stack.length) {
      const [r, c] = stack.pop();
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${r + dr},${c + dc}`;
        if (key.has(k) && !seen.has(k)) { seen.add(k); stack.push([r + dr, c + dc]); }
      }
    }
    assert.equal(seen.size, s.length);
  }
});

test("a new hand has three pieces and at least one can always be placed", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const rng = seeded(seed);
    // a nearly full board
    const b = emptyBoard();
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (rng() < 0.7) b[r][c] = 1;
    const hand = dealHand(b, rng);
    assert.equal(hand.length, 3);
    assert.ok(hasMove(b, hand), `seed ${seed}`);
  }
});

test("game over means no piece in the hand fits anywhere", () => {
  const b = emptyBoard();
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) b[r][c] = 1;
  b[0][0] = 0; // one hole
  assert.equal(isGameOver(b, [line([[0, 0], [0, 1]])]), true);
  assert.equal(isGameOver(b, [line([[0, 0]])]), false);
  assert.equal(isGameOver(b, []), false, "an empty hand is not game over; it gets refilled");
});

test("used pieces are skipped when checking for moves", () => {
  const b = emptyBoard();
  assert.equal(hasMove(b, [null, null, line([[0, 0]])]), true);
  assert.equal(hasMove(b, [null, null, null]), false);
});
