import { shapes, signal } from "./mod";

const W = 48,
  H = 22;
const y = (v) => (H / 2 - v * (H / 2 - 2)).toFixed(2);
// Drawn from the same function the engine uses. Two cycles show how each shape repeats.
// Random holds one value per cycle, so it needs more to read as steps.
function lfoPath(shape, index) {
  const m = { shape, sync: false, hz: shape === "Random" ? 6 : 2 };
  let path = "";
  for (let i = 0; i <= 96; i++)
    path +=
      (i ? "L" : "M") +
      (i / 96) * W +
      " " +
      y(signal(m, Math.min(i / 96, 0.9999), {}, index));
  return path;
}
const paths = [0, 1].map((index) =>
  Object.fromEntries(shapes.map((shape) => [shape, lfoPath(shape, index)])),
);
export function ShapePicker({ title, index, value, set }) {
  return (
    <div className="shapePicker">
      <div>
        Shape<output>{value}</output>
      </div>
      <div role="group" aria-label={title + " shape"}>
        {shapes.map((shape) => (
          <button
            type="button"
            key={shape}
            aria-label={shape}
            title={shape}
            aria-pressed={shape === value}
            onClick={() => set(shape)}
          >
            <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
              <path d={paths[index][shape]} />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}
// Attack and release keep their proportions. The width always covers the whole envelope.
export function EnvelopeShape({ attack, release }) {
  const peak = (attack / (attack + release)) * 200;
  const line = `M0 46L${peak.toFixed(2)} 4L200 46`;
  return (
    <svg
      className="envelopeShape"
      viewBox="0 0 200 50"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path className="fill" d={line + "Z"} />
      <path d={line} />
    </svg>
  );
}
