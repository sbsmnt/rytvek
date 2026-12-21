import test from "node:test";
import assert from "node:assert/strict";
import { copyPage, replaceRegion } from "./src/beats.js";
import { encode } from "./src/generation.js";
import { blankProject, check } from "./src/project.js";
import { retrigAt, rolls, setRetrig } from "./src/retrig.js";

const roll = (rate, length, fade = 0) => rolls({ rate, length, fade });
test("rate and length set the hits, and none falls on the end", () => {
  assert.deepEqual(
    roll(32, 1).map((x) => x.at),
    [0, 0.5],
  );
  assert.equal(roll(24, 2).length, 3);
  assert.equal(roll(12, 4).length, 3);
  assert.equal(roll(80, 8).length, 40);
  assert.equal(roll(8, 1).length, 1);
});
test("fades run over the whole length", () => {
  const gains = (fade) => roll(32, 2, fade).map((x) => x.gain);
  assert.deepEqual(gains(0), [1, 1, 1, 1]);
  assert.deepEqual(gains(-64), [1, 0.75, 0.5, 0.25]);
  assert.deepEqual(gains(-32), [1, 0.875, 0.75, 0.625]);
  assert.deepEqual(gains(64), [0, 0.25, 0.5, 0.75]);
});
test("projects without retriggers load, and bad ones are refused", () => {
  const s = blankProject();
  delete s.retrigs;
  assert.deepEqual(check(s).retrigs, [{}, {}, {}, {}]);
  s.patterns[0][0][3] = 1;
  const good = { rate: 24, length: 2, fade: -64 };
  s.retrigs = [{ "0:3": good }, {}, {}, {}];
  assert.deepEqual(check(s).retrigs[0], { "0:3": good });
  for (const map of [
    null,
    { "0:4": good },
    { "8:3": good },
    { "0:3": null },
    { "0:3": { ...good, rate: 33 } },
    { "0:3": { ...good, length: 0 } },
    { "0:3": { ...good, fade: 5 } },
  ])
    assert.throws(
      () => check({ ...s, retrigs: [map, {}, {}, {}] }),
      /Invalid project/,
    );
});
test("painted slice repeats read as retriggers until a step has its own", () => {
  const s = blankProject();
  s.patterns[0][7][0] = encode(3, 4);
  s.patterns[0][7][1] = encode(3, 1);
  assert.deepEqual(retrigAt(s, 7, 0), { rate: 64, length: 1, fade: 0 });
  assert.equal(retrigAt(s, 7, 1), null);
  const own = { rate: 12, length: 4, fade: 0 };
  s.retrigs[0] = setRetrig({}, 7, 0, own);
  assert.equal(retrigAt(s, 7, 0), own);
  assert.deepEqual(setRetrig(s.retrigs[0], 7, 0, null), {});
});
test("copying a page moves its retriggers", () => {
  const s = blankProject(),
    r = { rate: 32, length: 1, fade: 0 };
  s.patterns[0][0][2] = 1;
  const grid = s.patterns[0],
    all = { "0:2": r };
  const clip = copyPage(grid, {}, 0, {}, all);
  assert.deepEqual(replaceRegion(grid, {}, 1, clip, {}, all)[3], {
    "0:2": r,
    "0:18": r,
  });
  const empty = { rows: grid.map(() => Array(16).fill(0)) };
  assert.deepEqual(replaceRegion(grid, {}, 0, empty, {}, all)[3], {});
});
