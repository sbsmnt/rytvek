import { initial, check } from "./src/project.js";
import { generate, styles } from "./src/beats.js";
import { generateVoice, chop, random } from "./src/generation.js";
import { writeFileSync } from "node:fs";
for (const [i, title] of [
  "Cut 02 - Half Light",
  "Cut 03 - Jungle Switch",
  "Cut 04 - Shatter",
].entries()) {
  const s = structuredClone(initial);
  s.title = title;
  s.bpm = [174, 174, 190][i];
  s.swing = 0;
  s.volume = 60;
  s.labels = [
    "Original break",
    "Chop variation",
    "Layered drums",
    "Retrigger fill",
  ];
  s.lengths.fill(32);
  s.voiceGen.seed = 174 + i;
  s.voiceGen.grit = 35 + i * 16;
  s.kit = s.kit.map((p, j) => generateVoice(j, s.voiceGen));
  s.beatGen = {
    style: i === 2 ? "Breakcore" : "Drum & bass",
    density: 45,
    seed: 174 + i,
  };
  Object.assign(s.sample, {
    enabled: true,
    source: i,
    style: ["Drum & bass", "Jungle", "Breakcore"][i],
    shuffle: 40 + i * 20,
    roll: 12 + i * 13,
    seed: 174 + i,
  });
  s.levels = [-5, -9, -10, -6, -12, -12, -9, -3];
  s.patterns = s.patterns.map((p, j) => {
    const rows =
      j < 2
        ? p.slice(0, 7)
        : generate(s.beatGen.style, 45, 2, random(s.beatGen.seed + j)).map(
            (r) => [...r, ...Array(32).fill(0)],
          );
    const lane = chop(
      j === 3 ? { ...s.sample, seed: 474 + i, roll: 80 } : s.sample,
      32,
      j === 0,
    );
    return [...rows, lane.concat(Array(32).fill(0))];
  });
  writeFileSync(
    "examples/" + title.replaceAll(" ", "") + ".rytvek.json",
    JSON.stringify(check(s)),
  );
}
