import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, check, blank } from "./src/project.js";
import {
  setVelocity,
  velocityAt,
  velocityGain,
  activeVelocities,
} from "./src/velocity.js";
import { copyPage, replaceRegion } from "./src/beats.js";

test("legacy patterns play at full level until a velocity is edited", () => {
  const old = structuredClone(initial);
  old.version = 4;
  delete old.velocities;
  const s = check(old);
  assert.equal(velocityGain(velocityAt(s, 0, 0)), 1);
  assert.deepEqual(s.patterns, old.patterns);
  const changed = setVelocity(s.velocities[0], 0, 0, 32);
  s.velocities[0] = changed;
  assert.equal(velocityGain(velocityAt(s, 0, 0)), 32 / 127);
  assert.equal(velocityAt({ ...s, slot: 1 }, 0, 0), 127);
  assert.deepEqual(setVelocity(changed, 0, 0, 127), {});
  assert.equal(changed["0:0"], 32);
});
test("velocities on active hits survive serialization and are removed with a hit", () => {
  const s = structuredClone(initial);
  s.patterns[0][7][63] = 129;
  s.velocities[0] = { "0:0": 1, "7:63": 126 };
  assert.deepEqual(
    check(JSON.parse(JSON.stringify(s))).velocities,
    s.velocities,
  );
  s.patterns[0][0][0] = 0;
  assert.deepEqual(activeVelocities(s.patterns[0], s.velocities[0]), {
    "7:63": 126,
  });
});
test("import rejects invalid or orphaned velocity entries", () => {
  for (const map of [
    null,
    [],
    { "0:0": 0 },
    { "0:0": 128 },
    { "0:0": 2.1 },
    { "0:0": "32" },
    { "0:1": 1 },
    { "7:64": 10 },
    { "8:0": 20 },
  ])
    assert.throws(
      () => check({ ...initial, velocities: [map, {}, {}, {}] }),
      /Invalid project/,
    );
});
test("page copy transposes locks and velocities, generation preserves sample dynamics", () => {
  const g = blank();
  g[0][0] = 2;
  g[7][15] = 129;
  g[0][20] = 1;
  const values = { "0:0": 40, "7:15": 32, "0:20": 66 };
  const locks = { "0:0": { 0: 80 } };
  const clip = copyPage(g, locks, 0, values);
  const [rows, map, v] = replaceRegion(g, locks, 1, clip, values);
  assert.deepEqual(v, { "0:0": 40, "7:15": 32, "0:16": 40, "7:31": 32 });
  assert.deepEqual(map["0:16"], locks["0:0"]);
  const [regen, remaining, after] = replaceRegion(
    rows,
    map,
    1,
    {
      rows: blank()
        .slice(0, 7)
        .map((r) => r.slice(0, 16)),
    },
    v,
  );
  assert.equal(regen[7][31], 129);
  assert.deepEqual(remaining, locks);
  assert.deepEqual(after, { "0:0": 40, "7:15": 32, "7:31": 32 });
});
