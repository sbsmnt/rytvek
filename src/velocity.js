// A missing entry is unity. The voice Level, its modulation and mixer still apply.
export const velocityAt = (song, i, n) =>
  song.velocities?.[song.slot]?.[i + ":" + n] ?? 127;
export const velocityGain = (v) => v / 127;
export function setVelocity(values, i, n, v) {
  const copy = { ...values },
    key = i + ":" + n;
  if (v === 127) delete copy[key];
  else copy[key] = v;
  return copy;
}
export function activeVelocities(grid, values) {
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => {
      const [i, n] = key.split(":");
      return grid[i][n];
    }),
  );
}
export function checkVelocityMap(values, grid) {
  return (
    !!values &&
    typeof values === "object" &&
    !Array.isArray(values) &&
    Object.entries(values).every(([key, v]) => {
      if (
        !/^[0-7]:(?:[0-9]|[1-5][0-9]|6[0-3])$/.test(key) ||
        !Number.isInteger(v) ||
        v < 1 ||
        v > 127
      )
        return false;
      const [i, n] = key.split(":");
      return !!grid[i][n];
    })
  );
}
