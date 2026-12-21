import test from "node:test";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import {
  checksum,
  deviceName,
  digitaktProject,
  plan,
  slotNumber,
} from "./src/digitakt.js";
import { encode } from "./src/generation.js";
import { blankProject, usedPatterns } from "./src/project.js";
import { inventory } from "./src/pack.js";
import { sameProject } from "./src/storage.js";

// A separate reader, so the tests do not rely on the writer.
function readProject(bytes) {
  const files = unzipSync(bytes);
  const manifest = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
  const data = files[manifest.Payload];
  const view = new DataView(data.buffer, data.byteOffset, data.length);
  const end = data.length - 12;
  assert.equal(view.getUint32(0), 0xac11d303);
  assert.equal(view.getUint32(end + 8), 0xaaa1daaa);
  assert.equal(view.getUint32(end + 4), end - 31);
  assert.equal(view.getUint32(end), checksum(data.subarray(31, end)));
  const image = new Uint8Array(view.getUint32(25));
  let out = 0;
  for (let at = 31; at < end - 4;) {
    const stop = at + 4 + view.getUint32(at);
    at += 4;
    const more = (n) => {
      if (n === 15)
        do n += data[at];
        while (data[at++] === 255);
      return n;
    };
    while (at < stop) {
      const token = data[at++];
      const literals = more(token >> 4);
      image.set(data.subarray(at, at + literals), out);
      at += literals;
      out += literals;
      if (at === stop) break;
      const distance = data[at] | (data[at + 1] << 8);
      at += 2;
      for (let n = more(token & 15) + 4; n > 0; n--, out++)
        image[out] = image[out - distance];
    }
  }
  assert.equal(out, image.length);
  return { manifest, image, view: new DataView(image.buffer) };
}

function song() {
  const s = blankProject();
  s.lengths = [16, 32, 64, 16];
  s.labels = ["Intro é", "B", "C", "D"];
  s.patterns[0][0][0] = 2;
  s.patterns[0][0][5] = 1;
  s.velocities[0] = { "0:5": 64 };
  s.patterns[1][3][31] = 2;
  s.locks[1] = { "3:31": { 0: 200 } };
  s.sample.enabled = true;
  s.patterns[2][7][0] = encode(4, 1);
  s.patterns[2][7][63] = encode(2, 4);
  return s;
}

test("sample slots skip the Off value at the start of every bank", () => {
  assert.deepEqual(
    [0, 6, 126, 127, 253, 254].map(slotNumber),
    [1, 7, 127, 129, 255, 257],
  );
  assert.equal(
    deviceName("  Größe / #2 long project name", "X"),
    "GROSSE 2 LONG P",
  );
  assert.equal(deviceName("???", "RYTVEK"), "RYTVEK");
});

test("tracks own the first slots, then slices, retriggers and locked hits", () => {
  const { samples } = plan(song());
  assert.deepEqual(samples.map((x) => x.label).slice(7), [
    "Slice-05",
    "Slice-03-x4",
    "Snare-Lock-B32",
  ]);
  const without = plan(song(), { sample: false });
  assert.equal(without.samples.length, 8);
  assert.equal(without.patterns[2].steps.length, 0);
});

test("a Digitakt II project holds the four patterns and points at the right slots", () => {
  const bytes = digitaktProject(plan(song()), {
    title: "TEST",
    bpm: 174,
    swing: 20,
  });
  const { manifest, image, view } = readProject(bytes);
  assert.equal(manifest.FileType, "Project");
  assert.equal(image.length, 0xdd9404);
  assert.equal(view.getUint32(0), 0xbeefbace);
  assert.equal(view.getUint32(image.length - 4), 0xbacef00c);
  const text = (at) =>
    new TextDecoder().decode(image.subarray(at, at + 16)).split("\0")[0];
  const pattern = (p) => 0x200 + p * 0x15c00;
  const config = (p) => pattern(p) + 0x15aa4;
  const flag = (p, t, n) => view.getUint16(pattern(p) + 4 + t * 0x4a0 + n * 2);
  assert.equal(text(8), "TEST");
  assert.equal(text(config(0)), "INTRO E");
  for (const [p, length] of [16, 32, 64, 16].entries()) {
    assert.equal(view.getUint16(config(p) + 0x12), 174 * 120);
    assert.equal(view.getUint16(config(p) + 0x14), length);
    assert.equal(view.getUint16(pattern(p) + 4 + 7 * 0x4a0 + 0x48c), length);
    assert.equal(image[config(p) + 0x18], 10);
    assert.equal(image[config(p) + 0x1c], p);
  }
  assert.deepEqual(
    [0, 1, 5].map((n) => flag(0, 0, n)),
    [0x381, 0x10, 0x391],
  );
  // Accent at full velocity, then a plain hit at half.
  const note = (p, j) => [
    ...image.subarray(pattern(p) + 0x4a04 + j * 24).subarray(0, 6),
  ];
  assert.deepEqual(note(0, 0), [0, 0, 255, 127, 255, 0]);
  assert.deepEqual(note(0, 1), [0, 5, 255, 41, 255, 0]);
  assert.equal(note(0, 2)[0], 255);
  // The track plays its own slot, so pattern A needs no locks.
  assert.equal(image[pattern(0) + 0x10a04], 255);
  const lock = (p, n) => view.getUint16(pattern(p) + 0x10a06 + n * 2);
  assert.deepEqual(
    [...image.subarray(pattern(1) + 0x10a04).subarray(0, 2)],
    [36, 3],
  );
  assert.equal(lock(1, 31), 10);
  assert.equal(lock(1, 30), 0xffff);
  assert.deepEqual(
    [...image.subarray(pattern(2) + 0x10a04).subarray(0, 2)],
    [36, 7],
  );
  assert.equal(lock(2, 0), 0xffff);
  assert.equal(lock(2, 63), 9);
  const preset = 0xae0200 + 0x3c + 3 * 1109;
  assert.equal(text(preset + 12), "SNARE");
  assert.equal(view.getUint16(preset + 0x64), 4);
});

test("a full export uses every pattern with steps", () => {
  const s = song();
  assert.deepEqual(usedPatterns(s), [0, 1, 2]);
  s.sample.enabled = false;
  assert.deepEqual(usedPatterns(s), [0, 1]);
  assert.equal(inventory(s, [3], true).length, 1);
  assert.deepEqual(
    inventory(s, [3], true, [0, 1]).map((x) => [x.slot, x.step]),
    [
      [undefined, 0],
      [1, 32],
    ],
  );
});

test("saving finds the newest project with the same name", () => {
  const entry = (id, title, date) => ({ id, date, song: { title } });
  const list = [
    entry("a", "Cut", 1),
    entry("b", "Cut ", 3),
    entry("c", "Other", 9),
  ];
  assert.equal(sameProject(list, " Cut").id, "b");
  assert.equal(sameProject(list, "cut"), undefined);
  assert.equal(sameProject([], "Cut"), undefined);
});
