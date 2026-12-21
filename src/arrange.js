// A song is a list of rows. Each plays one pattern a number of times.
export const maxRows = 64,
  maxRepeat = 16;
export const emptySong = () => ({ loop: true, rows: [] });
export const checkArrangement = (a) =>
  !!a &&
  typeof a.loop === "boolean" &&
  Array.isArray(a.rows) &&
  a.rows.length <= maxRows &&
  a.rows.every(
    (row) =>
      !!row &&
      Number.isInteger(row.slot) &&
      row.slot >= 0 &&
      row.slot <= 3 &&
      Number.isInteger(row.repeat) &&
      row.repeat >= 1 &&
      row.repeat <= maxRepeat,
  );
export const rowSteps = (song, { slot, repeat }) => song.lengths[slot] * repeat;
export const songSteps = (song, end = song.arrangement.rows.length) =>
  song.arrangement.rows
    .slice(0, end)
    .reduce((sum, row) => sum + rowSteps(song, row), 0);
// Every pattern in playing order, with repeats written out.
export const songSlots = (song) =>
  song.arrangement.rows.flatMap(({ slot, repeat }) => Array(repeat).fill(slot));
const at = (song, row, pass, step) => ({
  row,
  pass,
  step,
  slot: song.arrangement.rows[row].slot,
});
// The place a number of steps into the song. Null when it is empty or over.
export function locate(song, n) {
  const { rows, loop } = song.arrangement,
    total = songSteps(song);
  if (!total || (n >= total && !loop)) return null;
  let left = n % total;
  for (const [row, item] of rows.entries()) {
    const steps = rowSteps(song, item),
      length = song.lengths[item.slot];
    if (left < steps)
      return at(song, row, Math.floor(left / length), left % length);
    left -= steps;
  }
}
// The next step, following from the last one. Edits made while playing then change what
// comes next, not where the song is.
export function advance(song, { row, pass, step }) {
  const { rows, loop } = song.arrangement,
    current = rows[row];
  if (current) {
    if (step + 1 < song.lengths[current.slot])
      return at(song, row, pass, step + 1);
    if (pass + 1 < current.repeat) return at(song, row, pass + 1, 0);
  }
  if (current && row + 1 < rows.length) return at(song, row + 1, 0, 0);
  return loop && rows.length ? at(song, 0, 0, 0) : null;
}
export function moveRow(rows, from, to) {
  const next = rows.toSpliced(from, 1);
  return next.toSpliced(to, 0, rows[from]);
}
