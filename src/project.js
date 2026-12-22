import { checkVelocityMap } from "./velocity.js";
import { checkRetrigs } from "./retrig.js";
import { checkArrangement, emptySong } from "./arrange.js";
import { specs, names, defaults } from "./engine.js";
import { styles } from "./beats.js";
import { validMod, defaultsMod } from "./mod.js";
import { voiceDefaults, sampleDefaults, validateExtras } from "./generation.js";
export const tracks = [...names, "Sample"];
export const blank = () => tracks.map(() => Array(64).fill(0));
const valid = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
function ensure(ok) {
  if (!ok) throw Error("Invalid project");
}
export function check(o) {
  ensure(
    valid(o.bpm, 40, 240) &&
      valid(o.volume, 0, 100) &&
      valid(o.swing, 0, 60) &&
      valid(o.slot, 0, 3),
  );
  ensure(
    o.kit.length === 7 &&
      o.kit.every(
        (row, i) =>
          row.length === 8 &&
          row.every((v, j) => valid(v, ...specs(i)[j].slice(1))),
      ),
  );
  const legacy = o.version === undefined;
  ensure(legacy || [2, 3, 4, 5].includes(o.version));
  const current = o.version >= 4;
  const extra = current
    ? {}
    : {
        title: "Untitled project",
        labels: ["Pattern A", "Pattern B", "Pattern C", "Pattern D"],
        voiceGen: voiceDefaults,
        sample: sampleDefaults,
        mute: [],
        solo: [],
        follow: false,
      };
  if (current) ensure(validateExtras(o));
  const beatGen = o.beatGen ?? { style: "Techno", seed: 174, density: 55 };
  ensure(
    typeof beatGen.style === "string" &&
      Object.hasOwn(styles, beatGen.style) &&
      valid(beatGen.density, 0, 100) &&
      valid(beatGen.seed, 0, 4294967295),
  );
  const arrangement = o.arrangement ?? emptySong();
  ensure(checkArrangement(arrangement));
  const mods = o.version >= 3 ? o.mods : defaultsMod(),
    levels = o.version >= 3 ? o.levels : names.map(() => 0);
  ensure(
    validMod(mods) &&
      Array.isArray(levels) &&
      levels.length === (current ? 8 : 7) &&
      levels.every((v) => Number.isFinite(v) && v >= -60 && v <= 6),
  );
  const lengths = legacy ? [16, 16, 16, 16] : o.lengths;
  const locks = legacy ? [{}, {}, {}, {}] : o.locks;
  ensure(
    lengths.length === 4 && lengths.every((v) => [16, 32, 48, 64].includes(v)),
  );
  ensure(locks.length === 4 && o.patterns.length === 4);
  const patterns = o.patterns.map((pattern, p) => {
    ensure(
      pattern.length === (current ? 8 : 7) &&
        pattern.every(
          (row, i) =>
            row.length === (legacy ? 16 : 64) &&
            row.every((v) => valid(v, 0, i === 7 ? 192 : 2)),
        ),
    );
    const map = locks[p];
    ensure(map && typeof map === "object" && !Array.isArray(map));
    for (const [key, values] of Object.entries(map)) {
      ensure(/^[0-6]:(?:[0-9]|[1-5][0-9]|6[0-3])$/.test(key));
      const [i, j] = key.split(":").map(Number);
      ensure(
        pattern[i][j] &&
          values &&
          typeof values === "object" &&
          !Array.isArray(values),
      );
      for (const [k, v] of Object.entries(values))
        ensure(/^[0-7]$/.test(k) && valid(v, ...specs(i)[+k].slice(1)));
    }
    return current
      ? pattern
      : [
          ...(legacy
            ? pattern.map((r) => r.concat(Array(48).fill(0)))
            : pattern),
          Array(64).fill(0),
        ];
  });
  const velocities = o.version === 5 ? o.velocities : [{}, {}, {}, {}];
  ensure(
    Array.isArray(velocities) &&
      velocities.length === 4 &&
      velocities.every((v, p) => checkVelocityMap(v, patterns[p])),
  );
  const retrigs = o.retrigs ?? [{}, {}, {}, {}];
  ensure(
    Array.isArray(retrigs) &&
      retrigs.length === 4 &&
      retrigs.every((v, p) => checkRetrigs(v, patterns[p])),
  );
  return {
    ...o,
    velocities,
    retrigs,
    ...extra,
    beatGen,
    arrangement,
    version: 5,
    mods,
    levels: current ? levels : levels.concat(-4),
    patterns,
    lengths,
    locks,
  };
}
export const initial = check({
  bpm: 124,
  volume: 68,
  swing: 8,
  slot: 0,
  kit: defaults,
  patterns: [
    [
      "2000100020101000",
      "0000001000000010",
      "0001000001000001",
      "0000200000002000",
      "2000000000000000",
      "2010101020101010",
      "0000000100000001",
    ].map((s) => [...s].map(Number)),
    ...Array.from({ length: 3 }, () => names.map(() => Array(16).fill(0))),
  ],
});
// A blank session: default kit, empty patterns, no sample lane.
export const blankProject = () => ({
  ...structuredClone(initial),
  bpm: 120,
  swing: 0,
  patterns: Array.from({ length: 4 }, blank),
});
// Patterns that hold any step, in order. Empty ones are left out of a full export.
export const usedPatterns = (song) =>
  song.patterns.flatMap((grid, slot) => {
    const lanes = song.sample.enabled ? grid : grid.slice(0, 7);
    return lanes.some((row) => row.slice(0, song.lengths[slot]).some(Boolean))
      ? [slot]
      : [];
  });
export function sound(s, i, n) {
  const values = s.locks[s.slot][i + ":" + n];
  return values ? s.kit[i].map((v, j) => values[j] ?? v) : s.kit[i];
}
