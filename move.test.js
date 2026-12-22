import { test } from "node:test";
import assert from "node:assert/strict";
import { moveStep } from "./src/beats.js";

const grid = () => [
  [1, 0, 2, 0],
  [0, 1, 0, 0],
];

test("a moved step takes its locks, velocity and retrigger along", () => {
  const locks = { "0:0": { 3: 40 }, "1:1": { 2: 5 } },
    velocities = { "0:0": 90, "0:2": 50 },
    retrigs = { "0:0": { rate: 32, length: 1, fade: 0 } };
  const [next, [l, v, r]] = moveStep(
    grid(),
    [locks, velocities, retrigs],
    0,
    0,
    3,
  );
  assert.deepEqual(next, [
    [0, 0, 2, 1],
    [0, 1, 0, 0],
  ]);
  assert.deepEqual(l, { "0:3": { 3: 40 }, "1:1": { 2: 5 } });
  assert.deepEqual(v, { "0:3": 90, "0:2": 50 });
  assert.deepEqual(r, { "0:3": { rate: 32, length: 1, fade: 0 } });
  assert.notEqual(l["0:3"], locks["0:0"]);
});

test("the step it lands on is replaced, values and all", () => {
  const [next, [v]] = moveStep(grid(), [{ "0:2": 50 }], 0, 0, 2);
  assert.deepEqual(next[0], [0, 0, 1, 0]);
  assert.deepEqual(v, {});
});

test("a copy keeps the first step", () => {
  const [next, [v]] = moveStep(grid(), [{ "0:0": 90 }], 0, 0, 1, true);
  assert.deepEqual(next[0], [1, 1, 2, 0]);
  assert.deepEqual(v, { "0:0": 90, "0:1": 90 });
});

test("the input is left alone", () => {
  const g = grid(),
    v = { "0:0": 90 };
  moveStep(g, [v], 0, 0, 3);
  assert.deepEqual(g, grid());
  assert.deepEqual(v, { "0:0": 90 });
});
