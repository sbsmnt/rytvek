// Writes Elektron Digitakt II projects (.dt2prj) with the patterns and tracks filled in.
// The layout follows public format research and was checked against device backups:
// github.com/zhelnov/dt_song_mgmt and github.com/Claptom-music/elektron-project-companion.
//
// A project refers to its samples by a hash that only the device computes. Tracks here point
// at numbered sample slots instead, which fill in order when the samples are loaded.
import { inflateSync, strToU8, zipSync } from "fflate";
import blank from "./digitakt-blank.js";
import { names } from "./engine.js";
import { repeats, sliceOf } from "./generation.js";
import { sound, tracks, usedPatterns } from "./project.js";
import { velocityAt } from "./velocity.js";

const SIZE = 0xdd9404,
  PATTERNS = 0x200,
  PATTERN = 0x15c00,
  KITS = 0xae0200,
  KIT = 0x5800,
  POOLS = 0xda0200,
  GLOBALS = 0xdc8600;
// Offsets within a pattern
const TRACK = 0x4a0,
  LENGTH = 0x48c,
  NOTES = 0x4a04,
  LOCKS = 0x10a04,
  LOCK = 258,
  CONFIG = 0x15aa4;
// Offsets within a kit
const PRESETS = 0x3c,
  PRESET = 1109;
const SAMPLE_PARAMETER = 36;
const BLOCK = 32768;

const viewOf = (bytes) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

// Each bank has 127 usable slots. Its first value means Off.
export const slotNumber = (i) => Math.floor(i / 127) * 128 + (i % 127) + 1;
const SLOTS = 127 * 8;

export const deviceName = (text, fallback) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]+/g, " ")
    .replace(/ +/g, " ")
    .trim()
    .slice(0, 15)
    .trim() || fallback;

const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});
// CRC-32 with a zero initial value, unlike the one in ZIP files.
export function checksum(bytes) {
  let crc = 0;
  for (const byte of bytes) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255];
  return ~crc >>> 0;
}

function lz4(bytes) {
  const out = [],
    view = viewOf(bytes),
    seen = new Int32Array(4096).fill(-1);
  const extra = (n) => {
    for (; n >= 255; n -= 255) out.push(255);
    out.push(n);
  };
  let from = 0,
    at = 0;
  function emit(end, distance, match) {
    const literals = end - from;
    out.push(
      (Math.min(literals, 15) << 4) | (distance ? Math.min(match - 4, 15) : 0),
    );
    if (literals >= 15) extra(literals - 15);
    for (let i = from; i < end; i++) out.push(bytes[i]);
    if (!distance) return;
    out.push(distance & 255, distance >> 8);
    if (match - 4 >= 15) extra(match - 19);
  }
  // The format ends every block with literals.
  while (at + 12 <= bytes.length) {
    const word = view.getUint32(at, true),
      key = Math.imul(word, 0x9e3779b1) >>> 20,
      previous = seen[key];
    seen[key] = at;
    if (previous < 0 || view.getUint32(previous, true) !== word) {
      at++;
      continue;
    }
    let end = at + 4;
    while (end < bytes.length - 5 && bytes[end] === bytes[end - at + previous])
      end++;
    emit(at, at - previous, end - at);
    from = at = end;
  }
  emit(bytes.length);
  return Uint8Array.from(out);
}

// 31-byte header, LZ4 blocks with their lengths, a zero length, then the checksum footer.
function container(image) {
  const blocks = [];
  for (let i = 0; i < image.length; i += BLOCK)
    blocks.push(lz4(image.subarray(i, i + BLOCK)));
  const length = blocks.reduce((sum, b) => sum + b.length + 4, 4);
  const out = new Uint8Array(31 + length + 12),
    view = viewOf(out);
  view.setUint32(0, 0xac11d303);
  view.setUint32(4, 0x02000400);
  out.set([0x10, ...strToU8("0070")], 8);
  view.setUint32(13, 1);
  view.setUint32(17, 4);
  view.setUint32(21, 0);
  view.setUint32(25, SIZE);
  out.set([1, 12], 29);
  let at = 31;
  for (const block of blocks) {
    view.setUint32(at, block.length);
    out.set(block, at + 4);
    at += block.length + 4;
  }
  at += 4;
  view.setUint32(at, checksum(out.subarray(31, at)));
  view.setUint32(at + 4, length);
  view.setUint32(at + 8, 0xaaa1daaa);
  return out;
}

function blankImage() {
  const records = inflateSync(
    Uint8Array.from(atob(blank), (c) => c.charCodeAt(0)),
  );
  const image = new Uint8Array(SIZE),
    view = viewOf(image);
  view.setUint32(0, 0xbeefbace);
  view.setUint32(4, 4);
  for (let i = 0; i < 128; i++) {
    image.set(records.subarray(0, PATTERN), PATTERNS + i * PATTERN);
    image[PATTERNS + i * PATTERN + CONFIG + 0x1c] = i;
    image.set(records.subarray(PATTERN, PATTERN + KIT), KITS + i * KIT);
  }
  image.set(records.subarray(PATTERN + KIT), POOLS);
  return image;
}

