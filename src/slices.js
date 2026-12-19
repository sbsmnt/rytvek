import { rate } from "./wav.js";
import { sliceOf } from "./generation.js";
import { decode, playSlice, sliceTiming } from "./samples.js";

export const usedSlices = (song) => {
  const count = song.sample.cuts.length - 1;
  const steps = song.patterns[song.slot][7].slice(0, song.lengths[song.slot]);
  return [
    ...new Set(steps.filter(Boolean).map((code) => sliceOf(code) % count)),
  ].sort((a, b) => a - b);
};
// Render through the sequencer's own slice player, so pitch, sync and fades match playback.
async function renderSlice(buffer, s, index, bpm) {
  const { duration } = sliceTiming(buffer, s, index, bpm);
  const ctx = new OfflineAudioContext(
    buffer.numberOfChannels,
    Math.max(96, Math.ceil(duration * rate)),
    rate,
  );
  const engine = {
    ctx,
    hits: new Set(),
    channels: { 7: ctx.destination },
  };
  playSlice(engine, buffer, s, index + 1, 0, bpm, duration);
  const out = await ctx.startRendering();
  return Array.from({ length: out.numberOfChannels }, (_, i) =>
    out.getChannelData(i),
  );
}
export async function sampleShots(song, mode, bpm) {
  const s = song.sample,
    buffer = await decode(s);
  if (mode === "full")
    return [
      {
        label: "08-Sample-Full",
        channels: await renderSlice(buffer, { ...s, cuts: [0, 1] }, 0, bpm),
      },
    ];
  const ids = mode === "used" ? usedSlices(song) : s.cuts.slice(1).keys();
  const items = [];
  for (const i of ids)
    items.push({
      label: "08-Sample-" + String(i + 1).padStart(2, "0"),
      channels: await renderSlice(buffer, s, i, bpm),
    });
  return items;
}
