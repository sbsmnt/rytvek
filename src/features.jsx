import { monitor } from "./meters";
import { useState, useMemo, useEffect } from "react";
import { DropdownMenu as Menu, Dialog } from "radix-ui";
import {
  Play,
  Square,
  ChevronDown,
  Copy,
  ClipboardPaste,
  Trash2,
  X,
  SlidersVertical,
  Dices,
  RefreshCw,
  AudioWaveform,
  Undo2,
  Redo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Fader } from "@/components/ui/fader";
import { ShapePicker, EnvelopeShape } from "./shapes";
import { names, colors, specs } from "./engine";
import { divisions } from "./mod";
import { styles, generate } from "./beats";
const label = (i) => 1 + i * 16 + "–" + (16 + i * 16);
const mac = /Mac|iP/.test(navigator.platform);
export function HistoryButtons({ history, travel }) {
  return [
    ["undo", "Undo", Undo2, history.past, mac ? "⌘Z" : "Ctrl+Z"],
    ["redo", "Redo", Redo2, history.future, mac ? "⇧⌘Z" : "Ctrl+Y"],
  ].map(([direction, label, Icon, list, keys]) => (
    <Button
      key={direction}
      size="sm"
      variant="ghost"
      aria-label={label}
      title={label + " · " + keys}
      disabled={!list.length}
      onClick={() => travel(direction)}
    >
      <Icon />
      {direction === "undo" && <span className="triggerText">{label}</span>}
    </Button>
  ));
}
export function Pages({
  view,
  length,
  cursor,
  select,
  copy,
  paste,
  clip,
  clear,
}) {
  const [menu, set] = useState(null);
  return (
    <div className="slots groups">
      {Array.from({ length: length / 16 }, (_, i) => (
        <div
          className={
            "pair " +
            (view === i ? "view " : "") +
            (Math.floor(cursor / 16) === i ? "playing" : "")
          }
          key={i}
          onContextMenu={(e) => {
            e.preventDefault();
            set(i);
          }}
        >
          <button
            aria-pressed={i === view}
            onClick={() => select(i)}
            onKeyDown={(e) => {
              if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
                e.preventDefault();
                set(i);
              }
            }}
          >
            {label(i)}
          </button>
          <Menu.Root
            open={menu === i}
            onOpenChange={(open) => set(open ? i : null)}
          >
            <Menu.Trigger aria-label={"Actions for " + label(i)}>
              <ChevronDown />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content
                className="groupmenu"
                sideOffset={7}
                collisionPadding={10}
              >
                <Menu.Label>Steps {label(i)}</Menu.Label>
                <Menu.Item onSelect={() => copy(i)}>
                  <Copy />
                  Copy steps
                </Menu.Item>
                <Menu.Item disabled={!clip} onSelect={() => paste(i)}>
                  <ClipboardPaste />
                  Paste {clip?.from || "steps"}
                </Menu.Item>
                <Menu.Item onSelect={() => clear(i)}>
                  <Trash2 />
                  Clear steps
                </Menu.Item>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
        </div>
      ))}
    </div>
  );
}
export function Panel({
  title,
  icon,
  button,
  children,
  description,
  open,
  onOpenChange,
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>
        <Button size="sm" variant="outline" aria-label={title}>
          {icon}
          <span className="triggerText">{button || title}</span>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content
          className="panel"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            e.target.focus();
          }}
        >
          <div className="bar">
            <Dialog.Title>{title}</Dialog.Title>
            <div className="space" />
            <Dialog.Close asChild>
              <Button size="sm" variant="ghost" aria-label="Close">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          <Dialog.Description>{description}</Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function ChannelStrips({ engine, levels, set, mute, solo, M, S, sample }) {
  const [peaks, notify] = useState(() => levels.map(() => -60));
  useEffect(() => monitor(engine, notify), [engine]);
  return (
    <div className="channels">
      {(sample ? [...names, "Sample"] : names).map((name, i) => (
        <div className="strip" style={{ "--primary": colors[i] }} key={name}>
          <Fader
            label={name}
            level={peaks[i]}
            value={levels[i]}
            formatValue={(v) => (v === -60 ? "−∞ dB" : v.toFixed(1) + " dB")}
            onValueChange={(v) => set(levels.with(i, v))}
          />
          <div>
            {[
              [mute, M, "Mute"],
              [solo, S, "Solo"],
            ].map(([arr, write, title]) => (
              <button
                key={title}
                aria-label={title + " " + name}
                aria-pressed={arr.includes(i)}
                onClick={() =>
                  write(
                    arr.includes(i) ? arr.filter((n) => n !== i) : [...arr, i],
                  )
                }
              >
                {title[0]}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
export function Mixer(props) {
  const { play, running, external, set } = props;
  return (
    <Panel
      title="Mixer"
      icon={<SlidersVertical />}
      description="Meters show each voice after its fader. Double-click a fader to reset it to 0 dB."
    >
      <ChannelStrips {...props} />
      <div className="actions">
        <Button
          size="sm"
          variant="secondary"
          disabled={external && !running}
          onClick={play}
        >
          {running ? (
            <>
              <Square />
              Stop
            </>
          ) : (
            <>
              <Play />
              {external ? "Waiting" : "Play"}
            </>
          )}
        </Button>
        <div className="space" />
        <Button
          size="sm"
          variant="outline"
          onClick={() => set(props.levels.map(() => 0))}
        >
          Reset faders
        </Button>
        <Dialog.Close asChild>
          <Button size="sm">Done</Button>
        </Dialog.Close>
      </div>
    </Panel>
  );
}
function BeatForm({ page, length, slot, apply, options }) {
  const [destination] = useState(page);
  const [style, choose] = useState(options.style),
    [density, D] = useState(options.density),
    [current, C] = useState(false),
    [seed, R] = useState(options.seed);
  const rows = useMemo(() => {
    let n = seed;
    return generate(
      style,
      density,
      current ? 1 : length / 16,
      () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296,
    );
  }, [style, density, current, seed, length]);
  return (
    <>
      <div className="genres">
        {Object.keys(styles).map((x) => (
          <Button
            size="sm"
            key={x}
            variant={style === x ? "primary" : "secondary"}
            aria-pressed={style === x}
            onClick={() => choose(x)}
          >
            {x}
          </Button>
        ))}
      </div>
      <p>
        {styles[style][1]} · Suggested {styles[style][0]} BPM
      </p>
      <div className="mini">
        {rows.map((r, i) => (
          <div style={{ "--ink": colors[i] }} key={i}>
            <span>{names[i]}</span>
            {r.map((v, j) => (
              <i key={j} className={"hit" + v} />
            ))}
          </div>
        ))}
      </div>
      <div className="density">
        Density
        <Slider
          aria-label="Density"
          value={[density]}
          onValueChange={([v]) => D(v)}
        />
        <output>{density}%</output>
      </div>
      <div className="actions">
        <label>
          Replace{" "}
          <select
            value={current ? "page" : "all"}
            onChange={(e) => C(e.target.value === "page")}
          >
            <option value="all">
              Pattern {slot} · {length} steps
            </option>
            {length > 16 && (
              <option value="page">Steps {label(destination)}</option>
            )}
          </select>
        </label>
        <div className="space" />
        <Button variant="outline" size="sm" onClick={() => R(seed + 1)}>
          <RefreshCw />
          Reroll
        </Button>
        <Dialog.Close asChild>
          <Button
            size="sm"
            onClick={() =>
              apply(
                current ? destination : 0,
                { rows },
                { style, density, seed },
              )
            }
          >
            Apply beat
          </Button>
        </Dialog.Close>
      </div>
    </>
  );
}
export function Beats(props) {
  return (
    <Panel
      title="Generate beat"
      button="Generate"
      icon={<Dices />}
      description="Replace synth hits and locks in the selected range. Sample steps are preserved. Your tempo, kit and mixer stay the same."
    >
      <BeatForm {...props} />
    </Panel>
  );
}
function Amount({ label, value, min, max, unit, set, step = 1 }) {
  return (
    <div className="amount">
      <div>
        {label}
        <output>
          {value}
          {unit}
        </output>
      </div>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([v]) => set(v)}
      />
    </div>
  );
}
export function Modulation({ voice, mods, set }) {
  const [visible, show] = useState(false);
  const count = mods.filter((m) => m.dest >= 0).length;
  return (
    <div className="modulation">
      <button
        className="modtitle"
        onClick={() => show(!visible)}
        aria-expanded={visible}
      >
        <AudioWaveform />
        Modulation <small>{count}/4</small>
        <span className="space" />
        {voice >= 5 ? "Shared hats · " : ""}2 LFOs · 2 envelopes
        <ChevronDown />
      </button>
      {visible && (
        <div className="sources">
          {mods.map((m, i) => {
            const change = (key, value) =>
              set(mods.with(i, { ...m, [key]: value }));
            const title = i < 2 ? "LFO " + (i + 1) : "Envelope " + (i - 1);
            return (
              <fieldset key={i}>
                <legend>{title}</legend>
                <label>
                  Target
                  <select
                    aria-label={title + " target"}
                    value={m.dest}
                    onChange={(e) => change("dest", +e.target.value)}
                  >
                    <option value={-1}>Off</option>
                    {specs(voice).map(([name], j) => (
                      <option value={j} key={j}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                {i < 2 ? (
                  <>
                    <ShapePicker
                      title={title}
                      index={i}
                      value={m.shape}
                      set={(shape) => change("shape", shape)}
                    />
                    <div className="mode">
                      <button
                        aria-pressed={m.sync}
                        onClick={() => change("sync", true)}
                      >
                        Sync
                      </button>
                      <button
                        aria-pressed={!m.sync}
                        onClick={() => change("sync", false)}
                      >
                        Free
                      </button>
                    </div>
                    {m.sync ? (
                      <label>
                        Cycle
                        <select
                          aria-label={title + " division"}
                          value={m.division}
                          onChange={(e) => change("division", e.target.value)}
                        >
                          {Object.keys(divisions).map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <Amount
                        label="Rate"
                        min={0.01}
                        max={30}
                        step={0.01}
                        unit=" Hz"
                        value={m.hz}
                        set={(v) => change("hz", v)}
                      />
                    )}
                  </>
                ) : (
                  <>
                    <EnvelopeShape attack={m.attack} release={m.release} />
                    <Amount
                      label="Attack"
                      min={0}
                      max={2000}
                      value={m.attack}
                      unit=" ms"
                      set={(v) => change("attack", v)}
                    />
                    <Amount
                      label="Release"
                      min={1}
                      max={4000}
                      value={m.release}
                      unit=" ms"
                      set={(v) => change("release", v)}
                    />
                  </>
                )}
                <Amount
                  label="Depth"
                  min={-100}
                  max={100}
                  unit="%"
                  value={m.depth}
                  set={(v) => change("depth", v)}
                />
              </fieldset>
            );
          })}
        </div>
      )}
    </div>
  );
}