// Lists the samples and the steps that play them. The first slots belong to the tracks, so a
// track plays its own sound without a lock. Slices, retriggers and locked hits come after.
export function plan(song, { sample = song.sample.enabled } = {}) {
  const samples = names.map((name, i) => ({
    i,
    label: name,
    params: song.kit[i],
  }));
  const known = new Map(samples.map((x) => [x.i + ":" + x.params, x.i]));
  function use(key, item) {
    if (!known.has(key)) known.set(key, samples.push(item) - 1);
    return known.get(key);
  }
  const count = song.sample.cuts.length - 1;
  const slots = usedPatterns(song);
  if (sample) {
    // Slices in the order of the break, plain hits before retriggers.
    const codes = slots.flatMap((slot) =>
      song.patterns[slot][7].slice(0, song.lengths[slot]).filter(Boolean),
    );
    const hits = codes.map((c) => [repeats(c), sliceOf(c) % count]);
    for (const [repeat, index] of hits.sort(
      (a, b) => a[0] - b[0] || a[1] - b[1],
    ))
      use("7:" + index + "x" + repeat, {
        i: 7,
        index,
        repeat,
        label:
          "Slice-" +
          String(index + 1).padStart(2, "0") +
          (repeat > 1 ? "-x" + repeat : ""),
      });
  }
  const patterns = song.patterns.map((grid, slot) => {
    const part = { ...song, slot },
      steps = [];
    for (let i = 0; i < (sample ? 8 : 7); i++)
      for (let n = 0; n < song.lengths[slot]; n++) {
        const code = grid[i][n];
        if (!code) continue;
        const velocity = velocityAt(part, i, n);
        if (i === 7) {
          const key = "7:" + (sliceOf(code) % count) + "x" + repeats(code);
          steps.push({ i, n, velocity, sample: known.get(key) });
          continue;
        }
        const params = sound(part, i, n);
        steps.push({
          i,
          n,
          // The engine plays plain hits at 0.48 and accents at 0.75.
          velocity: Math.max(
            1,
            Math.round(velocity * (code === 2 ? 1 : 0.48 / 0.75)),
          ),
          sample: use(i + ":" + params, {
            i,
            params,
            label:
              names[i] +
              "-Lock-" +
              "ABCD"[slot] +
              String(n + 1).padStart(2, "0"),
          }),
        });
      }
    return { label: song.labels[slot], length: song.lengths[slot], steps };
  });
  if (samples.length > SLOTS)
    throw Error("This project needs more samples than a Digitakt II can hold.");
  return { samples, patterns };
}

export function digitaktProject({ patterns }, { title, bpm, swing }) {
  const image = blankImage(),
    view = viewOf(image);
  image.set(strToU8(title), 8);
  // Each project carries its own ID.
  crypto.getRandomValues(image.subarray(24, 28));
  view.setUint16(GLOBALS + 4, bpm * 120);
  patterns.forEach(({ label, length, steps }, p) => {
    const at = PATTERNS + p * PATTERN,
      config = at + CONFIG;
    image.set(strToU8(deviceName(label, "")), config);
    view.setUint16(config + 0x12, bpm * 120);
    view.setUint16(config + 0x14, length);
    // Swing counts up from 50%. Ours is the delay of every second step.
    image[config + 0x18] = Math.min(30, Math.round(swing / 2));
    for (let t = 0; t < 16; t++)
      view.setUint16(at + 4 + t * TRACK + LENGTH, length);
    for (let t = 0; t < tracks.length; t++)
      image.set(
        strToU8(tracks[t].toUpperCase().padEnd(16, "\0")),
        KITS + p * KIT + PRESETS + t * PRESET + 12,
      );
    const rows = new Map();
    steps.forEach(({ i, n, velocity, sample }, j) => {
      // Every second step also carries the swing flag.
      view.setUint16(at + 4 + i * TRACK + n * 2, n % 2 ? 0x391 : 0x381);
      // Four voices per trig: track, step, note, velocity, length, microtiming.
      for (let v = 0; v < 4; v++)
        image.set([i, n, 255, velocity, 255, 0], at + NOTES + j * 24 + v * 6);
      if (sample === i) return;
      if (!rows.has(i)) {
        const row = at + LOCKS + rows.size * LOCK;
        image.fill(255, row, row + LOCK);
        image.set([SAMPLE_PARAMETER, i], row);
        rows.set(i, row);
      }
      view.setUint16(rows.get(i) + 2 + n * 2, slotNumber(sample));
    });
  });
  return zipSync({
    "manifest.json": strToU8(
      JSON.stringify(
        {
          FormatVersion: "1.0",
          ProductType: [],
          Payload: title,
          FileType: "Project",
          FirmwareVersion: "1.15B",
        },
        null,
        2,
      ),
    ),
    [title]: container(image),
  });
}
