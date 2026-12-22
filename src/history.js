// Undo and redo for the sequencer and the song. Projects never change in place, so keeping
// older versions of these fields costs little.
const fields = [
  "patterns",
  "velocities",
  "retrigs",
  "locks",
  "lengths",
  "arrangement",
];
const limit = 100,
  // Moves of one knob or slider this close together count as one edit.
  pause = 1000;
export const emptyHistory = { past: [], future: [] };
const keep = (song) => Object.fromEntries(fields.map((f) => [f, song[f]]));
export const sameSteps = (a, b) =>
  fields.every(
    (f) => a[f] === b[f] || JSON.stringify(a[f]) === JSON.stringify(b[f]),
  );
// Call before an edit. `where` is the place to show again when it is undone.
export function record({ past }, song, where, tag, now) {
  const last = past.at(-1);
  if (tag && last?.tag === tag && now - last.time < pause)
    return { past: past.with(-1, { ...last, time: now }), future: [] };
  return {
    past: [...past, { ...keep(song), where, tag, time: now }].slice(-limit),
    future: [],
  };
}
const swap = (from, to, song) => {
  const { where, tag, time, ...values } = from.at(-1);
  return {
    from: from.slice(0, -1),
    to: [...to, { ...keep(song), where }],
    where,
    values,
  };
};
// Both return the history, the fields to restore and the place of the edit.
export function undo({ past, future }, song) {
  if (!past.length) return null;
  const { from, to, where, values } = swap(past, future, song);
  return { history: { past: from, future: to }, where, values };
}
export function redo({ past, future }, song) {
  if (!future.length) return null;
  const { from, to, where, values } = swap(future, past, song);
  return { history: { past: to, future: from }, where, values };
}
