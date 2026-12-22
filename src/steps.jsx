import { useEffect, useRef } from "react";
import { Popover } from "radix-ui";
import {
  ChevronDown,
  LockKeyhole,
  Headphones,
  RotateCcw,
  Plus,
  Repeat,
  X,
  ArrowRight,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { colors, specs } from "./engine";
import { tracks } from "./project";
import { sliceOf } from "./generation";
import {
  defaultRetrig,
  fades,
  rates,
  retrigAt,
  rolls,
  spans,
} from "./retrig.js";

export function Pad({
  i,
  n,
  code,
  velocity,
  retrig,
  locked,
  current,
  chosen,
  inspect,
  open,
  edit,
  cuts,
  lifted,
  landing,
  copying,
  drag,
  drop,
}) {
  const timer = useRef(),
    press = useRef(),
    consumed = useRef(false),
    // A press on a hit that may become a drag: where it started, and once it moves, the step
    // under the pointer.
    grab = useRef(null),
    latest = useRef(),
    onKey = useRef((e) => latest.current.keys(e)).current;
  function cancel() {
    clearTimeout(timer.current);
    press.current = null;
  }
  // Escape puts the step back. Alt switches between moving and copying without a move.
  function keys(e) {
    const g = grab.current;
    if (!g?.on) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      // The press stays, so its release does not count as a click.
      finish(null);
      grab.current = { dead: true };
    } else if (e.key === "Alt" && g.copy !== e.altKey) {
      g.copy = e.altKey;
      drag(g.to, g.copy);
    }
  }
  // Skips the click that follows the release, but not a later one from the keyboard.
  function consume() {
    consumed.current = true;
    setTimeout(() => (consumed.current = false));
  }
  function listen(on) {
    const method = on ? "addEventListener" : "removeEventListener";
    window[method]("keydown", onKey, true);
    window[method]("keyup", onKey, true);
  }
  function finish(to, copy) {
    const g = grab.current;
    grab.current = null;
    listen(false);
    if (g?.on) {
      consume();
      drop(to, copy);
    }
  }
  // Handlers that outlive a render reach the newest ones through here.
  latest.current = { keys, finish };
  useEffect(
    () => () => {
      cancel();
      latest.current.finish(null);
    },
    [],
  );
  function follow(e) {
    const g = grab.current,
      under = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest('.pad[data-track="' + i + '"]');
    const to = under ? +under.dataset.step : null;
    if (to !== g.to || e.altKey !== g.copy) {
      g.to = to;
      g.copy = e.altKey;
      drag(to, e.altKey);
    }
  }
  function menu(el) {
    cancel();
    open({ i, n, anchor: el });
  }
  const slice = code && i === 7 ? 1 + (sliceOf(code) % cuts) : null;
  const accent = code === 2 && i !== 7;
  const hits = code && retrig ? rolls(retrig).length : 1;
  const label =
    tracks[i] +
    " step " +
    (n + 1) +
    (slice ? " slice " + slice : accent ? " accent" : "") +
    (hits > 1 ? " retrigger " + hits + " hits" : "");
  return (
    <button
      aria-label={label}
      aria-pressed={!!code}
      aria-haspopup="dialog"
      title={
        label +
        " · " +
        (locked ? "Parameter locks · " : "") +
        (velocity ? "Velocity " + velocity + " · " : "") +
        (code ? "Drag to move, Alt-drag to copy · " : "") +
        "Right-click or hold for details"
      }
      data-track={i}
      data-step={n}
      className={[
        "pad",
        code ? (accent ? "v2" : "v1") : "v0",
        current && "current",
        chosen && "chosen",
        velocity && "customVel",
        hits > 1 && "rolling",
        lifted && "lifted",
        lifted && copying && "copying",
        landing && "landing",
        landing && copying && "copying",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ "--vel": ((velocity ?? 127) * 100) / 127 + "%" }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (press.current) consumed.current = true;
        menu(e.currentTarget);
      }}
      onKeyDown={(e) => {
        if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
          e.preventDefault();
          menu(e.currentTarget);
        }
      }}
      onPointerDown={(e) => {
        consumed.current = false;
        grab.current = null;
        if (code && e.button === 0 && !e.ctrlKey) {
          grab.current = { x: e.clientX, y: e.clientY, on: false };
          // Keeps the moves coming when the pointer leaves the pad.
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        if (e.pointerType === "mouse") return;
        const el = e.currentTarget;
        press.current = [e.clientX, e.clientY];
        timer.current = setTimeout(() => {
          consumed.current = true;
          menu(el);
        }, 460);
      }}
      onPointerMove={(e) => {
        if (
          press.current &&
          Math.hypot(
            e.clientX - press.current[0],
            e.clientY - press.current[1],
          ) > 9
        )
          cancel();
        const g = grab.current;
        if (!g || g.dead) return;
        if (!g.on) {
          const dx = e.clientX - g.x,
            dy = e.clientY - g.y;
          if (Math.hypot(dx, dy) < (e.pointerType === "mouse" ? 5 : 9)) return;
          cancel();
          g.on = true;
          g.to = n;
          g.copy = e.altKey;
          drag(n, e.altKey);
          listen(true);
        }
        follow(e);
      }}
      onPointerUp={(e) => {
        cancel();
        const g = grab.current;
        if (g?.on) finish(g.to, e.altKey);
        else if (g?.dead) consume();
        grab.current = null;
      }}
      onPointerCancel={() => {
        cancel();
        finish(null);
      }}
      onPointerLeave={cancel}
      onClick={(e) => {
        if (consumed.current) {
          consumed.current = false;
          return;
        }
        if (inspect) return menu(e.currentTarget);
        edit(e.shiftKey, e.altKey);
      }}
    >
      {accent && <ChevronDown className="accentTick" />}
      {slice ? (
        <span>{slice}</span>
      ) : velocity ? (
        <span className="velocityNumber">{velocity}</span>
      ) : null}
      {hits > 1 && <sup>×{hits}</sup>}
      {locked && <LockKeyhole className="pinIcon" aria-hidden="true" />}
      {velocity && <i className="velocityTrack" />}
    </button>
  );
}

