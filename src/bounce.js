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
  { bits = 16, bpm = song.bpm, tail = false, progress = () => {} } = {},
) {
  const length = song.lengths[song.slot],
    seq = song.patterns[song.slot];
  const hasSample =
    song.sample.enabled &&
    isAudible(song, 7) &&
    seq[7].slice(0, length).some(Boolean);
  const buffer = hasSample ? await decode(song.sample) : null;
  const delay = await (latency ??= measureDelay());
  const duration = (length * 15) / bpm,
    frames = Math.round(duration * rate);
  // For a loop render the preceding cycle to carry releases across the downbeat.
  // A one-pass bounce starts from silence and allows up to 3 seconds of release.
  const pre = tail ? 0 : frames;
  const c = new OfflineAudioContext(
    2,
    pre + frames + delay + (tail ? rate * 3 : 0),
    rate,
  );
  const engine = new Engine();
  engine.connect(c, song.levels, song.volume);
  for (let step = tail ? 0 : -length; step < length; step++) {
    const phase =
      ((step + (Math.abs(step) % 2 ? song.swing / 100 : 0)) * 15) / bpm;
    scheduleStep(
      engine,
      song,
      buffer,
      step,
      Math.max(0, pre / rate + phase),
      bpm,
      song.swing,
      phase,
    );
    if ((step + 1) % 16 === 0) {
      progress(step + 1 + (tail ? 0 : length), length * (tail ? 1 : 2));
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  const result = await c.startRendering();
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
      "The pattern is silent. Check its steps, mute, solo and master level.",
    );
  const title = safeName(song.title),
    pattern = safeName(song.labels[song.slot], "Pattern");
  const filename =
    title +
    "-" +
    "ABCD"[song.slot] +
    "-" +
    pattern +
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
