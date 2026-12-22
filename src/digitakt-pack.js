// Renders the samples a Digitakt II project needs and packs both with instructions.
import { strToU8, zipSync } from "fflate";
import { deviceName, digitaktProject, plan } from "./digitakt.js";
import { shot } from "./pack.js";
import { usedPatterns } from "./project.js";
import { decode } from "./samples.js";
import { renderSlice } from "./slices.js";
import { peak, safeName, wav } from "./wav.js";

const instructions = (title, folder, count) =>
  `${title} for Digitakt II

1. Open Elektron Transfer and connect the Digitakt II.
2. In Transfer, import ${title}.dt2prj into an EMPTY project slot. Importing replaces
   whatever is in the slot you choose.
3. Drop the folder "${folder}" onto the device, inside INCOMING.
4. On the Digitakt II, load the project ${title}.
5. Press FUNC + SAMPLING, choose +DRIVE and open INCOMING / ${folder}.
6. Press RIGHT, choose SELECT ALL, then press RIGHT again and choose LOAD TO PROJECT.
7. Save the project.

The ${count} samples fill the empty sample slots in order, starting at A001. The tracks
already point at those slots, so load the whole folder in one go, before any other sample.
If a track plays the wrong sound, check that 001 is in slot A001.

Patterns A to D are A01 to A04. Tracks 1 to 7 are the drum voices and track 8 is the
sample track. Slices and hits with parameter locks use sample locks. Retriggers are retrigs
on their trigs, so you can edit them on the RETRIG PARAMETERS page.

This is an unofficial format, not made or approved by Elektron. Back up your projects
in Transfer first.
`;

export async function exportDigitakt(
  song,
  { bpm = song.bpm, sampleReady = false, progress = () => {} } = {},
) {
  if (!usedPatterns(song).length)
    throw Error("These patterns are empty. Add some steps first.");
  const layout = plan(song, { sample: sampleReady });
  const { samples } = layout;
  const buffer = samples.some((x) => x.i === 7)
    ? await decode(song.sample)
    : null;
  const rendered = [];
  for (const [n, item] of samples.entries()) {
    rendered.push(
      item.i === 7
        ? await renderSlice(buffer, song.sample, item.index, bpm)
        : [shot(song, { ...item, step: 0 }, bpm)],
    );
    if (n % 8 === 0) {
      progress(n + 1, samples.length);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  // Mixer levels go into the samples and one gain covers them all, so the tracks keep their
  // balance at default levels. The slice player already applies its own 0.8.
  const mix = samples.map(({ i }) =>
    song.levels[i] <= -60
      ? 0
      : 10 ** (song.levels[i] / 20) * (i === 7 ? 1 : 0.75),
  );
  const loudest = Math.max(...rendered.map((x, n) => peak(x) * mix[n]));
  if (loudest < 1 / 32768)
    throw Error("Every voice is silent. Check the Level knobs and mixer.");
  const gain = 10 ** (-1 / 20) / loudest;
  const title = deviceName(song.title, "RYTVEK"),
    folder = safeName(song.title),
    root = folder + "-DT2/";
  const files = {
    [root + title + ".dt2prj"]: digitaktProject(layout, {
      title,
      bpm,
      swing: song.swing,
    }),
    [root + "READ ME.txt"]: strToU8(
      instructions(title, folder, samples.length),
    ),
  };
  // Silent voices stay in, since a missing file would shift every slot after it.
  samples.forEach(({ label }, n) => {
    const name = String(n + 1).padStart(3, "0") + "-" + safeName(label);
    files[root + folder + "/" + name + ".wav"] = wav(
      rendered[n],
      16,
      gain * mix[n],
    );
  });
  return {
    data: zipSync(files, { level: 0 }),
    count: samples.length,
    project: title + ".dt2prj",
    skipped: [],
    filename: folder + "-Digitakt-II.zip",
  };
}
