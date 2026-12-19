import { defaults, specs } from "./engine.js";
export function random(seed) {
  let x = seed >>> 0;
  return () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export const voiceDefaults = { seed: 174, variation: 45, body: 50, grit: 35 };
export function generateVoice(i, options) {
  const { seed, variation, body, grit } = options;
  const rng = random(seed + i * 719);
  const shifts = [
    0.08 * (50 - body),
    0.12 * (body - 50),
    0.15 * (grit - 35),
    0.45 * (grit - 35),
    0.3 * (grit - 35),
    0.2 * (50 - body),
    0.58 * (grit - 35),
    0,
  ];
  return defaults[i].map((base, j) => {
    const [, min, max] = specs(i)[j];
    if (j === 7) return base;
    const scale = [0.7, 1.15, 0.42, 0.55, 0.5, 0.75, 0.32][j];
    const delta = ((rng() * 2 - 1) * scale * variation) / 100;
    const value =
      j === 0 || j === 1 || j === 5
        ? base * 2 ** (delta + shifts[j] * 0.14)
        : base + shifts[j] + delta * 100;
    return Math.max(min, Math.min(max, Math.round(value)));
  });
}
export const split = (count) =>
  Array.from({ length: count + 1 }, (_, i) => i / count);
export const sampleDefaults = {
  enabled: false,
  source: 0,
  data: "",
  filename: "",
  cuts: split(32),
  bars: 2,
  fit: true,
  pitch: 0,
  seed: 174,
  density: 88,
  shuffle: 55,
  roll: 20,
  style: "Breakcore",
};
export const sliceOf = (code) => (code - 1) % 64;
export const repeats = (code) => [1, 2, 4][Math.floor((code - 1) / 64)];
export const encode = (id, repeat) => 1 + id + 64 * [1, 2, 4].indexOf(repeat);
export function chop(s, length, straight = false) {
  const rng = random(s.seed),
    count = s.cuts.length - 1;
  const barSteps = s.bars * 16;
  return Array.from({ length }, (_, i) => {
    const pos = i % barSteps,
      base = Math.floor((pos * count) / barSteps);
    if (straight)
      return i && base === Math.floor(((pos - 1) * count) / barSteps)
        ? 0
        : base + 1;
    const beat = i % 16;
    const anchor = beat === 0 || beat === 4 || beat === 12;
    if (!anchor && rng() * 100 >= s.density) return 0;
    const broken = s.style === "Breakcore",
      jungle = s.style === "Jungle";
    let slice = base;
    if (rng() * 100 < s.shuffle * (anchor ? 0.22 : 1)) {
      const jump = Math.floor(rng() * count);
      slice = broken
        ? jump
        : jungle
          ? (jump - (jump % 2) + (base % 2)) % count
          : (jump - (jump % 4) + (base % 4)) % count;
    }
    const roll =
      !anchor && rng() * 100 < s.roll * (broken ? 1 : jungle ? 0.55 : 0.25);
    return encode(slice, roll ? (broken && rng() < 0.35 ? 4 : 2) : 1);
  });
}
export function validateExtras(o) {
  const s = o.sample;
  const num = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
  const txt = (v, n) => typeof v === "string" && v.length <= n;
  const pct = (x) => num(x, 0, 100);
  return (
    txt(o.title, 80) &&
    Array.isArray(o.labels) &&
    o.labels.length === 4 &&
    o.labels.every((v) => txt(v, 60)) &&
    [o.mute, o.solo].every(
      (a) => Array.isArray(a) && a.every((n) => num(n, 0, 7)),
    ) &&
    typeof o.follow === "boolean" &&
    num(o.voiceGen.seed, 0, 999999) &&
    [o.voiceGen.variation, o.voiceGen.body, o.voiceGen.grit].every(pct) &&
    typeof s.enabled === "boolean" &&
    typeof s.fit === "boolean" &&
    num(s.source, 0, 3) &&
    txt(s.filename, 255) &&
    (s.file === undefined || txt(s.file, 255)) &&
    txt(s.data, 25000000) &&
    (s.source !== 3 ||
      /^data:audio\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i.test(s.data)) &&
    num(s.pitch, -24, 24) &&
    num(s.bars, 1, 8) &&
    num(s.seed, 0, 999999) &&
    [s.density, s.shuffle, s.roll].every(pct) &&
    ["Breakcore", "Jungle", "Drum & bass"].includes(s.style) &&
    Array.isArray(s.cuts) &&
    [9, 17, 33, 65].includes(s.cuts.length) &&
    s.cuts[0] === 0 &&
    s.cuts.at(-1) === 1 &&
    s.cuts.every((v, i) => Number.isFinite(v) && (!i || v > s.cuts[i - 1]))
  );
}
