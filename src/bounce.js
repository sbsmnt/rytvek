import { rate, safeName, peak, wav } from "./wav.js";
import { Engine, compressor } from "./engine.js";
import { decode } from "./samples.js";
import { scheduleStep, isAudible } from "./sequence.js";

// Measure the browser compressor's lookahead once so the first transient stays on the grid.
let latency;
async function measureDelay() {
  const c = new OfflineAudioContext(1, 4096, rate),
    src = c.createBufferSource();
  src.buffer = c.createBuffer(1, 4096, rate);
  src.buffer.getChannelData(0)[0] = 0.1;
  src.connect(compressor(c)).connect(c.destination);
  src.start();
  return Math.max(
    0,
    (await c.startRendering())
      .getChannelData(0)
      .findIndex((v) => Math.abs(v) > 0.001),
  );
}

export async function bounce(
  song,
  {
    bits = 16,
    bpm = song.bpm,
    tail = false,
    // Patterns to play, one after another.
    slots = [song.slot],
    name,
    progress = () => {},
  } = {},
) {
  const length = slots.reduce((sum, slot) => sum + song.lengths[slot], 0);
  const hasSample =
    song.sample.enabled &&
    isAudible(song, 7) &&
    slots.some((slot) =>
      song.patterns[slot][7].slice(0, song.lengths[slot]).some(Boolean),
    );
  const buffer = hasSample ? await decode(song.sample) : null;
  const delay = await (latency ??= measureDelay());
  const duration = (length * 15) / bpm,
    frames = Math.round(duration * rate);
  // For a loop render the pattern before the downbeat to carry its releases across.
  // A one-pass bounce starts from silence and allows up to 3 seconds of release.
  const lead = tail ? 0 : song.lengths[slots.at(-1)];
  // The browser's compressor starts closed and opens within half a second. Without a second of
  // silence first, a one-pass bounce would lose most of its opening hit.
  const pre = tail ? rate : Math.round(((lead * 15) / bpm) * rate);
  const parts = slots.map((slot, i) => ({
    slot,
    origin: slots.slice(0, i).reduce((sum, s) => sum + song.lengths[s], 0),
  }));
  if (lead) parts.unshift({ slot: slots.at(-1), origin: -lead });
  const c = new OfflineAudioContext(
    2,
    pre + frames + delay + (tail ? rate * 3 : 0),
    rate,
  );
  const engine = new Engine();
  engine.connect(c, song.levels, song.volume);
  // Work through the song a bar at a time while it renders. Loading every hit up front makes
  // the time grow with the square of the length.
  const placed = new Set();
  function bar({ slot, origin }, from) {
    const part = { ...song, slot };
    for (let step = from; step < from + 16; step++) {
      const phase =
        ((origin + step + (step % 2 ? song.swing / 100 : 0)) * 15) / bpm;
      scheduleStep(
        engine,
        part,
        buffer,
        step,
        Math.max(0, pre / rate + phase),
        bpm,
        song.swing,
        phase,
        origin,
      );
    }
    for (const hit of engine.hits) {
      placed.add(hit);
      // Choked hits need no more attention.
      if (hit.ended) engine.hits.delete(hit);
    }
    progress(origin + from + 16 + lead, length + lead);
  }
  function drop(time) {
    for (const hit of placed)
      if (hit.end < time) {
        hit.gain.disconnect();
        placed.delete(hit);
      }
  }
  let failure;
  for (const part of parts)
    for (let from = 0; from < song.lengths[part.slot]; from += 16) {
      const time = pre / rate + ((part.origin + from) * 15) / bpm - 0.1;
      // Firefox cannot pause an offline render, so it loads everything first.
      if (time <= 0 || !c.suspend) {
        bar(part, from);
        await new Promise((r) => setTimeout(r, 0));
      } else
        c.suspend(time).then(() => {
          try {
            drop(time);
            bar(part, from);
          } catch (e) {
            failure ??= e;
          }
          c.resume();
        });
    }
  const result = await c.startRendering();
  if (failure) throw failure;
  const channels = [0, 1].map((i) =>
    result.getChannelData(i).subarray(pre + delay),
  );
  if (tail) {
    let end = channels[0].length;
    while (
      end > frames &&
      Math.max(Math.abs(channels[0][end - 1]), Math.abs(channels[1][end - 1])) <
        1e-5
    )
      end--;
    for (let i = 0; i < 2; i++) {
      channels[i] = channels[i].subarray(
        0,
        Math.min(end + 96, channels[i].length),
      );
      for (let j = 0; j < 96; j++)
        channels[i][channels[i].length - 1 - j] *= j / 96;
    }
  } else {
    // Smooth a residual boundary step from non-repeating modulation without fading the downbeat.
    for (const ch of channels) {
      const jump = ch[0] - ch.at(-1);
      for (let j = 0; j < 64; j++)
        ch[ch.length - 1 - j] +=
          jump * (0.5 + 0.5 * Math.cos((Math.PI * j) / 64));
    }
  }
  const pk = peak(channels);
  if (pk < 1 / 32768)
    throw Error(
      (slots.length > 1 ? "These patterns are" : "The pattern is") +
        " silent. Check the steps, mute, solo and master level.",
    );
  const letters = slots.map((slot) => "ABCD"[slot]).join("");
  const filename =
    safeName(song.title) +
    "-" +
    (name ??
      letters +
        "-" +
        (slots.length > 1
          ? "Sequence"
          : safeName(song.labels[slots[0]], "Pattern"))) +
    "-" +
    bpm +
    "bpm-" +
    (tail ? "Tail" : "Loop") +
    ".wav";
  return {
    data: wav(channels, bits, pk > 1 ? 0.999 / pk : 1),
    filename,
    loop: !tail,
    duration: channels[0].length / rate,
  };
}
