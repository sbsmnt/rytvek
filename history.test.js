import test from "node:test";
import assert from "node:assert/strict";
import { emptyHistory, record, redo, sameSteps, undo } from "./src/history.js";
import { blankProject } from "./src/project.js";

const where = { view: "pattern", slot: 0, page: 0 };
const length = (song, n) => ({ ...song, lengths: song.lengths.with(0, n) });

test("undo and redo walk through the edits", () => {
  const a = blankProject(),
    b = length(a, 32),
    c = length(b, 64);
  let h = record(emptyHistory, a, where, null, 0);
  h = record(h, b, { ...where, slot: 2 }, null, 1);
  let step = undo(h, c);
  assert.equal(step.values.lengths[0], 32);
  assert.equal(step.where.slot, 2);
  // Tempo and the kit are not part of an edit.
  assert.equal("bpm" in step.values, false);
  step = undo(step.history, b);
  assert.equal(step.values.lengths[0], 16);
  assert.equal(undo(step.history, a), null);
  step = redo(step.history, a);
  assert.equal(step.values.lengths[0], 32);
  step = redo(step.history, b);
  assert.equal(step.values.lengths[0], 64);
  assert.equal(step.where.slot, 2);
  assert.equal(redo(step.history, c), null);
  // A new edit drops what could be redone.
  const back = undo(step.history, c);
  assert.equal(record(back.history, b, where, null, 2).future.length, 0);
});
test("one drag is one edit, until a pause, another control or an undo", () => {
  const s = blankProject();
  let h = record(emptyHistory, s, where, "velocity", 0);
  h = record(h, length(s, 32), where, "velocity", 900);
  h = record(h, length(s, 48), where, "velocity", 1800);
  assert.equal(h.past.length, 1);
  assert.equal(h.past[0].lengths[0], 16);
  assert.equal(record(h, s, where, "velocity", 3000).past.length, 2);
  assert.equal(record(h, s, where, "lock", 1801).past.length, 2);
  const step = redo(undo(h, s).history, s);
  assert.equal(record(step.history, s, where, "velocity", 1801).past.length, 2);
});
test("history is limited, and equal steps are recognised", () => {
  const s = blankProject();
  let h = emptyHistory;
  for (let n = 0; n < 130; n++) h = record(h, s, where, null, n);
  assert.equal(h.past.length, 100);
  assert.equal(sameSteps(s, structuredClone(s)), true);
  assert.equal(sameSteps(s, length(s, 32)), false);
});
