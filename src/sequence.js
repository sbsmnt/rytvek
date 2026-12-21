import { velocityGain, velocityAt } from "./velocity.js";
import { interval } from "./engine.js";
import { sound } from "./project.js";
import { playSlice } from "./samples.js";

export const isAudible = (song, i) =>
  !song.mute.includes(i) && (!song.solo.length || song.solo.includes(i));
export function scheduleStep(
  engine,
  s,
  buffer,
  step,
  time,
  bpm,
  swing,
  phaseTime = time,
  origin = 0,
) {
  const n =
    ((step % s.lengths[s.slot]) + s.lengths[s.slot]) % s.lengths[s.slot];
  s.patterns[s.slot].forEach((row, i) => {
    if (!row[n] || !isAudible(s, i)) return;
    triggerStep(
      engine,
      s,
      buffer,
      i,
      step,
      time,
      bpm,
      swing,
      phaseTime,
      origin,
    );
  });
  return n;
}

export function triggerStep(
  engine,
  s,
  buffer,
  i,
  step,
  time,
  bpm,
  swing,
  phaseTime = time,
  // Steps played before this pattern, so synced modulation runs on through a sequence.
  origin = 0,
) {
  const length = s.lengths[s.slot],
    n = ((step % length) + length) % length;
  const row = s.patterns[s.slot][i];
  if (!row[n]) return;
  const scale = velocityGain(velocityAt(s, i, n));
  if (i === 7) {
    if (s.sample.enabled)
      playSlice(
        engine,
        buffer,
        s.sample,
        row[n],
        time,
        bpm,
        interval(bpm, swing, n),
        scale,
      );
    return;
  }
  engine.hit(
    i,
    sound(s, i, n),
    row[n],
    time,
    {
      mods: s.mods[Math.min(i, 5)],
      time: phaseTime,
      bpm,
      beat: (origin + step + (n % 2 ? swing / 100 : 0)) / 4,
    },
    scale,
  );
}
