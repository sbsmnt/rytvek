import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import {
  Play,
  Square,
  Trash2,
  Upload,
  Volume2,
  Plus,
  Minus,
  RotateCcw,
  AudioLines,
  Grid2x2,
  ChevronDown,
  Copy,
  Headphones,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  Engine,
  names,
  colors,
  defaults,
  specs,
  render,
  interval,
} from "./engine";
import "@fontsource-variable/space-grotesk/index.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./app.css";
import "./features.css";
import "./studio.css";
import { Sampler, VoiceTool } from "./tools";
import { ExportDialog } from "./export";
import { isAudible, scheduleStep } from "./sequence";
import { Projects } from "./projects";
import { Arrangement } from "./arrange.jsx";
import { advance, locate, songSteps } from "./arrange.js";
import { filename, store } from "./storage";
import { decode, hasAudio, pin, playSlice } from "./samples";
import { About } from "./about";
import { sliceOf, encode, repeats } from "./generation";
import { tracks } from "./project";

import { Pages, Mixer, Beats, Modulation, HistoryButtons } from "./features";
import { copyPage, moveStep, replaceRegion } from "./beats";
const engine = new Engine(),
  slots = ["A", "B", "C", "D"],
  steps = Array.from({ length: 16 }, (_, i) => i);
import { check, initial, blank, sound } from "./project";
import { Pad, StepPanel } from "./steps";
import { activeVelocities, setVelocity } from "./velocity";
import { triggerStep } from "./sequence";
import { retrigAt, setRetrig } from "./retrig.js";
import { emptyHistory, record, redo, sameSteps, undo } from "./history.js";
import { SlidersHorizontal } from "lucide-react";
import { Appearance } from "./appearance";
import "./rytvek.css";
import { Follower, sendTicks } from "./midi";
import { LockKeyhole, Cable } from "lucide-react";
async function load() {
  try {
    return check(
      (localStorage.rytvek ?? localStorage.pulsegrid) === "database"
        ? await store("get", localStorage.rytvek ? "rytvek-draft" : "draft")
        : JSON.parse(localStorage.rytvek ?? localStorage.pulsegrid),
    );
  } catch {
    return initial;
  }
}
function Scope({ voice, params, mods, bpm }) {
  const path = useMemo(() => {
    const s = render(voice, params, 44100, { mods, bpm, beat: 0, time: 0 });
    let d = "";
    for (let i = 0; i < 380; i++) {
      const j = Math.floor((s.length * i) / 570);
      let peak = 0;
      for (let k = j; k < ((i + 1) * s.length) / 570; k++)
        if (Math.abs(s[k]) > Math.abs(peak)) peak = s[k];
      d += " " + i + "," + (54 - peak * 50).toFixed(2);
    }
    return d;
  }, [voice, params, mods, bpm]);
  return (
    <svg
      className="scope"
      viewBox="0 0 380 108"
      preserveAspectRatio="none"
      aria-label="Rendered voice waveform"
    >
      <path d="M0 54H380" stroke="#52555a" />
      <polyline
        points={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
function Dial({ spec: [label, min, max, unit], value, set, reset, locked }) {
  const start = useRef(),
    p = (value - min) / (max - min);
  function adjust(n) {
    set(Math.min(max, Math.max(min, Math.round(n))));
  }
  return (
    <div className={locked ? "dial locked" : "dial"}>
      <div
        className="knob"
        role="slider"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={value + unit}
        tabIndex={0}
        title="Drag up or down. Shift for fine adjustment. Double click to reset."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = [e.clientY, value];
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId) && start.current)
            adjust(
              start.current[1] +
                ((start.current[0] - e.clientY) * (max - min)) /
                  (e.shiftKey ? 1500 : 150),
            );
        }}
        onDoubleClick={reset}
        onKeyDown={(e) => {
          const delta = {
            ArrowDown: -1,
            ArrowLeft: -1,
            ArrowUp: 1,
            ArrowRight: 1,
          }[e.key];
          if (delta) {
            e.preventDefault();
            adjust(value + delta * (e.shiftKey ? 10 : 1));
          }
          if (e.key === "Home") adjust(min);
          if (e.key === "End") adjust(max);
        }}
      >
        <svg viewBox="0 0 80 80">
          {["#404347", "var(--tone)"].map((stroke, i) => (
            <path
              key={stroke}
              d="M15.25 64.75 A35 35 0 1 1 64.75 64.75"
              pathLength="1"
              strokeDasharray={i ? p + " 1" : "1 0"}
              stroke={stroke}
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
          ))}
        </svg>
        <span style={{ transform: "rotate(" + (p * 270 - 135) + "deg)" }} />
      </div>
      {label}
      <output>
        {value}
        {unit}
      </output>
    </div>
  );
}
// Text fields and dialogs keep their own undo. The step menu edits the sequencer.
function historyKey(e) {
  const key = e.key.toLowerCase();
  if (
    !(e.metaKey || e.ctrlKey) ||
    e.altKey ||
    !["z", "y"].includes(key) ||
    e.target.closest('input,[role="dialog"]:not(.stepPanel),[role="menu"]')
  )
    return null;
  return key === "y" || e.shiftKey ? "redo" : "undo";
}
function App({ start }) {
  const [panel, openPanel] = useState(null),
    [inspect, inspecting] = useState(false),
    // The step being dragged on the grid: its voice, where it came from and where it is.
    [drag, setDrag] = useState(null);
  const [song, write] = useState(start),
    [voice, select] = useState(0),
    [running, run] = useState(false),
    [now, mark] = useState(null),
    [mode, setMode] = useState("pattern"),
    [accent, A] = useState(false),
    [history, remember] = useState(emptyHistory),
    [error, E] = useState("");
  const commands = useRef(),
    live = useRef(),
    file = useRef(),
    clock = useRef(null);
  // What the transport is playing, where the song is, and the row to start it from.
  const playing = useRef("pattern"),
    place = useRef(null),
    cue = useRef(0);
  const [page, P] = useState(0),
    [locking, L] = useState(false),
    [target, T] = useState(null),
    [selected, pick] = useState(0),
    [repeat, R] = useState(1),
    [showSample, show] = useState(start.sample.enabled),
    [buffer, setBuffer] = useState(null);
  const { mute, solo, follow, sample } = song;
  const M = (mute) => patch({ mute }),
    S = (solo) => patch({ solo }),
    F = (follow) => patch({ follow });
  const audio = useRef(null);
  useEffect(() => {
    let alive = true;
    audio.current = null;
    setBuffer(null);
    if (sample.enabled && hasAudio(sample))
      decode(sample)
        .then((b) => {
          if (alive) {
            audio.current = b;
            setBuffer(b);
          }
        })
        .catch(() => {
          if (alive) E("Could not decode the break. Load another file.");
        });
    return () => {
      alive = false;
    };
  }, [sample.enabled, sample.source, sample.file, sample.data]);
  function updateSample(x) {
    if (x.cuts && x.cuts.length !== sample.cuts.length) pick(0);
    write((old) => ({ ...old, sample: { ...old.sample, ...x } }));
  }
  async function listen(id) {
    pick(id);
    if ((await unlock()) && audio.current)
      playSlice(
        engine,
        audio.current,
        sample,
        id + 1,
        engine.ctx.currentTime,
        device.current.follower?.bpm || song.bpm,
        15 / song.bpm,
      );
  }
  async function audition(i, p) {
    if (await unlock())
      engine.hit(i, p, 1, engine.ctx.currentTime, {
        mods: song.mods[Math.min(5, i)],
        time: engine.ctx.currentTime,
        bpm: song.bpm,
        beat: 0,
      });
  }
  function sampleEdit(j, inspect) {
    const code = grid[7][j];
    show(true);
    T(null);
    L(false);
    if (inspect) {
      if (code) {
        R(repeats(code));
        listen(sliceOf(code) % (sample.cuts.length - 1));
      }
      return;
    }
    const next = encode(selected, repeat);
    // A painted slice brings its own repeat setting.
    change(
      grid.with(7, grid[7].with(j, code === next ? 0 : next)),
      slot,
      map,
      length,
      velocities,
      null,
      setRetrig(retrigs, 7, j, null),
    );
  }

  const { patterns, slot, bpm, swing, volume, kit, lengths, locks } = song;
  // A song can play other patterns than the one on screen.
  const cursor = now?.slot === slot ? now.step : -1;
  const grid = patterns[slot],
    length = lengths[slot],
    map = locks[slot],
    velocities = song.velocities[slot],
    retrigs = song.retrigs[slot],
    active = target !== null;
  const key = voice + ":" + target,
    values = map[key] || {};
  const params = useMemo(
    () => (active ? sound(song, voice, target) : kit[voice]),
    [song, voice, target],
  );
  const view = panel
    ? Math.floor(panel.n / 16)
    : follow && running && cursor >= 0 && !locking
      ? Math.floor((cursor % length) / 16)
      : Math.min(page, length / 16 - 1);
  const [clip, setClip] = useState(null);
  const group = Math.min(voice, 5);
  function replace(page, data) {
    if (data.rows[7]?.some(Boolean) && !sample.enabled)
      updateSample({ enabled: true, ...pin(sample) });
    const [rows, locks, vel, rolls] = replaceRegion(
      grid,
      map,
      page,
      data,
      velocities,
      retrigs,
    );
    change(rows, slot, locks, length, vel, null, rolls);
    switchPage(page);
    L(false);
  }
  const visible = steps.map((n) => n + view * 16);
  function switchPage(n) {
    P(n);
    F(false);
    T(null);
  }
  function switchSlot(i) {
    patch({ slot: i });
    P(0);
    T(null);
  }
  const audible = (i) => isAudible(song, i);
  live.current = { song, mode };
  function patch(x) {
    write((old) => ({ ...old, ...x }));
  }
  useEffect(() => {
    try {
      if (song.sample.data) {
        store("put", song, "rytvek-draft").catch(() =>
          E("Autosave unavailable. Export to keep changes."),
        );
        localStorage.rytvek = "database";
      } else localStorage.rytvek = JSON.stringify(song);
    } catch {
      E("Local storage unavailable. Export to keep changes.");
    }
    engine.mix(song.levels);
    if (engine.out)
      engine.out.gain.setTargetAtTime(
        volume / 100,
        engine.ctx.currentTime,
        0.01,
      );
  }, [song]);
  async function unlock() {
    try {
      await engine.start();
      engine.out.gain.value = live.current.song.volume / 100;
      return true;
    } catch {
      E("Audio unavailable. Check your browser audio settings.");
      return false;
    }
  }
  async function preview(i) {
    show(false);
    if (i !== voice) {
      T(null);
      L(false);
    }
    select(i);
    if (i === voice && active) {
      if (await unlock())
        triggerStep(
          engine,
          song,
          audio.current,
          i,
          target,
          engine.ctx.currentTime,
          device.current.follower?.bpm || bpm,
          swing,
          0,
        );
      return;
    }
    if (await unlock())
      engine.hit(
        i,
        i === voice ? params : live.current.song.kit[i],
        1,
        engine.ctx.currentTime,
        {
          mods: live.current.song.mods[Math.min(i, 5)],
          time: engine.ctx.currentTime,
          beat: 0,
          bpm: device.current.follower?.bpm || live.current.song.bpm,
        },
      );
  }
  const [ports, setPorts] = useState(null),
    [route, setRoute] = useState(""),
    [externalTempo, tempo] = useState(null);
  const device = useRef({}),
    external = route.startsWith("in:"),
    marks = useRef(new Set());
  // Finds the pattern step for a transport step. Null when the song is over.
  function find(n) {
    const s = live.current.song;
    if (playing.current !== "song")
      return { slot: s.slot, step: n % s.lengths[s.slot] };
    const last = place.current;
    const next = last && last.n + 1 === n ? advance(s, last) : locate(s, n);
    place.current = next && { ...next, n };
    return next;
  }
  function begin() {
    playing.current = live.current.mode;
    place.current = null;
  }
  function fire(at, n, time, bpm, swing) {
    scheduleStep(
      engine,
      { ...live.current.song, slot: at.slot },
      audio.current,
      at.step,
      time,
      bpm,
      swing,
      time,
      n - at.step,
    );
    const id = setTimeout(
      () => {
        marks.current.delete(id);
        mark(at);
      },
      Math.max(0, (time - engine.ctx.currentTime) * 1000),
    );
    marks.current.add(id);
  }
  function stop({ ring } = {}) {
    clearInterval(clock.current);
    clock.current = null;
    marks.current.forEach(clearTimeout);
    marks.current.clear();
    const d = device.current;
    if (d.follower) d.follower.active = false;
    clearTimeout(d.timer);
    if (d.sending) {
      try {
        d.output.clear();
        d.output.send([0xfc]);
      } catch {}
      d.sending = false;
    }
    if (ring !== true) engine.stop();
    run(false);
    mark(null);
  }
  function detach() {
    stop();
    if (device.current.input) device.current.input.onmidimessage = null;
    device.current = {};
    setRoute("");
    tempo(null);
  }
  async function connect() {
    try {
      if (!navigator.requestMIDIAccess) throw Error();
      if (!(await unlock())) return;
      const api = await navigator.requestMIDIAccess({ sysex: false });
      function refresh() {
        const all = [...api.inputs.values(), ...api.outputs.values()].filter(
          (p) => p.state !== "disconnected",
        );
        setPorts(all);
        const d = device.current;
        if ((d.input || d.output) && !all.includes(d.input || d.output)) {
          detach();
          E("MIDI device disconnected. Internal clock selected.");
        }
      }
      api.onstatechange = refresh;
      deviceApi.current = api;
      refresh();
    } catch {
      E(
        "MIDI unavailable. Use Chrome or Edge on localhost or HTTPS and allow MIDI access.",
      );
    }
  }
  const deviceApi = useRef();
  useEffect(
    () => () => {
      if (deviceApi.current) deviceApi.current.onstatechange = null;
      if (device.current.input) device.current.input.onmidimessage = null;
      clearTimeout(device.current.timer);
    },
    [],
  );
  async function choose(value) {
    detach();
    if (!value) return;
    const input = value.startsWith("in:");
    const port = ports.find(
      (p) =>
        p.id === value.split(":").slice(1).join(":") &&
        p.type === (input ? "input" : "output"),
    );
    const d = device.current;
    try {
      if (!(await unlock())) return;
      await port.open();
      if (d !== device.current) return;
      setRoute(value);
      if (!input) {
        d.output = port;
        return;
      }
      d.input = port;
      d.follower = new Follower({
        tempo,
        start: () => {
          engine.stop();
          marks.current.forEach(clearTimeout);
          marks.current.clear();
          begin();
          run(true);
        },
        stop,
        step: (n, bpm) => {
          const at = find(n);
          if (at)
            fire(
              at,
              n,
              engine.ctx.currentTime +
                0.004 +
                (n % 2 ? (live.current.song.swing * 0.01 * 15) / bpm : 0),
              bpm,
              live.current.song.swing,
            );
          else mark(null);
        },
      });
      port.onmidimessage = (e) => {
        if (d !== device.current) return;
        d.follower.receive(e.data, e.timeStamp);
        if (d.follower.active && [0xfa, 0xfb, 0xf8].includes(e.data[0])) {
          clearTimeout(d.timer);
          d.timer = setTimeout(() => {
            stop();
            E("MIDI clock lost. Waiting for transport.");
          }, 800);
        }
      };
    } catch {
      detach();
      E("Could not open this MIDI port.");
    }
  }
  async function play() {
    const d = device.current;
    if (d.follower) {
      if (d.follower.active) stop();
      else E("Send Start or Continue from your MIDI clock source.");
      return;
    }
    if (clock.current !== null) return stop();
    const from = cue.current;
    cue.current = 0;
    if (mode === "song" && !song.arrangement.rows.length) {
      E("The song is empty. Add a pattern first.");
      return;
    }
    if (!(await unlock()) || clock.current !== null || device.current !== d)
      return;
    begin();
    let time = engine.ctx.currentTime + 0.04,
      n = playing.current === "song" ? songSteps(song, from) : 0,
      pairBpm,
      pairSwing;
    function tick() {
      const s = live.current.song,
        now = engine.ctx.currentTime;
      if (time < now - 0.1) time = now + 0.01;
      while (time < now + 0.09) {
        const at = find(n);
        if (!at) {
          // Stop on the beat after the last step, and let its sounds ring out.
          clearInterval(clock.current);
          const id = setTimeout(
            () => stop({ ring: true }),
            Math.max(0, time - now) * 1000,
          );
          marks.current.add(id);
          return;
        }
        if (n % 2 === 0) {
          pairBpm = s.bpm;
          pairSwing = s.swing;
          if (d.output) {
            try {
              const when = performance.now() + Math.max(0, time - now) * 1000;
              if (!d.sending) {
                d.output.send([0xfa], when);
                d.sending = true;
              }
              sendTicks(d.output, when, pairBpm);
            } catch {
              detach();
              E("MIDI clock output failed.");
              return;
            }
          }
        }
        fire(at, n, time, pairBpm, pairSwing);
        time += interval(pairBpm, pairSwing, n++);
      }
    }
    run(true);
    clock.current = setInterval(tick, 18);
    tick();
  }
  useEffect(() => {
    function key(e) {
      if (historyKey(e)) {
        e.preventDefault();
        commands.current.travel(historyKey(e));
        return;
      }
      if (
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.target.closest('input,select,[role="dialog"],[role="menu"]')
      )
        return;
      if (e.code === "Space" && e.target.closest("button:focus-visible"))
        return;
      if (e.code === "Space") {
        e.preventDefault();
        commands.current.play();
      }
      if (/^[1-7]$/.test(e.key)) commands.current.preview(+e.key - 1);
    }
    window.addEventListener("keydown", key);
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, []);
  commands.current = { play, preview, travel };
  function playFrom(row) {
    stop();
    cue.current = row;
    play();
  }
  function switchMode(next) {
    setMode(next);
    openPanel(null);
    L(false);
    T(null);
  }
  // Edits with the same tag in quick succession undo together.
  function commit(part, where, tag) {
    if (!sameSteps(song, { ...song, ...part }))
      remember((h) => record(h, song, where, tag, Date.now()));
    patch(part);
  }
  function travel(direction) {
    const move = (direction === "undo" ? undo : redo)(history, song);
    if (!move) return;
    const { where, values } = move;
    remember(move.history);
    if (where.view !== mode) switchMode(where.view);
    if (where.view === "song") return patch(values);
    patch({ ...values, slot: where.slot });
    P(where.page);
    if (where.slot !== slot) openPanel(null);
    if (where.slot !== slot || !values.patterns[slot][voice][target]) T(null);
  }
  function change(
    pattern,
    index = slot,
    nextMap = map,
    nextLength = length,
    nextVelocities = velocities,
    tag = null,
    nextRetrigs = retrigs,
  ) {
    commit(
      {
        velocities: song.velocities.with(
          index,
          activeVelocities(pattern, nextVelocities),
        ),
        // Both maps drop the steps that no longer hold a hit.
        retrigs: song.retrigs.with(
          index,
          activeVelocities(pattern, nextRetrigs),
        ),
        patterns: patterns.with(index, pattern),
        slot: index,
        locks: locks.with(index, nextMap),
        lengths: lengths.with(index, nextLength),
      },
      { view: "pattern", slot: index, page: index === slot ? view : 0 },
      tag,
    );
    if (index !== slot || nextLength !== length) {
      P(0);
      T(null);
    }
  }
  function edit(i, j, strong, force = false) {
    if (i === 7) return sampleEdit(j, force);
    show(false);
    const v = grid[i][j],
      wanted = strong ? 2 : 1;
    select(i);
    if (locking || force) {
      L(true);
      F(false);
      P(Math.floor(j / 16));
      T(j);
      if (!v) change(grid.with(i, grid[i].with(j, wanted)));
      return;
    }
    const next = v === wanted || (!strong && v) ? 0 : wanted;
    const copy = { ...map };
    if (!next) delete copy[i + ":" + j];
    change(grid.with(i, grid[i].with(j, next)), slot, copy);
  }
  // Drops a dragged step on another step of its voice. Alt copies it.
  function dropStep(i, from, to, copy) {
    setDrag(null);
    if (to === null || to === from) return;
    const [rows, [nextMap, nextVelocities, nextRetrigs]] = moveStep(
      grid,
      [map, velocities, retrigs],
      i,
      from,
      to,
      copy,
    );
    change(rows, slot, nextMap, length, nextVelocities, null, nextRetrigs);
    openPanel(null);
    if (i === voice && (target === from || target === to)) T(to);
  }
  function lockValues(next, tag) {
    const copy = { ...map };
    if (Object.keys(next).length) copy[key] = next;
    else delete copy[key];
    change(grid, slot, copy, length, velocities, tag);
  }
  function update(j, v) {
    if (locking && !active) return;
    if (active) {
      const next = { ...values };
      if (v === undefined) delete next[j];
      else next[j] = v;
      lockValues(next, "lock:" + key + ":" + j);
      return;
    }
    const k = kit.with(voice, params.with(j, v));
    if (voice >= 5 && j !== 1) k[11 - voice] = k[11 - voice].with(j, v);
    patch({ kit: k });
  }
  function save() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(song)], { type: "application/json" }),
    );
    a.download = filename(song.title);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function restore(data) {
    stop();
    write(data);
    T(null);
    P(0);
    L(false);
    A(false);
    remember(emptyHistory);
    E("");
    pick(0);
    R(1);
    show(data.sample.enabled);
    select(0);
    setClip(null);
    openPanel(null);
    inspecting(false);
  }
  async function open(e) {
    const f = e.target.files[0];
    if (!f) return;
    e.target.value = "";
    try {
      const data = check(JSON.parse(await f.text()));
      restore(data);
    } catch {
      E("Could not read that Rytvek project.");
    }
  }
  return (
    <main style={{ "--tone": colors[voice] }}>
      <Appearance>
        <small title={song.title} className="projectTitle">
          {song.title || "Untitled project"}
        </small>
        <div className="space" />
        <Projects song={song} patch={patch} load={restore} save={save} />
        <Mixer
          sample={sample.enabled}
          levels={song.levels}
          set={(levels) => patch({ levels })}
          {...{ mute, solo, M, S, engine, play, running, external }}
        />
        <input hidden type="file" accept=".json" ref={file} onChange={open} />
        <div className="fileGroup" role="group" aria-label="Project files">
          <Button
            variant="outline"
            size="sm"
            aria-label="Import"
            title="Import a project file"
            onClick={() => file.current.click()}
          >
            <Upload />
            <span className="triggerText">Import</span>
          </Button>
          <ExportDialog
            song={song}
            save={save}
            externalBpm={external ? externalTempo : null}
            songView={mode === "song"}
          />
        </div>
      </Appearance>
      {error && (
        <button role="alert" onClick={() => E("")}>
          {error} ×
        </button>
      )}
      <section className="transport">
        <Button className="play" disabled={external && !running} onClick={play}>
          {running ? (
            <>
              <Square fill="currentColor" />
              Stop
            </>
          ) : (
            <>
              <Play fill="currentColor" />
              {external ? "Waiting" : "Play"}
            </>
          )}
        </Button>
        <div className="slots modes" role="group" aria-label="View">
          {["pattern", "song"].map((x) => (
            <button
              key={x}
              aria-pressed={x === mode}
              className={running && playing.current === x ? "live" : ""}
              title={
                x === "song"
                  ? "Arrange patterns into a song"
                  : "Edit and play one pattern"
              }
              onClick={() => switchMode(x)}
            >
              {x === "song" ? "Song" : "Pattern"}
            </button>
          ))}
        </div>
        {external ? (
          <div className="tempo readout">{externalTempo || "—"} BPM · MIDI</div>
        ) : (
          <div className="tempo">
            <button
              aria-label="Slower"
              onClick={() => patch({ bpm: Math.max(40, bpm - 1) })}
            >
              <Minus />
            </button>
            <input
              key={bpm}
              aria-label="Tempo"
              type="number"
              defaultValue={bpm}
              onBlur={(e) => {
                const next = Math.max(
                  40,
                  Math.min(240, Math.round(+e.target.value || bpm)),
                );
                e.target.value = next;
                patch({ bpm: next });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.target.blur();
              }}
            />
            <small>BPM</small>
            <button
              aria-label="Faster"
              onClick={() => patch({ bpm: Math.min(240, bpm + 1) })}
            >
              <Plus />
            </button>
          </div>
        )}
        <div className="control">
          <small>SWING</small>
          <Slider
            aria-label="Swing"
            max={60}
            value={[swing]}
            onValueChange={([swing]) => patch({ swing })}
          />
          <output>{swing}%</output>
        </div>
        <div className="space" />
        <div className="control">
          <Volume2 />
          <Slider
            aria-label="Master volume"
            value={[volume]}
            onValueChange={([volume]) => patch({ volume })}
          />
          <output>{volume}%</output>
        </div>
      </section>
      <div className="sync">
        {ports === null ? (
          <Button variant="ghost" size="sm" onClick={connect}>
            <Cable />
            Connect MIDI
          </Button>
        ) : (
          <>
            <label>
              Clock{" "}
              <select
                aria-label="MIDI clock"
                value={route}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Internal</option>
                {ports.map((p) => {
                  const code = (p.type === "input" ? "in:" : "out:") + p.id;
                  return (
                    <option value={code} key={code}>
                      {p.type === "input" ? "Follow" : "Send to"} · {p.name}
                    </option>
                  );
                })}
              </select>
            </label>
            <span>
              {!ports.length
                ? "No ports detected"
                : external
                  ? "Listening for clock and transport"
                  : route
                    ? "Sending clock on playback"
                    : "Select a MIDI input or output"}
            </span>
          </>
        )}
      </div>
      {mode === "song" && (
        <Arrangement
          song={song}
          set={(arrangement) => commit({ arrangement }, { view: "song" })}
          tools={<HistoryButtons history={history} travel={travel} />}
          now={now}
          bpm={externalTempo || bpm}
          external={external}
          playFrom={playFrom}
          edit={(i) => {
            switchSlot(i);
            switchMode("pattern");
          }}
        />
      )}
      {mode === "pattern" && (
        <section className="seq">
          <div className="bar">
            <h2>
              <Grid2x2 />
              Sequencer
            </h2>
            <div className="slots">
              {slots.map((x, i) => (
                <button
                  key={x}
                  title={song.labels[i]}
                  aria-label={"Pattern " + x}
                  aria-pressed={i === slot}
                  onClick={() => switchSlot(i)}
                >
                  {x}
                </button>
              ))}
            </div>
            <div className="space" />
            <Beats
              page={view}
              length={length}
              slot={slots[slot]}
              options={song.beatGen}
              apply={(index, data, beatGen) => {
                replace(index, data);
                patch({ beatGen });
              }}
            />
            <Button
              size="sm"
              variant={accent ? "primary" : "ghost"}
              aria-pressed={accent}
              onClick={() => A(!accent)}
            >
              <ChevronDown className="accentIcon" />
              Accent
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Copy to next pattern"
              title="Overwrite next pattern and switch to it"
              onClick={() => change(grid, (slot + 1) % 4)}
            >
              <Copy />
            </Button>
            <HistoryButtons history={history} travel={travel} />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                change(blank(), slot, {});
                T(null);
              }}
            >
              <Trash2 />
              Clear
            </Button>
          </div>
          <div className="sequenceName">
            <label>
              {slots[slot]}
              <input
                aria-label="Sequence name"
                placeholder="Name this sequence"
                maxLength={60}
                value={song.labels[slot]}
                onChange={(e) =>
                  patch({ labels: song.labels.with(slot, e.target.value) })
                }
              />
            </label>
            <div className="space" />
            <Button
              size="sm"
              variant={showSample ? "secondary" : "outline"}
              onClick={() => {
                if (!sample.enabled)
                  updateSample({ enabled: true, ...pin(sample) });
                show(!showSample);
                L(false);
                T(null);
              }}
            >
              {sample.enabled
                ? showSample
                  ? "Voice editor"
                  : "Break slicer"
                : "+ Sample track"}
            </Button>
          </div>
          <div className="pages">
            <label>
              Steps{" "}
              <select
                aria-label="Pattern length"
                value={length}
                onChange={(e) => change(grid, slot, map, +e.target.value)}
              >
                {[16, 32, 48, 64].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <Pages
              {...{ view, length, cursor, clip }}
              select={switchPage}
              copy={(i) =>
                setClip({
                  ...copyPage(grid, map, i, velocities, retrigs),
                  from: slots[slot] + " " + (1 + i * 16) + "–" + (16 + i * 16),
                })
              }
              paste={(i) => replace(i, clip)}
              clear={(i) =>
                replace(i, { rows: tracks.map(() => Array(16).fill(0)) })
              }
            />
            {length > 16 && (
              <Button
                size="sm"
                variant={follow ? "secondary" : "ghost"}
                aria-pressed={follow}
                onClick={() => {
                  P(view);
                  F(!follow);
                  T(null);
                  L(false);
                }}
              >
                Follow
              </Button>
            )}
            <div className="space" />
            <span>
              {inspect
                ? "Tap a step for details"
                : locking
                  ? active
                    ? "Adjust the highlighted step below"
                    : "Pick a step to edit"
                  : "Right-click or hold a step"}
            </span>
            <Button
              size="sm"
              aria-pressed={inspect}
              onClick={() => {
                inspecting(!inspect);
                L(false);
                T(null);
              }}
              variant={inspect ? "primary" : "ghost"}
            >
              <SlidersHorizontal />
              Inspect
            </Button>
            <Button
              variant={locking ? "primary" : "outline"}
              size="sm"
              aria-pressed={locking}
              onClick={() => {
                inspecting(false);
                L(!locking);
                T(null);
                P(view);
                F(false);
              }}
            >
              <LockKeyhole />
              {locking ? "Done" : "Locks"}
            </Button>
          </div>
          <div className="scroll">
            <div className="matrix">
              <div className="row">
                <small>VOICE</small>
                {visible.map((j) => (
                  <output key={j} className={cursor === j ? "now" : ""}>
                    {String(j + 1).padStart(2, "0")}
                  </output>
                ))}
              </div>
              {(sample.enabled ? tracks : names).map((name, i) => (
                <div
                  key={name}
                  className={
                    "row " +
                    ((showSample ? 7 : voice) === i ? "selected " : "") +
                    (audible(i) ? "" : "muted")
                  }
                  style={{ "--ink": colors[i] }}
                >
                  <div className="track">
                    <button
                      className="name"
                      aria-pressed={(showSample ? 7 : voice) === i}
                      title="Select and audition"
                      onClick={() => {
                        if (i === 7) {
                          show(true);
                          L(false);
                          T(null);
                          listen(selected);
                        } else preview(i);
                      }}
                    >
                      <i />
                      {name}
                    </button>
                    {[
                      [mute, M, "Mute"],
                      [solo, S, "Solo"],
                    ].map(([arr, set, label]) => (
                      <button
                        key={label}
                        aria-label={label + " " + name}
                        aria-pressed={arr.includes(i)}
                        onClick={() =>
                          set(
                            arr.includes(i)
                              ? arr.filter((n) => n !== i)
                              : [...arr, i],
                          )
                        }
                      >
                        {label[0]}
                      </button>
                    ))}
                  </div>
                  {visible.map((j) => (
                    <Pad
                      key={j}
                      i={i}
                      n={j}
                      code={grid[i][j]}
                      velocity={velocities[i + ":" + j]}
                      retrig={retrigAt(song, i, j)}
                      locked={!!Object.keys(map[i + ":" + j] || {}).length}
                      current={cursor === j}
                      chosen={
                        panel
                          ? panel.i === i && panel.n === j
                          : target === j && i === voice
                      }
                      inspect={inspect}
                      open={openPanel}
                      cuts={sample.cuts.length - 1}
                      edit={(shift, alt) => edit(i, j, accent || shift, alt)}
                      lifted={drag?.i === i && drag.from === j}
                      landing={
                        drag?.i === i && drag.to === j && drag.to !== drag.from
                      }
                      copying={!!drag?.copy}
                      drag={(to, copy) => setDrag({ i, from: j, to, copy })}
                      drop={(to, copy) => dropStep(i, j, to, copy)}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
      {panel && (
        <StepPanel
          key={panel.i + ":" + panel.n}
          target={panel}
          song={song}
          close={() => openPanel(null)}
          add={() =>
            change(
              grid.with(
                panel.i,
                grid[panel.i].with(
                  panel.n,
                  panel.i === 7 ? encode(selected, repeat) : accent ? 2 : 1,
                ),
              ),
            )
          }
          preview={async () => {
            if (await unlock())
              triggerStep(
                engine,
                song,
                audio.current,
                panel.i,
                panel.n,
                engine.ctx.currentTime,
                device.current.follower?.bpm || bpm,
                swing,
                0,
              );
          }}
          setVelocity={(v) => {
            change(
              grid,
              slot,
              map,
              length,
              setVelocity(velocities, panel.i, panel.n, v),
              "velocity:" + panel.i + ":" + panel.n,
            );
          }}
          setAccent={(on) => {
            const { i, n } = panel;
            change(grid.with(i, grid[i].with(n, on ? 2 : 1)));
          }}
          setRetrig={(retrig) => {
            const { i, n } = panel,
              code = grid[i][n];
            change(
              // The setting replaces the ×2 or ×4 of a painted slice.
              i === 7
                ? grid.with(7, grid[7].with(n, encode(sliceOf(code), 1)))
                : grid,
              slot,
              map,
              length,
              velocities,
              null,
              setRetrig(retrigs, i, n, retrig),
            );
          }}
          edit={() => {
            const { i, n } = panel;
            openPanel(null);
            inspecting(false);
            edit(i, n, false, true);
          }}
          remove={(id) => {
            const key = panel.i + ":" + panel.n,
              next = { ...map },
              row = { ...map[key] };
            if (id !== undefined) delete row[id];
            if (id === undefined || !Object.keys(row).length) delete next[key];
            else next[key] = row;
            change(grid, slot, next);
          }}
        />
      )}
      {mode === "song" ? null : showSample && sample.enabled ? (
        <Sampler
          s={sample}
          buffer={buffer}
          set={updateSample}
          selected={selected}
          pick={listen}
          repeat={repeat}
          R={R}
          length={length}
          bpm={externalTempo || bpm}
          fail={E}
          match={(rate, steps) => {
            if (!external) patch({ bpm: rate, swing: 0 });
            change(grid, slot, map, steps);
            updateSample({ fit: true, pitch: 0 });
          }}
          external={external}
          remove={() => {
            updateSample({ enabled: false });
            M(mute.filter((i) => i !== 7));
            S(solo.filter((i) => i !== 7));
            show(false);
          }}
          write={(steps) =>
            change(
              grid.with(7, [...steps, ...grid[7].slice(length)]),
              slot,
              map,
              length,
              Object.fromEntries(
                Object.entries(velocities).filter(
                  ([k]) =>
                    !k.startsWith("7:") || Number(k.split(":")[1]) >= length,
                ),
              ),
              null,
              Object.fromEntries(
                Object.entries(retrigs).filter(
                  ([k]) =>
                    !k.startsWith("7:") || Number(k.split(":")[1]) >= length,
                ),
              ),
            )
          }
        />
      ) : (
        <section className="editor">
          <div className="bar">
            <h2>
              <AudioLines />
              Voice editor
            </h2>
            <button
              aria-label={"Preview " + names[voice]}
              className="audition"
              onClick={() => preview(voice)}
            >
              <Headphones />
              {names[voice]}
            </button>
            <div className="space" />
            <VoiceTool
              voice={voice}
              song={song}
              apply={patch}
              audition={audition}
            />
            <Button
              size="sm"
              variant="ghost"
              disabled={locking && !active}
              onClick={() =>
                active
                  ? lockValues({})
                  : patch({
                      kit: kit.map((p, i) =>
                        i === voice
                          ? defaults[i]
                          : voice >= 5 && i >= 5
                            ? defaults[i].with(1, p[1])
                            : p,
                      ),
                    })
              }
            >
              <RotateCcw />
              {active ? "Clear locks" : "Reset voice"}
            </Button>
          </div>
          {active && (
            <div className="note">
              Step {target + 1} · Velocity {velocities[key] ?? 127} ·{" "}
              {Object.keys(values).length} locked · Double-click a knob to
              release it.
            </div>
          )}
          <div className="synth">
            <Scope
              mods={song.mods[group]}
              bpm={externalTempo || bpm}
              voice={voice}
              params={params}
            />
            <div className="dials" inert={locking && !active}>
              {specs(voice).map((s, j) => (
                <Dial
                  key={s[0]}
                  spec={s}
                  value={params[j]}
                  set={(v) => update(j, v)}
                  locked={active && j in values}
                  reset={() =>
                    update(j, active ? undefined : defaults[voice][j])
                  }
                />
              ))}
            </div>
          </div>
          <Modulation
            voice={voice}
            mods={song.mods[group]}
            set={(row) => patch({ mods: song.mods.with(group, row) })}
          />
        </section>
      )}
      <footer>
        <span>
          Space · Play / stop　 1–7 · Audition　 Shift + click · Accent
        </span>
        <About />
      </footer>
    </main>
  );
}
load().then((start) =>
  createRoot(document.querySelector("#root")).render(
    <MotionConfig reducedMotion="user">
      <App start={start} />
    </MotionConfig>,
  ),
);
