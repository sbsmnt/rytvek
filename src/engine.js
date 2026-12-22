// Modified web adaptation 2026-12-18. GPL-3.0-only, see LICENSE and NOTICE.md.
// LXR DSPAudio original Copyright (C) 2012-2026 Erica Synths.
// DrumVoice, Snare, CymbalVoice and HiHat simplified for cached Web Audio hits.
export const names = [
  "Kick",
  "Low tom",
  "High tom",
  "Snare",
  "Cymbal",
  "Closed hat",
  "Open hat",
];
export const colors = [
  "#55edff",
  "#93a1ff",
  "#c889ff",
  "#ff7297",
  "#ffc06a",
  "#cbfc64",
  "#58f5ba",
  "#f984e9",
];
export const defaults = [
  [54, 420, 72, 8, 35, 3800, 20, 88],
  [110, 345, 42, 18, 16, 2200, 10, 75],
  [178, 230, 30, 30, 14, 3500, 8, 70],
  [185, 215, 35, 74, 40, 6900, 15, 82],
  [540, 690, 68, 76, 15, 3600, 6, 52],
  [940, 72, 72, 64, 18, 6100, 6, 57],
  [940, 350, 72, 64, 18, 6100, 6, 57],
];
export function specs(i) {
  const metal = i >= 4;
  return [
    ["Pitch", metal ? 120 : 30, metal ? 1900 : 500, " Hz"],
    ["Decay", 20, 1400, " ms"],
    [metal ? "FM 1" : "Sweep", 0, 100, "%"],
    [metal ? "FM 2" : i === 3 ? "Noise" : "FM", 0, 100, "%"],
    ["Attack click", 0, 100, "%"],
    [metal ? "High pass" : "Low pass", 100, 16000, " Hz"],
    ["Drive", 0, 100, "%"],
    ["Level", 0, 100, "%"],
  ];
}
import { curves } from "./mod.js";
function fallback(i, params, sr, curve) {
  let [hz, ms, sweep, fm, click, cut, drive, level] = params;
  const data = new Float32Array(curve?.count ?? Math.ceil(sr * ms * 0.0015));
  let metal = i >= 4,
    tau = Math.PI * 2,
    coeff = 1 - Math.exp((-tau * cut) / sr);
  let seed = 1234567,
    phase = 0,
    a = 0,
    b = 0;
  // distortion.c setDistortionShape / calcDistBlock, normalized float input
  let d = drive * 0.0095,
    k = (2 * d) / (1 - d);
  let elapsed = 0,
    p = 0;
  for (let j = 0; j < data.length; j++) {
    let t = j / sr,
      progress = (t * 1000) / ms;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    if (curve) {
      const off = (j >> 6) * 8;
      const param = (n) =>
        curve.buf[off + n] +
        ((curve.buf[off + n + 8] - curve.buf[off + n]) * (j % 64)) / 64;
      hz = param(0);
      ms = param(1);
      sweep = param(2);
      fm = param(3);
      click = param(4);
      coeff = param(5);
      drive = param(6);
      level = param(7);
      progress = elapsed;
      elapsed += 1000 / (sr * ms);
      d = drive * 0.0095;
      k = (2 * d) / (1 - d);
    }
    p += (hz * tau) / sr;
    phase += (tau * hz * (1 + sweep * 0.09 * Math.exp(-t * 95))) / sr;
    let x;
    if (metal) {
      const mod =
        sweep * 0.14 * Math.sin(p * 1.447) + fm * 0.14 * Math.sin(p * 3.153);
      x = 0.72 * Math.sin(p + mod) + 0.28 * noise;
    } else if (i === 3) {
      x =
        Math.sin(phase) * (1 - fm * 0.01) * Math.exp(-progress * 3) +
        noise * fm * 0.01;
    } else
      x = Math.sin(
        phase + fm * 0.045 * Math.sin(p * 2.013) * Math.exp(-progress * 6),
      );
    x += noise * click * 0.01 * Math.exp(-t * 420);
    // Two cascaded poles adapted from ResonantFilter.c SVF_calcBlockZDF (q=0).
    a += coeff * (Math.max(-1, Math.min(1, x)) - a);
    b += coeff * (a - b);
    x =
      (metal ? x - a : b) *
      Math.exp(-5 * progress) *
      Math.min(1, t * 4000, (data.length - j) / 80);
    data[j] = (level * 0.01 * (1 + k) * x) / (1 + k * Math.abs(x));
  }
  return data;
}
export function interval(bpm, swing, n) {
  return (15 / bpm) * (1 + ((n % 2 ? -1 : 1) * swing) / 100);
}
export function compressor(c) {
  const node = c.createDynamicsCompressor();
  node.threshold.value = -6;
  node.ratio.value = 12;
  return node;
}
const channelGain = (v) => (v <= -60 ? 0 : 10 ** (v / 20));
export class Engine {
  cache = new Map();
  hits = new Set();
  // Both the live and offline transports use the same signal path.
  connect(c, levels, volume = 100) {
    this.ctx = c;
    this.out = c.createGain();
    this.out.gain.value = volume / 100;
    this.channels = [...names, "Sample"].map((_, i) => {
      const g = c.createGain();
      g.gain.value = channelGain(levels?.[i] ?? 0);
      g.connect(this.out);
      return g;
    });
    this.out.connect(compressor(c)).connect(c.destination);
  }
  async start() {
    if (!this.ctx) this.connect(new AudioContext(), this.levels);
    await this.ctx.resume();
  }
  mix(levels = names.map(() => 0)) {
    this.levels = levels;
    this.channels?.forEach((g, i) =>
      g.gain.setTargetAtTime(
        channelGain(levels[i] ?? 0),
        this.ctx.currentTime,
        0.008,
      ),
    );
  }
  hit(i, params, accent, time = this.ctx.currentTime, ctx, gainScale = 1) {
    const c = this.ctx,
      key = i + ":" + params.join();
    const moving = ctx?.mods?.some((m) => m.dest >= 0 && m.depth);
    let buffer = moving ? null : this.cache.get(key);
    if (!buffer) {
      const samples = render(i, params, c.sampleRate, ctx);
      buffer = c.createBuffer(1, samples.length, c.sampleRate);
      buffer.copyToChannel(samples, 0);
      if (this.cache.size >= 48)
        this.cache.delete(this.cache.keys().next().value);
      if (!moving) this.cache.set(key, buffer);
    }
    const group = Math.min(i, 5);
    for (const h of this.hits)
      if (h.group === group && h.time <= time && !h.ended) this.fade(h, time);
    const source = c.createBufferSource(),
      gain = c.createGain();
    source.buffer = buffer;
    gain.gain.value = (accent === 2 ? 0.75 : 0.48) * gainScale;
    source.connect(gain).connect(this.channels[i]);
    const h = { source, gain, group, time };
    this.hits.add(h);
    source.onended = () => this.hits.delete(h);
    source.start(time);
    return h;
  }
  // Scheduled repeats stop when the voice plays again.
  cut(group, time) {
    for (const h of this.hits)
      // A repeat that lands on the new hit gives way to it, whatever the rounding.
      if (h.roll && h.group === group && h.time > time - 0.0005) {
        h.ended = true;
        h.end = h.time;
        h.gain.disconnect();
        h.source.stop(h.time);
        this.hits.delete(h);
      }
  }
  fade(h, time) {
    h.ended = true;
    h.gain.gain.cancelScheduledValues(time);
    h.gain.gain.setTargetAtTime(0, time, 0.001);
    h.end = time + 0.008;
    h.source.stop(h.end);
  }
  stop() {
    for (const h of this.hits) this.fade(h, this.ctx.currentTime);
  }
}
import bytes from "./wasm.js";
let dsp;
try {
  const binary = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0));
  dsp = new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
} catch {}
export const backend = dsp ? "WASM" : "JS";
export function render(i, params, sr = 44100, ctx) {
  const curve = curves(params, specs(i), sr, ctx, sr <= 192000 ? dsp : null);
  if (!dsp || sr > 192000) return fallback(i, params, sr, curve);
  const count = curve?.count ?? Math.ceil(sr * params[1] * 0.0015);
  const args = params.with(5, 1 - Math.exp((-2 * Math.PI * params[5]) / sr));
  const ptr = dsp.render(i, count, sr, ...args, curve ? 1 : 0);
  return new Float32Array(dsp.memory.buffer, ptr, count).slice();
}
