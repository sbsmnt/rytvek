"use client";

import {
  animate,
  motion,
  useMotionValue,
  useReducedMotionConfig,
  useTransform,
} from "motion/react";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A mixer-style vertical fader with a scale, and an optional level meter beside it.
 *
 *   <Fader label="Vocals" defaultValue={0} />
 *   <Fader label="Drums" value={gain} onValueChange={setGain} level={drumsLevel} />
 *   <Fader label="Volume" min={0} max={100} step={1} unit="%" ticks={[0, 25, 50, 75, 100]} />
 *
 * Decibel scales use an audio taper, which gives the top of the range more room, as a
 * mixing desk does; pass `taper="linear"` to space values evenly.
 *
 * By default it runs from -60 to +6 dB in half-decibel steps. Drag the cap to move it, or
 * press the track to jump there; the cap lifts while held. The arrow keys, Page Up and Page
 * Down, Home and End move it too, with Shift for fine steps, and a double-click returns it
 * to `resetValue` (0 dB). `level`, in the same units as the value, drives a meter whose
 * colour runs from green through amber to red, with a peak marker that holds, then falls.
 * The value is controlled like any input, so a MIDI controller's moving fader can drive it.
 */

type FaderProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "children"
> & {
  /** Names the fader, shown under it and read out by screen readers. */
  label: string;
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  /** Runs once a drag or key press has finished changing the value. */
  onValueCommit?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** The value a double-click returns to. Defaults to 0, or `min` when 0 is out of range. */
  resetValue?: number;
  /** Written after the value. Default "dB". */
  unit?: string;
  /** Formats the value under the fader; overrides `unit`. */
  formatValue?: (value: number) => string;
  /**
   * How values spread along the track. "audio" gives the top of the range more room, as on a
   * mixing desk, so the levels that matter aren't crammed together. Default: "audio" for
   * decibels, "linear" otherwise.
   */
  taper?: "audio" | "linear";
  /** Values marked on the scale. Defaults to round decibel marks, or five evenly spread. */
  ticks?: number[];
  /** The signal level for the meter, in the value's units; leave out for no meter. */
  level?: number;
  /** Where the meter turns amber and red. Default: 6 and 0 below `max`'s 0 dB, if in range. */
  zones?: { warn: number; clip: number };
  disabled?: boolean;
};

/** The cap's height in pixels; the track's ends stop at its middle. */
const CAP = 30;

function decimalsOf(step: number) {
  const text = String(step);
  return text.includes(".") ? (text.split(".")[1]?.length ?? 0) : 0;
}

/** A peak marker that jumps up with the level, holds for a moment, then falls back. */
// Keep releasing the marker even after the input reaches the meter floor.
function usePeak(level: number | undefined) {
  const [peak, setPeak] = React.useState(level ?? -Infinity);
  const held = React.useRef({ value: level ?? -Infinity, until: 0 });
  React.useEffect(() => {
    if (level === undefined) return;
    const floor = level;
    const state = held.current;
    const now = performance.now();
    if (floor >= state.value) {
      state.value = floor;
      state.until = now + 900;
      setPeak(floor);
      return;
    }
    const start = Math.max(now, state.until);
    const from = state.value;
    let timer: number;
    function fall() {
      state.value = Math.max(
        floor,
        from - Math.max(0, performance.now() - start) * 0.035,
      );
      setPeak(state.value);
      if (state.value > floor) timer = window.setTimeout(fall, 32);
    }
    timer = window.setTimeout(fall, start - now);
    return () => clearTimeout(timer);
  }, [level]);
  return peak;
}

