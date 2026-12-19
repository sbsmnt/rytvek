import test from "node:test";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import { wav, safeName } from "./src/wav.js";
import { blankProject, check, initial } from "./src/project.js";
import { resolveBreak } from "./src/breaks.js";
import { inventory, makePack, voices } from "./src/pack.js";

test("PCM audio is signed, interleaved, little-endian and padded correctly", () => {
  const stereo = wav(
    [
      [1, -1],
      [0, 0.5],
    ],
    16,
  );
  assert.deepEqual([...stereo.slice(44)], [255, 127, 0, 0, 0, 128, 0, 64]);
  const mono = wav([[1, 0, -1]], 24);
  assert.deepEqual([...mono.slice(44)], [255, 255, 127, 0, 0, 0, 0, 0, 128, 0]);
  const header = new DataView(mono.buffer);
  assert.equal(header.getUint32(40, true), 9);
  assert.equal(header.getUint32(4, true), mono.length - 8);
  assert.equal(safeName("../Drüm / project #2"), "Drum-project-2");
});
test("exports all seven isolated hits with PCM headers even with muted mixer", async () => {
  const song = structuredClone(initial);
  song.volume = 0;
  song.levels.fill(-60);
  song.sample.enabled = true;
  song.mute = voices;
  const { data } = await makePack(song);
  const files = unzipSync(data);
  assert.equal(Object.keys(files).length, 7);
  for (const [name, bytes] of Object.entries(files)) {
    assert.ok(name.endsWith(".wav"));
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    assert.equal(view.getUint16(20, true), 1);
    assert.equal(view.getUint16(22, true), 1);
    assert.equal(view.getUint32(24, true), 48000);
    assert.equal(view.getUint16(34, true), 16);
    assert.equal(view.getUint32(40, true), bytes.length - 44);
    let pk = 0;
    for (let i = 44; i < bytes.length; i += 2)
      pk = Math.max(pk, Math.abs(view.getInt16(i, true)));
    assert.ok(Math.abs(pk / 32768 - 10 ** (-1 / 20)) < 0.00004);
  }
});
test("distinct locked steps produce extra files while inactive and duplicated settings are excluded", async () => {
  const s = structuredClone(initial);
  s.locks[0] = {
    "0:4": { 0: 80 },
    "0:8": { 0: 80 },
    "0:10": { 0: 90 },
    "0:20": { 0: 120 },
  };
  s.patterns[0][0][20] = 1;
  assert.deepEqual(
    inventory(s, [0], true).map((x) => x.step),
    [0, 5, 11],
  );
  const { data } = await makePack(s, { bits: 24, locks: true, selected: [0] });
  const files = unzipSync(data);
  assert.equal(Object.keys(files).length, 3);
  for (const bytes of Object.values(files)) assert.equal(bytes[34], 24);
  assert.ok(Object.keys(files).some((s) => s.includes("A05")));
});
test("silent voice is omitted and cannot produce a silent pack", async () => {
  const s = structuredClone(initial);
  s.kit[0][7] = 0;
  const { count, skipped } = await makePack(s);
  assert.equal(count, 6);
  assert.deepEqual(skipped, ["01-Kick"]);
  await assert.rejects(makePack(s, { selected: [0] }), /No audible/);
});
test("sample slices join the pack, share one gain and keep their channels", async () => {
  const s = structuredClone(initial);
  const extra = [
    { label: "08-Sample-01", channels: [Float32Array.of(0, 0.5, 0)] },
    { label: "08-Sample-02", channels: [Float32Array.of(0, 0.25, 0)] },
    { label: "08-Sample-03", channels: [new Float32Array(3)] },
    {
      label: "08-Sample-04",
      channels: [Float32Array.of(0.1), Float32Array.of(-0.1)],
    },
  ];
  const only = await makePack(s, { selected: [], extra });
  assert.equal(only.count, 3);
  assert.deepEqual(only.skipped, ["08-Sample-03"]);
  assert.match(only.filename, /-Sample-16bit\.zip$/);
  const files = Object.entries(unzipSync(only.data));
  const at = (n) => files.find(([name]) => name.includes("Sample-" + n))[1];
  const sample = (b) =>
    new DataView(b.buffer, b.byteOffset).getInt16(46, true) / 32768;
  assert.ok(Math.abs(sample(at("01")) - 10 ** (-1 / 20)) < 0.0001);
  assert.ok(Math.abs(sample(at("02")) * 2 - sample(at("01"))) < 0.0001);
  assert.equal(at("04")[22], 2);
  const both = await makePack(s, { selected: [0], extra });
  assert.equal(both.count, 4);
  assert.match(both.filename, /-Kit-16bit\.zip$/);
});
test("a new project is valid, empty and does not alter the demo", () => {
  const fresh = blankProject();
  assert.deepEqual(check(structuredClone(fresh)), fresh);
  assert.ok(fresh.patterns.flat(2).every((v) => v === 0));
  assert.equal(fresh.sample.enabled, false);
  fresh.patterns[0][0][0] = 1;
  fresh.kit[0][0] = 99;
  assert.notEqual(initial.kit[0][0], 99);
  assert.equal(blankProject().patterns[0][0][0], 0);
});
test("bundled samples resolve by name, with a fallback only for unnamed ones", () => {
  const amen = ["02", "03", "04"].map(
    (n) => "KAB1_174_AmenBreak_Cut_" + n + "_Fortified.wav",
  );
  assert.equal(resolveBreak(amen, { source: 1 }), amen[1]);
  assert.equal(resolveBreak(["loop.wav"], { source: 1 }), "loop.wav");
  assert.equal(
    resolveBreak(["a.wav", "b.mp3"], { source: 0, file: "b.mp3" }),
    "b.mp3",
  );
  assert.equal(resolveBreak(["a.wav"], { source: 0, file: "b.mp3" }), "");
  assert.equal(resolveBreak([], { source: 0 }), "");
  assert.equal(resolveBreak(amen, { source: 3 }), "");
  const s = structuredClone(initial);
  s.sample.file = "b.mp3";
  assert.equal(check(s).sample.file, "b.mp3");
  s.sample.file = 7;
  assert.throws(() => check(s));
});
