export const divisions = {
  "1/32": 0.125,
  "1/16": 0.25,
  "1/8 T": 1 / 3,
  "1/8": 0.5,
  "1/8 D": 0.75,
  "1/4": 1,
  "1/2": 2,
  "1 bar": 4,
  "2 bars": 8,
  "4 bars": 16,
};
export const shapes = ["Sine", "Triangle", "Square", "Saw", "Random"];
export const defaultsMod = () =>
  Array.from({ length: 6 }, () => [
    ...[0, 1].map((i) => ({
      dest: -1,
      depth: 15,
      shape: shapes[i],
      sync: true,
      division: i ? "1 bar" : "1/4",
      hz: i ? 0.25 : 2,
    })),
    ...[0, 1].map((i) => ({
      dest: -1,
      depth: 25,
      attack: i ? 50 : 0,
      release: i ? 350 : 100,
    })),
  ]);
export function validMod(mods) {
  const range = (x, a, b) => Number.isFinite(x) && x >= a && x <= b;
  return (
    Array.isArray(mods) &&
    mods.length === 6 &&
    mods.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 4 &&
        row.every(
          (m, j) =>
            Number.isInteger(m.dest) &&
            range(m.dest, -1, 7) &&
            range(m.depth, -100, 100) &&
            (j < 2
              ? shapes.includes(m.shape) &&
                typeof m.sync === "boolean" &&
                Object.hasOwn(divisions, m.division) &&
                range(m.hz, 0.01, 30)
              : range(m.attack, 0, 2000) && range(m.release, 1, 4000)),
        ),
    )
  );
}
export function signal(m, t, { time = 0, beat = 0, bpm = 120 }, index) {
  if (index >= 2) {
    const ms = t * 1000;
    return ms < m.attack
      ? ms / m.attack
      : Math.max(0, 1 - (ms - m.attack) / m.release);
  }
  const cycles = m.sync
    ? (beat + (t * bpm) / 60) / divisions[m.division]
    : (time + t) * m.hz;
  const p = cycles - Math.floor(cycles);
  switch (m.shape) {
    case "Sine":
      return Math.sin(2 * Math.PI * p);
    case "Square":
      return p < 0.5 ? 1 : -1;
    case "Triangle":
      return 1 - 4 * Math.abs(p - 0.5);
    case "Saw":
      return 2 * p - 1;
    default: {
      const x =
        Math.sin((Math.floor(cycles) + 1 + index * 47) * 12.9898) * 43758.5453;
      return (x - Math.floor(x)) * 2 - 1;
    }
  }
}
export function curves(base, ranges, sr, ctx, dsp) {
  const active = ctx?.mods
    ?.map((m, index) => ({ ...m, index }))
    .filter((m) => m.dest >= 0 && m.depth);
  if (!active?.length) return null;
  const ms = Math.min(
    1400,
    base[1] +
      active.reduce(
        (a, m) => a + (m.dest === 1 ? Math.abs(m.depth) * 13.8 : 0),
        0,
      ),
  );
  const count = Math.ceil(ms * 0.0015 * sr);
  const frames = Math.ceil(count / 64) + 1;
  const buf = dsp
    ? new Float32Array(dsp.memory.buffer, dsp.controls(), frames * 8)
    : new Float32Array(frames * 8);
  for (let f = 0; f < frames; f++) {
    const off = f * 8;
    buf.set(base, off);
    for (const m of active) {
      const k = m.dest;
      buf[off + k] +=
        signal(m, (f * 64) / sr, ctx, m.index) *
        m.depth *
        0.01 *
        (ranges[k][2] - ranges[k][1]);
    }
    for (let k = 0; k < 8; k++)
      buf[off + k] = Math.min(
        ranges[k][2],
        Math.max(ranges[k][1], buf[off + k]),
      );
    buf[off + 5] = 1 - Math.exp((-2 * Math.PI * buf[off + 5]) / sr);
  }
  return { buf, count };
}
