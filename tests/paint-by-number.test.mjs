import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePicture, newProgress, canFill, fill, remaining, nextColor, isComplete, percent } from "../paint-by-number/js/logic.js";

// Three shapes: two of colour 0, one of colour 1. "d" is the outline, which the rules never look at.
const pic = { id: "t", name: "Test", palette: ["#f00", "#00f"], w: 100, h: 100,
  regions: [{ c: 0, d: "M0 0 10 0 10 10Z" }, { c: 1, d: "M20 0 30 0 30 10Z" }, { c: 0, d: "M40 0 50 0 50 10Z" }] };

test("a picture keeps its shapes in order and knows how many colours it has", () => {
  const g = parsePicture(pic);
  assert.equal(g.regions.length, 3);
  assert.equal(g.palette.length, 2);
  assert.equal(g.regions[1].c, 1);
});

test("a picture with an unknown colour, no shapes or no outline is rejected", () => {
  assert.throws(() => parsePicture({ ...pic, regions: [{ c: 5, d: "M0 0Z" }] }));
  assert.throws(() => parsePicture({ ...pic, regions: [] }));
  assert.throws(() => parsePicture({ ...pic, regions: [{ c: 0 }] }));
});

test("a shape only fills with its own colour, and only once", () => {
  const g = parsePicture(pic); const p = newProgress(g);
  assert.equal(canFill(g, p, 1, 1), true);
  assert.equal(canFill(g, p, 1, 0), false);
  const p2 = fill(g, p, 1, 1);
  assert.equal(p2[1], true);
  assert.equal(canFill(g, p2, 1, 1), false);
  assert.equal(fill(g, p2, 0, 1), p2, "a wrong colour changes nothing");
  assert.equal(fill(g, p2, 9, 1), p2, "a shape that does not exist changes nothing");
});

test("filling does not change the old progress", () => {
  const g = parsePicture(pic); const p = newProgress(g);
  fill(g, p, 0, 0);
  assert.equal(p[0], false);
});

test("it counts what is left of each colour and picks the next colour", () => {
  const g = parsePicture(pic); let p = newProgress(g);
  assert.deepEqual(remaining(g, p), [2, 1]);
  p = fill(g, p, 0, 0); p = fill(g, p, 2, 0);
  assert.deepEqual(remaining(g, p), [0, 1]);
  assert.equal(nextColor(g, p, 0), 1, "after finishing a colour, move to the next colour with shapes left");
  assert.equal(nextColor(g, p, 1), 1, "stays on a colour while it has shapes left");
});

test("it knows when the picture is complete and how far along it is", () => {
  const g = parsePicture(pic); let p = newProgress(g);
  assert.equal(percent(g, p), 0);
  assert.equal(isComplete(g, p), false);
  p = fill(g, p, 0, 0);
  assert.equal(percent(g, p), 33);
  p = fill(g, p, 1, 1); p = fill(g, p, 2, 0);
  assert.equal(isComplete(g, p), true);
  assert.equal(percent(g, p), 100);
  assert.equal(nextColor(g, p, 1), -1);
});
