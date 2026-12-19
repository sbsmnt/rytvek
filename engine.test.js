import test from "node:test";
import assert from "node:assert/strict";
import { render, defaults, interval } from "./src/engine.js";
test("swing preserves the bar length", () => {
  for (const bpm of [40, 124, 240])
    for (const amount of [0, 8, 60]) {
      const bar = Array.from({ length: 16 }, (_, i) =>
        interval(bpm, amount, i),
      );
      assert.ok(bar.every((t) => t > 0));
      assert.ok(Math.abs(bar.reduce((a, b) => a + b) - 240 / bpm) < 1e-8);
    }
});
test("each voice renders non-silent, bounded audio and supports zero level", () => {
  for (const sr of [44100, 48000])
    defaults.forEach((params, i) => {
      const data = render(i, params, sr);
      assert.ok(data.some((v) => Math.abs(v) > 0.05));
      assert.ok(data.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
      assert.ok(render(i, params.with(7, 0), sr).every((v) => v === 0));
    });
});
import { backend } from "./src/engine.js";
import { check, initial, sound } from "./src/project.js";
import { Follower, sendTicks } from "./src/midi.js";
test("WASM initialized and identical context renders repeatably", () => {
  assert.equal(backend, "WASM");
  assert.deepEqual(render(0, defaults[0]), render(0, defaults[0]));
});
test("legacy patterns migrate, last step locks round trip and cannot bleed", () => {
  const s = structuredClone(initial);
  delete s.version;
  s.patterns = s.patterns.map((p) =>
    p.slice(0, 7).map((row) => row.slice(0, 16)),
  );
  const song = check(s);
  assert.equal(song.lengths[0], 16);
  song.lengths[0] = 64;
  song.patterns[0][0][63] = 1;
  song.locks[0]["0:63"] = { 0: 70, 7: 0 };
  const loaded = check(JSON.parse(JSON.stringify(song)));
  assert.equal(sound(loaded, 0, 63)[0], 70);
  assert.equal(sound(loaded, 0, 63)[7], 0);
  assert.equal(sound(loaded, 0, 0)[0], 54);
  loaded.locks[0]["0:63"][0] = 10000;
  assert.throws(() => check(loaded));
});
test("clock receives 24 PPQN, stop, continue, song position and restart", () => {
  const steps = [];
  const f = new Follower({
    start() {},
    stop() {},
    step: (i) => steps.push(i),
    tempo() {},
  });
  f.receive([250], 0);
  for (let i = 0; i < 24; i++) f.receive([248], (i * 2500) / 124);
  assert.ok(Math.abs(f.bpm - 124) < 0.01);
  f.receive([252]);
  f.receive([248], 500);
  f.receive([251]);
  f.receive([248], 520);
  f.receive([242, 63, 0]);
  f.receive([248], 540);
  f.receive([250]);
  f.receive([248], 560);
  assert.deepEqual(steps, [0, 1, 2, 3, 4, 63, 0]);
});
test("clock out timestamps stay straight across two pairs", () => {
  const sent = [],
    out = { send: ([byte], t) => sent.push([byte, t]) };
  sendTicks(out, 0, 120);
  sendTicks(out, 250, 120);
  assert.equal(sent.length, 24);
  sent.forEach(([b, t], i) => {
    assert.equal(b, 248);
    assert.ok(Math.abs(t - (i * 500) / 24) < 1e-6);
  });
});
import { styles, generate, copyPage, replaceRegion } from "./src/beats.js";
import { defaultsMod, signal } from "./src/mod.js";
test("copy and paste remap accents and locks without affecting adjacent steps", () => {
  const s = structuredClone(initial);
  const g = s.patterns[0];
  const map = { "0:0": { 0: 111 }, "1:18": { 1: 70 }, "3:32": { 7: 95 } };
  const clip = copyPage(g, map, 0);
  const [rows, locks] = replaceRegion(g, map, 1, clip);
  assert.deepEqual(
    rows.map((r) => r.slice(16, 32)),
    clip.rows,
  );
  assert.equal(rows[0][16], 2);
  assert.deepEqual(locks, {
    "0:0": { 0: 111 },
    "0:16": { 0: 111 },
    "3:32": { 7: 95 },
  });
  assert.equal(g[0][16], 0);
  assert.deepEqual(
    replaceRegion(rows, locks, 1, { rows: generate("IDM", 56, 1) })[1],
    { "0:0": { 0: 111 }, "3:32": { 7: 95 } },
  );
});
test("all styles fill valid bars, with no simultaneous closed and open hats", () => {
  for (const style of Object.keys(styles))
    for (const bars of [1, 2, 3, 4]) {
      const rows = generate(style, 55, bars);
      assert.equal(rows.length, 7);
      assert.ok(
        rows.every(
          (r) =>
            r.length === 16 * bars && r.every((v) => [0, 1, 2].includes(v)),
        ),
      );
      assert.ok(rows[5].every((v, i) => !v || !rows[6][i]));
    }
});
test("AR retriggers, synced LFO follows tempo and free LFO follows elapsed seconds", () => {
  const [lfo, , env] = defaultsMod()[0];
  env.attack = 50;
  env.release = 100;
  assert.deepEqual(
    [0, 0.05, 0.1, 0.15].map((t) => signal(env, t, {}, 2)),
    [0, 1, 0.5, 0],
  );
  assert.equal(signal(lfo, 0.125, { bpm: 120 }, 0), 1);
  assert.equal(signal(lfo, 0.25, { bpm: 60 }, 0), 1);
  lfo.sync = false;
  assert.equal(
    signal(lfo, 0.125, { bpm: 40 }, 0),
    signal(lfo, 0.125, { bpm: 240 }, 0),
  );
});
test("each target affects audio within a hit. v2 migrates with unity gain and no routing", () => {
  const s = check({
    ...initial,
    version: 2,
    patterns: initial.patterns.map((p) => p.slice(0, 7)),
    mods: undefined,
    levels: undefined,
  });
  assert.ok(s.levels.slice(0, 7).every((v) => v === 0));
  const params = defaults[0],
    base = render(0, params);
  assert.deepEqual(render(0, params, 44100, { mods: s.mods[0] }), base);
  for (let dest = 0; dest < 8; dest++) {
    const mods = defaultsMod()[0];
    Object.assign(mods[2], { dest, attack: 12, release: 200, depth: -30 });
    const samples = render(0, params, 44100, { mods });
    assert.ok(samples.every((x) => Number.isFinite(x) && Math.abs(x) <= 1));
    assert.ok(base.some((x, j) => Math.abs(x - samples[j]) > 0.0001));
  }
});
test("all sources can run together at high sample rates", () => {
  for (let voice = 0; voice < 7; voice++) {
    const mods = defaultsMod()[0];
    mods.forEach((m, j) => {
      m.dest = [0, 5, 1, 6][j];
      m.depth = 100;
    });
    const buf = render(voice, defaults[voice], 192000, {
      mods,
      time: 100,
      bpm: 172,
      beat: 6,
    });
    assert.ok(buf.every((x) => Number.isFinite(x) && Math.abs(x) <= 1));
  }
});
import { readPeak } from "./src/meters.js";
test("meter measures bipolar peak in dBFS and falls to silence", () => {
  assert.equal(readPeak([0, 1], -60, 0.03), 0);
  assert.ok(Math.abs(readPeak([0.01, -0.5], -60, 0.03) + 6.0206) < 0.0001);
  assert.equal(readPeak([0], -12, 0.5), -30);
  assert.equal(readPeak([0], -30, 1), -60);
});
import {
  chop,
  encode,
  sliceOf,
  repeats,
  generateVoice,
  voiceDefaults,
  sampleDefaults,
  random,
} from "./src/generation.js";
import { specs } from "./src/engine.js";
test("V3 migration preserves synth mix and patterns, adds an empty lane", () => {
  const old = {
    ...initial,
    version: 3,
    levels: initial.levels.slice(0, 7),
    patterns: initial.patterns.map((p) => p.slice(0, 7)),
  };
  const migrated = check(old);
  assert.deepEqual(migrated.patterns, initial.patterns);
  assert.deepEqual(migrated.levels, initial.levels);
  assert.equal(migrated.sample.enabled, false);
});
test("voice seed is reproducible and extremes are valid", () => {
  for (let i = 0; i < 7; i++) {
    assert.deepEqual(
      generateVoice(i, voiceDefaults),
      generateVoice(i, voiceDefaults),
    );
    for (let seed = 0; seed < 100; seed++)
      generateVoice(i, {
        seed,
        variation: 100,
        grit: seed,
        body: 100 - seed,
      }).forEach((v, j) => {
        const [, min, max] = specs(i)[j];
        assert.ok(v >= min && v <= max);
      });
  }
});
test("two bars play in order, chopped repeats and edits survive snapshot and page copy", () => {
  const s = structuredClone(initial);
  s.labels[1] = "Jungle";
  s.sample.enabled = true;
  s.patterns[1][7] = chop(s.sample, 64, true);
  assert.deepEqual(
    s.patterns[1][7].slice(0, 32),
    Array.from({ length: 32 }, (_, n) => n + 1),
  );
  const hit = encode(31, 4);
  s.patterns[1][7][2] = hit;
  const clip = copyPage(s.patterns[1], {}, 0);
  const [p] = replaceRegion(s.patterns[1], {}, 2, clip);
  s.patterns[1] = p;
  const saved = check(JSON.parse(JSON.stringify(s)));
  assert.equal(saved.labels[1], "Jungle");
  assert.equal(sliceOf(saved.patterns[1][7][34]), 31);
  assert.equal(repeats(saved.patterns[1][7][34]), 4);
  saved.sample.cuts[1] = 1;
  assert.throws(() => check(saved));
});
test("a new break seed changes the sample lane and preserves synth rows", () => {
  const s = sampleDefaults;
  assert.notDeepEqual(chop(s, 32), chop({ ...s, seed: 1 }, 32));
  const grid = initial.patterns[0].with(7, chop(s, 64));
  const rows = generate("Breakcore", 80, 4, random(50));
  assert.deepEqual(replaceRegion(grid, {}, 0, { rows })[0][7], grid[7]);
});
import { projectTitle } from "./src/titles.js";
test("generated titles are filename friendly and skip earlier names", () => {
  const rng = random(174);
  const titles = [];
  for (let i = 0; i < 200; i++) {
    const title = projectTitle(titles, rng);
    assert.match(title, /^[a-z0-9][a-z0-9 _-]{2,40}$/);
    assert(!titles.includes(title));
    titles.push(title);
  }
  assert.notEqual(
    projectTitle([titles[0].toUpperCase()], random(174)),
    titles[0],
  );
});
