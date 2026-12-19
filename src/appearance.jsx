import { memo, useLayoutEffect, useState } from "react";
import { Popover } from "radix-ui";
import { Settings, Check, X, RotateCcw, Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { AuroraBackground } from "@/components/ui/aurora-background";
import favicon from "./favicon.svg?raw";

const presets = [
  ["Coral", 5],
  ["Amber", 38],
  ["Lime", 82],
  ["Mint", 155],
  ["Cyan", 185],
  ["Blue", 219],
  ["Violet", 270],
  ["Pink", 325],
];
const modes = ["Curtain", "Drift", "Horizon", "Off"];
const key = "rytvek.appearance";
const defaults = { hue: 185, aurora: "Curtain" };
const lights = ["var(--primary)", "var(--aurora-2)", "var(--aurora-3)"];
function readAppearance() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (
      Number.isInteger(value?.hue) &&
      value.hue >= 0 &&
      value.hue <= 359 &&
      modes.includes(value.aurora)
    )
      return { hue: value.hue, aurora: value.aurora };
  } catch {
    /* Private sessions can disable storage. */
  }
  return defaults;
}
// Raise blue and violet lightness to keep dark button labels legible.
function tint(hue) {
  const light = 67 + Math.round(14 * Math.max(0, 1 - Math.abs(240 - hue) / 65));
  return "hsl(" + hue + " 100% " + light + "%)";
}
export const Appearance = memo(function Appearance({ children }) {
  const [settings, setSettings] = useState(readAppearance);
  const { hue, aurora } = settings;
  const name = presets.find(([, value]) => value === hue)?.[0] ?? "Custom";
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--hue", String(hue));
    root.style.setProperty("--primary", tint(hue));
    document.querySelector("meta[name=theme-color]").content = getComputedStyle(
      document.body,
    ).backgroundColor;
    const icon = document.querySelector("link[rel=icon]");
    icon.href =
      "data:image/svg+xml," +
      encodeURIComponent(favicon.replace("#57f2ff", tint(hue)));
  }, [hue]);
  useLayoutEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(settings));
    } catch {
      /* Session only */
    }
  }, [settings]);
  return (
    <header>
      <div className="brand">
        {aurora !== "Off" && (
          <AuroraBackground
            className="titleLights"
            aria-hidden="true"
            variant={aurora.toLowerCase()}
            intensity={aurora === "Curtain" ? 0.59 : 0.49}
            colors={lights}
          />
        )}
        <span>Rytvek</span>
      </div>
      {children}
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button
            size="sm"
            variant="outline"
            aria-label="Settings"
            title="Settings"
            className="settingsToggle"
          >
            <Settings />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            side="bottom"
            align="end"
            sideOffset={10}
            collisionPadding={10}
            className="appearance"
            aria-label="Settings"
          >
            <div className="appearanceRow">
              <h2>
                <Palette />
                Appearance
              </h2>
              <Popover.Close aria-label="Close settings">
                <X />
              </Popover.Close>
            </div>
            <div className="appearanceRow">
              <span>UI tint</span>
              <output>
                {name} · {hue}°
              </output>
            </div>
            <div className="swatches" role="group" aria-label="Tint presets">
              {presets.map(([label, value]) => (
                <button
                  type="button"
                  key={label}
                  aria-label={label}
                  title={label}
                  aria-pressed={value === hue}
                  style={{ "--swatch": tint(value) }}
                  onClick={() => setSettings({ ...settings, hue: value })}
                >
                  {value === hue && <Check />}
                </button>
              ))}
            </div>
            <Slider
              className="hueSlider"
              min={0}
              max={359}
              aria-label="Tint hue"
              formatValue={(v) => v + "°"}
              value={[hue]}
              onValueChange={([value]) =>
                setSettings({ ...settings, hue: value })
              }
            />
            <div className="auroraLabel">Title aurora</div>
            <div
              className="auroraOptions"
              role="group"
              aria-label="Title aurora"
            >
              {modes.map((mode) => (
                <button
                  type="button"
                  key={mode}
                  aria-pressed={mode === aurora}
                  onClick={() => setSettings({ ...settings, aurora: mode })}
                >
                  {mode}
                </button>
              ))}
            </div>
            <div className="appearanceRow settingActions">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSettings(defaults)}
              >
                <RotateCcw />
                Reset
              </Button>
              <Popover.Close asChild>
                <Button size="sm">Done</Button>
              </Popover.Close>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </header>
  );
});
