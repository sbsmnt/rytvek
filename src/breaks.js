// Projects saved before samples were stored by name use these positions.
const legacy = ["02", "03", "04"].map(
  (n) => "KAB1_174_AmenBreak_Cut_" + n + "_Fortified.wav",
);
export function labelOf(file) {
  const i = legacy.indexOf(file);
  return i < 0
    ? file.replace(/\.[^.]+$/, "")
    : "Amen 0" + (i + 2) + " · 174 BPM";
}
// Find the bundled file a project plays. A named file must match exactly, so a project never
// switches to another sound unnoticed. Unnamed ones fall back to the first file available.
export function resolveBreak(files, s) {
  if (s.source === 3) return "";
  const wanted = s.file || legacy[s.source];
  if (files.includes(wanted)) return wanted;
  return s.file ? "" : (files[0] ?? "");
}
