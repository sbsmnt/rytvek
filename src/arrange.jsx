import { memo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  ListMusic,
  Minus,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { colors } from "./engine";
import { maxRepeat, maxRows, moveRow, rowSteps, songSteps } from "./arrange.js";
import "./arrange.css";

const letters = "ABCD";
// One ink per pattern, so repeats are easy to spot along the song.
const inks = [0, 2, 4, 6].map((i) => colors[i]);
const clockTime = (seconds) =>
  Math.floor(Math.round(seconds) / 60) +
  ":" +
  String(Math.round(seconds) % 60).padStart(2, "0");

// One path per lane keeps a long song light to draw.
const Thumb = memo(function Thumb({ grid, length, lanes }) {
  return (
    <svg
      viewBox={"0 0 " + length + " " + lanes}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {grid.slice(0, lanes).map((row, i) => (
        <path
          key={i}
          fill={colors[i]}
          d={row
            .slice(0, length)
            .map((v, n) => (v ? `M${n + 0.1} ${i + 0.15}h.8v.7h-.8z` : ""))
            .join("")}
        />
      ))}
    </svg>
  );
});

export function Arrangement({
  song,
  set,
  now,
  bpm,
  external,
  playFrom,
  edit,
  tools: history,
}) {
  const [selected, select] = useState(null),
    [dragged, drag] = useState(null),
    [over, hover] = useState(null);
  const { rows, loop } = song.arrangement;
  const lanes = song.sample.enabled ? 8 : 7;
  const chosen = selected !== null && selected < rows.length ? selected : null;
  const full = rows.length >= maxRows;
  const total = songSteps(song);
  const write = (rows) => set({ ...song.arrangement, rows });
  function insert(row) {
    const index = chosen === null ? rows.length : chosen + 1;
    write(rows.toSpliced(index, 0, row));
    select(index);
  }
  function move(from, to) {
    if (to < 0 || to >= rows.length || from === to) return;
    write(moveRow(rows, from, to));
    select(to);
  }
  function remove(i) {
    write(rows.toSpliced(i, 1));
    select(rows.length > 1 ? Math.min(i, rows.length - 2) : null);
  }
  function key(e, i) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(i);
    } else if (step && e.shiftKey) {
      e.preventDefault();
      move(i, i + step);
    }
  }
  const tools = [
    ["Play from here", Play, () => playFrom(chosen), external],
    ["Edit pattern", Pencil, () => edit(rows[chosen].slot)],
    ["Move earlier", ArrowLeft, () => move(chosen, chosen - 1), chosen === 0],
    [
      "Move later",
      ArrowRight,
      () => move(chosen, chosen + 1),
      chosen === rows.length - 1,
    ],
    ["Duplicate", Copy, () => insert(rows[chosen]), full],
    ["Remove", Trash2, () => remove(chosen)],
  ];
  return (
    <section className="song">
      <div className="bar">
        <h2>
          <ListMusic />
          Song
        </h2>
        <output>
          {rows.length
            ? total / 16 +
              (total === 16 ? " bar · " : " bars · ") +
              clockTime((total * 15) / bpm)
            : "Empty"}
        </output>
        <div className="space" />
        {history}
        <Button
          size="sm"
          variant={loop ? "secondary" : "ghost"}
          aria-pressed={loop}
          title="Start again when the song ends"
          onClick={() => set({ ...song.arrangement, loop: !loop })}
        >
          <Repeat />
          Loop
        </Button>
      </div>
      <div className="songAdd" role="group" aria-label="Add a pattern">
        <small>{chosen === null ? "ADD" : "ADD AFTER " + (chosen + 1)}</small>
        {song.labels.map((label, slot) => (
          <button
            type="button"
            key={slot}
            style={{ "--ink": inks[slot] }}
            aria-label={"Add pattern " + letters[slot]}
            disabled={full}
            onClick={() => insert({ slot, repeat: 1 })}
          >
            <Plus />
            <b>{letters[slot]}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>
      {rows.length ? (
        <ol className="songRows">
          {rows.map((row, i) => {
            const { slot, repeat } = row,
              length = song.lengths[slot],
              playing = now?.row === i;
            const done = playing ? now.pass * length + now.step + 1 : 0;
            function setRepeat(n) {
              write(rows.with(i, { slot, repeat: n }));
            }
            return (
              <li
                key={i}
                style={{ "--ink": inks[slot] }}
                className={
                  (i === chosen ? "chosen " : "") +
                  (playing ? "playing " : "") +
                  (i === over && dragged !== null && i !== dragged
                    ? "target"
                    : "")
                }
                draggable
                onDragStart={(e) => {
                  drag(i);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", String(i));
                }}
                onDragOver={(e) => {
                  if (dragged === null) return;
                  e.preventDefault();
                  hover(i);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged !== null) move(dragged, i);
                }}
                onDragEnd={() => {
                  drag(null);
                  hover(null);
                }}
              >
                <button
                  type="button"
                  className="songBlock"
                  aria-pressed={i === chosen}
                  aria-current={playing || undefined}
                  aria-label={
                    i +
                    1 +
                    ". Pattern " +
                    letters[slot] +
                    ", " +
                    song.labels[slot] +
                    ", " +
                    repeat +
                    (repeat === 1 ? " time" : " times")
                  }
                  onClick={() => select(i === chosen ? null : i)}
                  onKeyDown={(e) => key(e, i)}
                >
                  <span className="songHead">
                    <small>{String(i + 1).padStart(2, "0")}</small>
                    <b>{letters[slot]}</b>
                    <span>{song.labels[slot]}</span>
                  </span>
                  <Thumb
                    grid={song.patterns[slot]}
                    length={length}
                    lanes={lanes}
                  />
                </button>
                <div className="songRepeat">
                  <button
                    type="button"
                    aria-label={"Fewer repeats for row " + (i + 1)}
                    disabled={repeat <= 1}
                    onClick={() => setRepeat(repeat - 1)}
                  >
                    <Minus />
                  </button>
                  <output>
                    {playing && repeat > 1
                      ? now.pass + 1 + "/" + repeat
                      : "×" + repeat}
                  </output>
                  <button
                    type="button"
                    aria-label={"More repeats for row " + (i + 1)}
                    disabled={repeat >= maxRepeat}
                    onClick={() => setRepeat(repeat + 1)}
                  >
                    <Plus />
                  </button>
                  <small>{length * repeat} steps</small>
                </div>
                <i
                  className="songProgress"
                  style={{
                    transform: "scaleX(" + done / rowSteps(song, row) + ")",
                  }}
                />
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="songEmpty">
          Add patterns in the order you want to hear them, then press Play.
        </p>
      )}
      <div className="songTools">
        {chosen === null ? (
          <span>
            {rows.length > 0 &&
              "Select a block to edit it, or drag blocks to reorder them."}
          </span>
        ) : (
          tools.map(([label, Icon, act, off]) => (
            <Button
              key={label}
              size="sm"
              variant="ghost"
              disabled={!!off}
              onClick={act}
            >
              <Icon />
              {label}
            </Button>
          ))
        )}
      </div>
    </section>
  );
}