const fadeNames = {
  0: "None",
  [-32]: "Out to half",
  [-64]: "Out",
  64: "In",
};
function Toggle({ label, icon, on, set }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="stepToggle"
      onClick={() => set(!on)}
    >
      {icon}
      {label}
      <span className="space" />
      <i />
    </button>
  );
}

export function StepPanel({
  target,
  song,
  close,
  add,
  preview,
  edit,
  remove,
  setVelocity,
  setAccent,
  setRetrig,
}) {
  const { i, n, anchor } = target;
  const ref = useRef(anchor);
  const code = song.patterns[song.slot][i][n],
    key = i + ":" + n;
  const entries = Object.entries(song.locks[song.slot][key] ?? {});
  const value = song.velocities[song.slot][key] ?? 127;
  const sample = i === 7;
  const retrig = code ? retrigAt(song, i, n) : null,
    hits = retrig ? rolls(retrig).length : 0;
  const title = tracks[i] + " · Step " + String(n + 1).padStart(2, "0");
  return (
    <Popover.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Popover.Anchor virtualRef={ref} />
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="center"
          collisionPadding={12}
          sideOffset={8}
          className="stepPanel"
          aria-label={title}
          style={{ "--tone": colors[i] }}
          // A touch release can refocus the pad after a long press.
          onFocusOutside={(e) => {
            if (anchor.contains(e.target)) e.preventDefault();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (anchor.isConnected) anchor.focus({ preventScroll: true });
          }}
        >
          <div className="stepHead">
            <strong>{title}</strong>
            <span className="space" />
            <Popover.Close aria-label="Close step menu">
              <X />
            </Popover.Close>
          </div>
          {!code ? (
            <>
              <p>Empty step · No parameter locks</p>
              <Button size="sm" onClick={add}>
                <Plus />
                Add {sample ? "slice" : "hit"}
              </Button>
            </>
          ) : (
            <>
              {!sample && (
                <Toggle
                  label="Accent"
                  icon={<ChevronDown className="accentIcon" />}
                  on={code === 2}
                  set={setAccent}
                />
              )}
              <div className="velLabel">
                <label>Velocity</label>
                <output>{value}</output>
                <span className="space" />
                <button
                  disabled={value === 127}
                  onClick={() => setVelocity(127)}
                  title="Reset to full voice level"
                >
                  <RotateCcw />
                  Reset
                </button>
              </div>
              <Slider
                aria-label="Step velocity"
                min={1}
                max={127}
                step={1}
                value={[value]}
                onValueChange={([v]) => setVelocity(v)}
              />
              <div className="velHint">
                {value === 127
                  ? "Follows voice level"
                  : ((100 * value) / 127).toFixed(1) + "% of voice level"}
              </div>
              <Toggle
                label="Retrigger"
                icon={<Repeat />}
                on={!!retrig}
                set={(on) => setRetrig(on ? defaultRetrig : null)}
              />
              {retrig && (
                <>
                  <div className="retrig">
                    {[
                      ["Rate", "rate", rates, (v) => "1/" + v],
                      [
                        "Length",
                        "length",
                        spans,
                        (v) =>
                          (v === 0.5 ? "½" : v) + (v > 1 ? " steps" : " step"),
                      ],
                      ["Fade", "fade", fades, (v) => fadeNames[v]],
                    ].map(([label, key, options, text]) => (
                      <label key={key}>
                        {label}
                        <select
                          aria-label={"Retrigger " + label.toLowerCase()}
                          value={retrig[key]}
                          onChange={(e) =>
                            setRetrig({ ...retrig, [key]: +e.target.value })
                          }
                        >
                          {options.map((v) => (
                            <option key={v} value={v}>
                              {text(v)}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                  <div className="velHint">
                    {hits === 1
                      ? "1 hit. Raise the rate or length to repeat."
                      : hits + " hits, or until the next step on this voice"}
                  </div>
                </>
              )}
              <div className="stepHead lockHead">
                <LockKeyhole />
                Parameter locks <output>{entries.length}</output>
                <span className="space" />
                {entries.length > 0 && (
                  <button onClick={() => remove()}>Clear all</button>
                )}
              </div>
              {sample ? (
                <p>
                  Slice {1 + (sliceOf(code) % (song.sample.cuts.length - 1))} ·
                  No synth locks
                </p>
              ) : !entries.length ? (
                <p>No parameters locked on this step.</p>
              ) : (
                entries.map(([id, v]) => {
                  const [name, , , unit] = specs(i)[id],
                    base = song.kit[i][id];
                  return (
                    <div key={id} className="lockLine">
                      <span>{name}</span>
                      <output>
                        {base}
                        {unit}
                      </output>
                      <ArrowRight />
                      <output>
                        {v}
                        {unit}
                      </output>
                      <button
                        aria-label={"Remove " + name + " lock"}
                        onClick={() => remove(id)}
                      >
                        <X />
                      </button>
                    </div>
                  );
                })
              )}
              <div className="stepFoot">
                <Button size="sm" variant="outline" onClick={preview}>
                  <Headphones />
                  Audition
                </Button>
                <Button size="sm" onClick={edit}>
                  {sample ? "Pick slice" : "Edit locks"}
                </Button>
              </div>
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