function Fader({
  label,
  value: valueProp,
  defaultValue,
  onValueChange,
  onValueCommit,
  min = -60,
  max = 6,
  step = 0.5,
  resetValue,
  unit = "dB",
  formatValue,
  taper,
  ticks,
  level,
  zones,
  disabled = false,
  className,
  ...props
}: FaderProps) {
  const reduced = useReducedMotionConfig();
  const range = max - min || 1;
  const decimals = decimalsOf(step);
  const reset = resetValue ?? (min <= 0 && max >= 0 ? 0 : min);
  const [uncontrolled, setUncontrolled] = React.useState(defaultValue ?? reset);
  const value = valueProp ?? uncontrolled;
  const [dragging, setDragging] = React.useState(false);
  const track = React.useRef<HTMLDivElement>(null);
  const thumb = React.useRef<HTMLDivElement>(null);

  const audio = (taper ?? (unit === "dB" ? "audio" : "linear")) === "audio";
  /** Where a value sits along the track, from 0 at the bottom to 1 at the top. */
  const fractionOf = (input: number) => {
    const linear = (Math.min(max, Math.max(min, input)) - min) / range;
    return audio ? linear ** 2 : linear;
  };
  const latest = React.useRef(value);
  latest.current = value;

  const setValue = (next: number) => {
    const stepped = Math.round((next - min) / step) * step + min;
    const snapped = Number(
      Math.min(max, Math.max(min, stepped)).toFixed(decimals),
    );
    if (snapped === latest.current) return;
    latest.current = snapped;
    if (valueProp === undefined) setUncontrolled(snapped);
    onValueChange?.(snapped);
  };

  // The cap springs after the value, so jumps from a controller or a click on the track glide.
  const position = useMotionValue(fractionOf(value));
  React.useEffect(() => {
    const controls = animate(
      position,
      fractionOf(value),
      reduced || dragging
        ? { duration: 0 }
        : { type: "spring", stiffness: 380, damping: 32 },
    );
    return () => controls.stop();
  });
  const capBottom = useTransform(
    position,
    (f) => `calc(${f * 100}% - ${f * CAP}px)`,
  );

  const meter = level === undefined ? 0 : fractionOf(level);
  const peak = usePeak(level);
  const warn = zones?.warn ?? (max >= 0 && min < -6 ? -6 : min + range * 0.75);
  const clip = zones?.clip ?? (max >= 0 && min < 0 ? 0 : min + range * 0.9);
  const warnAt = fractionOf(warn) * 100;
  const clipAt = fractionOf(clip) * 100;

  const decibelMarks = [6, 0, -6, -12, -20, -30, -60].filter(
    (mark) => mark >= min && mark <= max,
  );
  const marks =
    ticks ??
    (unit === "dB" && decibelMarks.length >= 3
      ? decibelMarks
      : Array.from({ length: 5 }, (_, index) =>
          Number((min + (range * index) / 4).toFixed(decimals)),
        ));

  const text = formatValue
    ? formatValue(value)
    : `${min < 0 && value > 0 ? "+" : ""}${new Intl.NumberFormat(undefined, { maximumFractionDigits: decimals, minimumFractionDigits: decimals ? 1 : 0 }).format(value)}${unit === "%" ? unit : unit ? ` ${unit}` : ""}`;

  // Pressing the track jumps the cap there; pressing the cap keeps it under the finger.
  const grab = React.useRef(0);
  const valueAt = (clientY: number) => {
    const box = track.current?.getBoundingClientRect();
    if (!box) return value;
    const f =
      1 - (clientY - grab.current - box.top - CAP / 2) / (box.height - CAP);
    const clamped = Math.min(1, Math.max(0, f));
    return min + (audio ? Math.sqrt(clamped) : clamped) * range;
  };
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    thumb.current?.focus();
    const cap = thumb.current?.getBoundingClientRect();
    const onCap =
      cap && event.clientY >= cap.top && event.clientY <= cap.bottom;
    grab.current = onCap ? event.clientY - (cap.top + cap.height / 2) : 0;
    setDragging(true);
    if (!onCap) setValue(valueAt(event.clientY));
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setValue(valueAt(event.clientY));
  };
  const endDrag = () => {
    if (!dragging) return;
    setDragging(false);
    onValueCommit?.(latest.current);
  };

  return (
    <div
      data-slot="fader"
      data-dragging={dragging || undefined}
      className={cn(
        "inline-grid h-64 grid-rows-[minmax(0,1fr)_auto] justify-items-center gap-2",
        disabled && "opacity-50",
        className,
      )}
      {...props}
    >
      <div className="flex h-full gap-2">
        {/* The scale, its marks lined up with the cap's middle. */}
        <div
          aria-hidden="true"
          className="relative w-7 text-right text-[0.625rem] text-muted-foreground tabular-nums"
        >
          {marks.map((mark) => (
            <span
              key={mark}
              className="absolute right-0 leading-none"
              style={{
                bottom: `calc(${fractionOf(mark) * 100}% - ${fractionOf(mark) * CAP}px + ${CAP / 2}px)`,
                transform: "translateY(50%)",
              }}
            >
              {min < 0 && mark > 0 ? `+${mark}` : mark}
            </span>
          ))}
        </div>

        <div
          ref={track}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className={cn(
            "relative h-full w-10 touch-none select-none",
            disabled ? "cursor-not-allowed" : "cursor-pointer",
          )}
        >
          <div
            aria-hidden="true"
            className="absolute inset-x-0 flex justify-center"
            style={{ top: CAP / 2, bottom: CAP / 2 }}
          >
            <div className="h-full w-1.5 rounded-full bg-muted shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)]" />
            {marks.map((mark) => (
              <span
                key={mark}
                className="absolute h-px w-5 bg-border"
                style={{ bottom: `${fractionOf(mark) * 100}%` }}
              />
            ))}
          </div>
          <motion.div
            ref={thumb}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={label}
            aria-orientation="vertical"
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value}
            aria-valuetext={text}
            aria-disabled={disabled || undefined}
            onDoubleClick={() => {
              if (disabled) return;
              setValue(reset);
              onValueCommit?.(latest.current);
            }}
            onKeyDown={(event) => {
              if (disabled) return;
              const fine = event.shiftKey ? 0.1 : 1;
              const moves: Record<string, number> = {
                ArrowUp: step * fine,
                ArrowRight: step * fine,
                ArrowDown: -step * fine,
                ArrowLeft: -step * fine,
                PageUp: step * 10,
                PageDown: -step * 10,
              };
              let next: number | undefined;
              if (event.key in moves)
                next = latest.current + (moves[event.key] ?? 0);
              else if (event.key === "Home") next = min;
              else if (event.key === "End") next = max;
              if (next === undefined) return;
              event.preventDefault();
              setValue(next);
              onValueCommit?.(latest.current);
            }}
            className={cn(
              "absolute inset-x-0 grid place-items-center rounded-md border bg-surface outline-none",
              "bg-linear-to-b from-surface to-muted shadow-[0_1px_2px_rgb(0_0_0/0.15),0_2px_6px_rgb(0_0_0/0.08)]",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            )}
            style={{ bottom: capBottom, height: CAP }}
            animate={{
              scale: dragging ? 1.06 : 1,
              boxShadow: dragging
                ? "0 4px 10px rgb(0 0 0 / 0.18), 0 8px 24px rgb(0 0 0 / 0.12)"
                : "0 1px 2px rgb(0 0 0 / 0.15), 0 2px 6px rgb(0 0 0 / 0.08)",
            }}
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
          >
            {/* Grip lines, with the centre line marking the value. */}
            <span aria-hidden="true" className="grid w-6 gap-[3px]">
              <span className="h-px bg-muted-foreground/40" />
              <span className="h-0.5 rounded-full bg-foreground/80" />
              <span className="h-px bg-muted-foreground/40" />
            </span>
          </motion.div>
        </div>

        {level !== undefined && (
          <div
            aria-hidden="true"
            data-slot="fader-meter"
            className="relative w-2"
            style={{ paddingTop: CAP / 2, paddingBottom: CAP / 2 }}
          >
            <div
              className="relative h-full overflow-hidden rounded-full"
              style={{
                background: `linear-gradient(to top, rgb(16 185 129) 0%, rgb(16 185 129) ${warnAt}%, rgb(245 158 11) ${warnAt}%, rgb(245 158 11) ${clipAt}%, var(--destructive) ${clipAt}%)`,
              }}
            >
              {/* Covers the part of the meter above the level. */}
              <div
                className="absolute inset-x-0 top-0 bg-muted transition-[height] duration-75 ease-linear"
                style={{ height: `${(1 - meter) * 100}%` }}
              />
              {Number.isFinite(peak) && (
                <div
                  className="absolute inset-x-0 h-0.5 bg-foreground/80"
                  style={{ bottom: `${fractionOf(peak) * 100}%` }}
                />
              )}
            </div>
          </div>
        )}
      </div>

      <div
        aria-hidden="true"
        className="grid justify-items-center leading-tight"
      >
        <span className="text-xs text-muted-foreground">{label}</span>
        <span
          className={cn(
            "text-sm font-medium tabular-nums transition-colors duration-(--duration-fast)",
            dragging && "text-primary",
          )}
        >
          {text}
        </span>
      </div>
    </div>
  );
}

export { Fader, type FaderProps };
