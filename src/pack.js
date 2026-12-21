import { zipSync } from "fflate";
import { rate, safeName, peak, wav } from "./wav.js";
import { names, render } from "./engine.js";
import { sound } from "./project.js";

export const voices = names.map((_, i) => i);
export function inventory(song, selected, locks, slots = [song.slot]) {
  const items = [];
  for (const i of selected) {
    const params = song.kit[i];
    items.push({ i, params, step: 0 });
    if (!locks) continue;
    const seen = new Set([params.join()]);
    for (const slot of slots)
      for (let j = 0; j < song.lengths[slot]; j++) {
        if (!song.patterns[slot][i][j] || !song.locks[slot][i + ":" + j])
          continue;
        const changed = sound({ ...song, slot }, i, j);
        if (seen.has(changed.join())) continue;
        seen.add(changed.join());
        items.push({ i, params: changed, step: j + 1, slot });
      }
  }
  return items;
}
export function shot(song, { i, params, step }, bpm) {
  const n = Math.max(step - 1, 0),
    beat = (n + (n % 2 ? song.swing / 100 : 0)) / 4;
  const data = render(i, params, rate, {
    mods: song.mods[Math.min(5, i)],
    bpm,
    beat,
    time: (beat * 60) / bpm,
  });
  // Remove excess trailing silence introduced by decay modulation. Keep the attack intact.
  let end = data.length;
  while (end > 0 && Math.abs(data[end - 1]) < 1e-6) end--;
  return data.subarray(0, Math.max(96, Math.min(data.length, end + 96)));
}
export async function makePack(
  song,
  {
    selected = voices,
    locks = false,
    normalize = true,
    bits = 16,
    bpm = song.bpm,
    slots = [song.slot],
    progress = () => {},
    // Already rendered sample audio: [{ label, channels }]
    extra = [],
  } = {},
) {
  const items = inventory(song, selected, locks, slots);
  const files = {},
    skipped = [];
  const title = safeName(song.title);
  for (const [idx, item] of items.entries()) {
    const { i, step, slot } = item;
    const label =
      String(i + 1).padStart(2, "0") +
      "-" +
      safeName(names[i]) +
      (step ? "-" + "ABCD"[slot] + String(step).padStart(2, "0") : "");
    const mono = shot(song, item, bpm);
    const pk = peak([mono]);
    if (pk < 1 / 32768) skipped.push(label);
    else
      files[title + "/" + label + "-" + title + ".wav"] = wav(
        [mono],
        bits,
        normalize ? 10 ** (-1 / 20) / pk : Math.min(1, 0.999 / pk),
      );
    if (idx % 8 === 0) {
      progress(idx + 1, items.length);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  // One gain for every slice keeps the balance between the hits of a break.
  const loudest = Math.max(0, ...extra.map(({ channels }) => peak(channels)));
  const gain = normalize
    ? 10 ** (-1 / 20) / loudest
    : Math.min(1, 0.999 / loudest);
  for (const { label, channels } of extra) {
    if (peak(channels) < 1 / 32768) skipped.push(label);
    else
      files[title + "/" + label + "-" + title + ".wav"] = wav(
        channels,
        bits,
        gain,
      );
  }
  const count = Object.keys(files).length;
  if (!count)
    throw Error(
      "No audible voices selected. Check the Level knobs, modulation and sample.",
    );
  return {
    data: zipSync(files, { level: 0 }),
    count,
    skipped,
    filename:
      title +
      "-" +
      (!selected.length
        ? "Sample"
        : selected.length === 1 && !extra.length
          ? safeName(names[selected[0]])
          : "Kit") +
      "-" +
      bits +
      "bit.zip",
  };
}
