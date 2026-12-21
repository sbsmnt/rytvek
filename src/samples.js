import { resolveBreak } from "./breaks.js";
import { sliceOf, repeats } from "./generation.js";
// Every audio file in src/audio is embedded when the app is built. The folder is optional
// and stays out of the repository. Without it the break slicer asks for an upload.
const found = import.meta.glob(
  "./audio/*.{wav,mp3,ogg,flac,m4a,aac,WAV,MP3,OGG,FLAC,M4A,AAC}",
  { eager: true, query: "?inline", import: "default" },
);
const urls = Object.fromEntries(
  Object.entries(found).map(([path, url]) => [path.split("/").at(-1), url]),
);
export const breaks = Object.keys(urls).sort((a, b) =>
  a.localeCompare(b, "en", { numeric: true }),
);
export const bundled = (s) => resolveBreak(breaks, s);
// Store the name once a lane is in use, so files added later cannot change the project.
export const pin = (s) =>
  s.source === 3 || s.file || !bundled(s) ? {} : { file: bundled(s) };
const urlOf = (s) => (s.source === 3 ? s.data : urls[bundled(s)]);
export const hasAudio = (s) => Boolean(urlOf(s));
let last;
export async function decode(s) {
  const url = urlOf(s);
  if (!url)
    throw Error(
      "The sample track has no audio. Load a file in the break slicer, or mute the track.",
    );
  if (last?.url === url) return last.buffer;
  const bytes = Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) =>
    c.charCodeAt(0),
  );
  const buffer = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(
    bytes.buffer,
  );
  if (buffer.duration < 0.05 || buffer.duration > 60)
    throw Error("Choose a clip between 50 ms and 60 seconds.");
  last = { url, buffer };
  return buffer;
}
export function sliceTiming(buffer, s, index, bpm) {
  const rate =
    2 ** (s.pitch / 12) *
    (s.fit ? (buffer.duration * bpm) / (240 * s.bars) : 1);
  const offset = s.cuts[index] * buffer.duration;
  const span = (s.cuts[index + 1] - s.cuts[index]) * buffer.duration;
  return { rate, offset, duration: span / rate };
}
export function playSlice(
  engine,
  buffer,
  s,
  code,
  time,
  bpm,
  stepDuration,
  gainScale = 1,
) {
  if (!buffer || !code) return;
  const c = engine.ctx,
    index = sliceOf(code) % (s.cuts.length - 1);
  const { rate, offset, duration: full } = sliceTiming(buffer, s, index, bpm);
  const repeat = repeats(code);
  let hit;
  for (let r = 0; r < repeat; r++) {
    const at = time + (r * stepDuration) / repeat;
    const duration = Math.min(
      full,
      repeat > 1 ? stepDuration / repeat : Infinity,
    );
    const source = c.createBufferSource(),
      gain = c.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    for (const h of engine.hits)
      if (h.group === 7 && !h.ended && h.time <= at) engine.fade(h, at);
    const fade = Math.min(0.002, duration * 0.3);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.8 * gainScale, at + fade);
    gain.gain.setValueAtTime(0.8 * gainScale, at + duration - fade);
    gain.gain.linearRampToValueAtTime(0, at + duration);
    source.connect(gain).connect(engine.channels[7]);
    const h = { source, gain, group: 7, time: at };
    engine.hits.add(h);
    source.onended = () => engine.hits.delete(h);
    source.start(at, offset, duration * rate);
    hit = h;
  }
  return hit;
}
