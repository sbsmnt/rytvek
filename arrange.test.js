import test from "node:test";
import assert from "node:assert/strict";
import {
  advance,
  locate,
  moveRow,
  songSlots,
  songSteps,
} from "./src/arrange.js";
import { blankProject, check } from "./src/project.js";

function song(rows, loop = true) {
  const s = blankProject();
  s.lengths = [16, 32, 64, 16];
  s.arrangement = {
    loop,
    rows: rows.map(([slot, repeat]) => ({ slot, repeat })),
  };
  return s;
}
test("projects without a song get an empty one, and bad rows are refused", () => {
  const s = blankProject();
  delete s.arrangement;
  assert.deepEqual(check(s).arrangement, { loop: true, rows: [] });
  assert.deepEqual(check(song([[1, 16]])).arrangement.rows, [
    { slot: 1, repeat: 16 },
  ]);
  for (const row of [
    [4, 1],
    [0, 0],
    [0, 17],
    [0, 1.5],
  ])
    assert.throws(() => check(song([row])), /Invalid project/);
  assert.throws(() => check(song(Array(65).fill([0, 1]))), /Invalid project/);
});
test("a song plays its rows and repeats in order", () => {
  const s = song([
    [0, 2],
    [1, 1],
    [0, 1],
  ]);
  assert.equal(songSteps(s), 80);
  assert.equal(songSteps(s, 1), 32);
  assert.deepEqual(songSlots(s), [0, 0, 1, 0]);
  assert.deepEqual(locate(s, 17), { row: 0, pass: 1, step: 1, slot: 0 });
  assert.deepEqual(locate(s, 63), { row: 1, pass: 0, step: 31, slot: 1 });
  assert.deepEqual(locate(s, 80), locate(s, 0));
  // Walking step by step matches looking each place up.
  let place = locate(s, 0);
  for (let n = 1; n < 170; n++) {
    place = advance(s, place);
    assert.deepEqual(place, locate(s, n));
  }
});
test("a song without loop ends, and an empty one never starts", () => {
  const s = song([[0, 1]], false);
  assert.equal(advance(s, locate(s, 15)), null);
  assert.equal(locate(s, 16), null);
  assert.equal(locate(song([]), 0), null);
});
test("edits while playing keep the place in the song", () => {
  const s = song([
    [0, 1],
    [1, 1],
  ]);
  const place = locate(s, 40);
  s.arrangement.rows.push({ slot: 2, repeat: 4 });
  assert.deepEqual(advance(s, place), { ...place, step: place.step + 1 });
  s.arrangement.rows = [{ slot: 3, repeat: 1 }];
  assert.deepEqual(advance(s, place), { row: 0, pass: 0, step: 0, slot: 3 });
  s.arrangement.rows = [];
  assert.equal(advance(s, place), null);
  assert.deepEqual(moveRow(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  assert.deepEqual(moveRow(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
});
