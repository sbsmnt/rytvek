// Main beats use X, supporting hits x, optional ghosts +. One character per sixteenth.
export const styles = {
  Breakcore: [
    190,
    "Displaced snares, fractured kicks and rapid hat bursts",
    [
      "X.+x..X..x.+.X.x",
      "..x.+..+.x...+x.",
      "...+.x.x..x.+.xx",
      "..+xX.x..+.XX.xx",
      "X....+.x...x..+.",
      "Xxxx.+xxX.xx.xx+",
      "....+..x..+..x..",
    ],
  ],
  IDM: [
    132,
    "Fractured kicks, scattered toms and ghost snares",
    [
      "X..+.x..+.X...x+",
      "..+...x..+..x..+",
      ".+.x...+..+.x.+x",
      "...+X..x.+.X..+.",
      "x....+...x...+..",
      "x.+x..X+x.+.x+.x",
      ".....x...+....x.",
    ],
  ],
  "Drum & bass": [
    174,
    "Two-step break with a syncopated second kick",
    [
      "X..+......X..+..",
      "......+........+",
      "...+.........+..",
      "....X..+.+..X..+",
      "x.......+.......",
      "X.x+x.x+X.x+x.x+",
      "......+.......x.",
    ],
  ],
  Techno: [
    134,
    "Four on the floor with offbeat open hats",
    [
      "X...X...X...X...",
      "...+..x....+..x.",
      ".....+...x.....+",
      "....X.......X...",
      "x.......+.......",
      "x+..x+.xx+..x+.x",
      "..x...x...x...x.",
    ],
  ],
  EBM: [
    122,
    "Stomping backbeat with a repeating tom figure",
    [
      "X..xX...X..xX..+",
      "..x...x...x...x.",
      "...+...x...+...x",
      "....X.......X..+",
      "X.......x.......",
      "X.x.X.x.X.x.X.x.",
      "......+.......x.",
    ],
  ],
  Industrial: [
    112,
    "Heavy half-time snare and uneven metallic hits",
    [
      "X..X..x...X..x.+",
      "..x..+..X..x..+.",
      ".+..x..+....x..x",
      "....+...X.....x.",
      "X....x...+.X..+.",
      "x..x.+x.x..x.+x.",
      "..+....x.....+..",
    ],
  ],
};
export function generate(style, density, bars, random = Math.random) {
  const rows = styles[style][2].map(() => []);
  for (let b = 0; b < bars; b++) {
    const start = b * 16;
    styles[style][2].forEach((line, i) => {
      for (const c of line) {
        const hit =
          c === "X"
            ? 2
            : random() <
                (c === "x"
                  ? 0.45 + density * 0.008
                  : c === "+"
                    ? density * 0.009
                    : density * 0.0012)
              ? 1
              : 0;
        rows[i].push(hit);
      }
    });
    if (b % 2 === 1) {
      const drum = 1 + Math.floor(random() * 3);
      rows[drum][start + 15] = 1;
      if (random() < density / 100) rows[drum][start + 14] = 1;
    }
    for (let n = start; n < start + 16; n++) if (rows[6][n]) rows[5][n] = 0;
  }
  return rows;
}
// Velocities and retriggers are stored by "voice:step".
function cut(values, start, end) {
  const out = {};
  for (const [key, v] of Object.entries(values)) {
    const [i, n] = key.split(":").map(Number);
    if (n >= start && n < end) out[i + ":" + (n - start)] = v;
  }
  return out;
}
// Voices without new rows keep their values.
function place(values, added, rows, start, end) {
  const out = {};
  for (const [key, v] of Object.entries(values)) {
    const [i, n] = key.split(":").map(Number);
    if (!rows[i] || n < start || n >= end) out[key] = v;
  }
  for (const [key, v] of Object.entries(added)) {
    const [i, n] = key.split(":").map(Number);
    out[i + ":" + (start + n)] = v;
  }
  return out;
}
export function copyPage(grid, map, page, values = {}, retrigs = {}) {
  const start = page * 16,
    end = start + 16;
  return {
    velocities: cut(values, start, end),
    retrigs: cut(retrigs, start, end),
    rows: grid.map((r) => r.slice(start, end)),
    locks: structuredClone(cut(map, start, end)),
  };
}
export function replaceRegion(
  grid,
  map,
  page,
  { rows, locks = {}, velocities = {}, retrigs = {} },
  values = {},
  rolls = {},
) {
  const start = page * 16,
    end = start + rows[0].length;
  const next = grid.map((r, i) => [
    ...r.slice(0, start),
    ...(rows[i] ?? r.slice(start, end)),
    ...r.slice(end),
  ]);
  return [
    next,
    place(map, structuredClone(locks), rows, start, end),
    place(values, velocities, rows, start, end),
    place(rolls, retrigs, rows, start, end),
  ];
}
// Moves one step of a voice to another step, with its locks, velocity and retrigger. The step
// it lands on is replaced. With `copy` the first step stays.
export function moveStep(grid, maps, i, from, to, copy = false) {
  const a = i + ":" + from,
    b = i + ":" + to;
  const row = grid[i].with(to, grid[i][from]);
  const next = grid.with(i, copy ? row : row.with(from, 0));
  return [
    next,
    maps.map((values) => {
      const out = { ...values };
      if (a in values) out[b] = structuredClone(values[a]);
      else delete out[b];
      if (!copy) delete out[a];
      return out;
    }),
  ];
}
