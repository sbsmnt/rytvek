// Retriggers repeat a hit at a fixed rate. The options match the retrigs of a Digitakt II, so
// they can move to its sequencer as they are.
import { repeats } from "./generation.js";

// Parts of a bar, so 16 is one hit per step and 32 is two.
export const rates = [8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80];
// In steps
export const spans = [0.5, 1, 2, 3, 4, 6, 8];
// -64 fades out over the length, -32 fades to half, 64 fades in.
export const fades = [0, -32, -64, 64];
export const defaultRetrig = { rate: 32, length: 1, fade: 0 };

// Slices drawn with the ×2 and ×4 brushes repeat within their step.
export function retrigAt(song, i, n) {
  const own = song.retrigs?.[song.slot]?.[i + ":" + n];
  if (own) return own;
  const code = song.patterns[song.slot][i][n];
  return i === 7 && code && repeats(code) > 1
    ? { rate: 16 * repeats(code), length: 1, fade: 0 }
    : null;
}
// The hits of a retrigger: how many steps after the first, and how loud.
export function rolls({ rate, length, fade }) {
  const out = [];
  for (let k = 0; (k * 16) / rate < length - 1e-6; k++) {
    const at = (k * 16) / rate,
      part = at / length;
    out.push({
      at,
      gain: 1 - (Math.abs(fade) / 64) * (fade < 0 ? part : 1 - part),
    });
  }
  return out;
}
export function setRetrig(values, i, n, retrig) {
  const copy = { ...values },
    key = i + ":" + n;
  if (retrig) copy[key] = retrig;
  else delete copy[key];
  return copy;
}
export const checkRetrigs = (values, grid) =>
  !!values &&
  typeof values === "object" &&
  !Array.isArray(values) &&
  Object.entries(values).every(([key, r]) => {
    if (!/^[0-7]:(?:[0-9]|[1-5][0-9]|6[0-3])$/.test(key)) return false;
    const [i, n] = key.split(":");
    return (
      !!grid[i][n] &&
      !!r &&
      rates.includes(r.rate) &&
      spans.includes(r.length) &&
      fades.includes(r.fade)
    );
  });
