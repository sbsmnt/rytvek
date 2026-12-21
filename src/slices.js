import { rate } from "./wav.js";
import { Engine } from "./engine.js";
import { encode, sliceOf } from "./generation.js";
import { decode, playSlice, sliceTiming } from "./samples.js";

export const usedSlices = (song, slots = [song.slot]) => {
  const count = song.sample.cuts.length - 1;
  const steps = slots.flatMap((slot) =>
    song.patterns[slot][7].slice(0, song.lengths[slot]),
  );
  return [
    ...new Set(steps.filter(Boolean).map((code) => sliceOf(code) % count)),
  ].sort((a, b) => a - b);
};
// Render through the sequencer's own slice player, so pitch, sync and fades match playback.
// A retriggered slice fills one step.
export async function renderSlice(buffer, s, index, bpm, repeat = 1) {
  const duration =
    repeat > 1 ? 15 / bpm : sliceTiming(buffer, s, index, bpm).duration;
  const ctx = new OfflineAudioContext(
    buffer.numberOfChannels,
    Math.max(96, Math.ceil(duration * rate)),
    rate,
  );
  const engine = {
    ctx,
    hits: new Set(),
    channels: { 7: ctx.destination },
    fade: Engine.prototype.fade,
  };
  playSlice(engine, buffer, s, encode(index, repeat), 0, bpm, duration);
  const out = await ctx.startRendering();
  return Array.from({ length: out.numberOfChannels }, (_, i) =>
    out.getChannelData(i),
  );
}
export async function sampleShots(song, mode, bpm, slots) {
  const s = song.sample,
    buffer = await decode(s);
  if (mode === "full")
    return [
      {
        label: "08-Sample-Full",
        channels: await renderSlice(buffer, { ...s, cuts: [0, 1] }, 0, bpm),
      },
    ];
  const ids =
    mode === "used" ? usedSlices(song, slots) : s.cuts.slice(1).keys();
  const items = [];
  for (const i of ids)
    items.push({
      label: "08-Sample-" + String(i + 1).padStart(2, "0"),
      channels: await renderSlice(buffer, s, i, bpm),
    });
  return items;
}
