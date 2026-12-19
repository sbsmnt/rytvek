import { useEffect, useRef } from "react";
import { Popover } from "radix-ui";
import {
  ChevronDown,
  LockKeyhole,
  Headphones,
  RotateCcw,
  Plus,
  X,
  ArrowRight,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { colors, specs } from "./engine";
import { tracks } from "./project";
import { sliceOf, repeats } from "./generation";

export function Pad({
  i,
  n,
  code,
  velocity,
  locked,
  current,
  chosen,
  inspect,
  open,
  edit,
  cuts,
}) {
  const timer = useRef(),
    press = useRef(),
    consumed = useRef(false);
  function cancel() {
    clearTimeout(timer.current);
    press.current = null;
  }
  useEffect(() => cancel, []);
  function menu(el) {
    cancel();
    open({ i, n, anchor: el });
  }
  const slice = code && i === 7 ? 1 + (sliceOf(code) % cuts) : null;
  const accent = code === 2 && i !== 7;
  const label =
    tracks[i] +
    " step " +
    (n + 1) +
    (slice ? " slice " + slice : accent ? " accent" : "");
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
        "Right-click or hold for details"
      }
      className={[
        "pad",
        code ? (accent ? "v2" : "v1") : "v0",
        current && "current",
        chosen && "chosen",
        velocity && "customVel",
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
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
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
        <span>
          {slice}
          {repeats(code) > 1 && <sup>×{repeats(code)}</sup>}
        </span>
      ) : velocity ? (
        <span className="velocityNumber">{velocity}</span>
      ) : null}
      {locked && <LockKeyhole className="pinIcon" aria-hidden="true" />}
      {velocity && <i className="velocityTrack" />}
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
}) {
  const { i, n, anchor } = target;
  const ref = useRef(anchor);
  const code = song.patterns[song.slot][i][n],
    key = i + ":" + n;
  const entries = Object.entries(song.locks[song.slot][key] ?? {});
  const value = song.velocities[song.slot][key] ?? 127;
  const sample = i === 7;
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
            {code === 2 && !sample && <small>ACCENT</small>}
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
                  Slice {1 + (sliceOf(code) % (song.sample.cuts.length - 1))} ·{" "}
                  {repeats(code)}× trigger · No synth locks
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
