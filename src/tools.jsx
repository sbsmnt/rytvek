import { useMemo, useState, useRef } from "react";
import { Dices, RefreshCw, AudioLines, Upload, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { names, colors } from "./engine";
import { generateVoice, split, chop } from "./generation";
import { labelOf } from "./breaks";
import { breaks, bundled, decode, hasAudio } from "./samples";
import { GeneratorDownload } from "./export";
import { Panel } from "./features";
import { Dialog } from "radix-ui";
function Control({ label, value, min = 0, max = 100, onChange, unit = "%" }) {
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
        value={[value]}
        onValueChange={([v]) => onChange(v)}
      />
    </div>
  );
}
function Seed({ value, set }) {
  return (
    <label>
      Seed{" "}
      <input
        type="number"
        min="0"
        max="999999"
        value={value}
        onChange={(e) =>
          set(Math.max(0, Math.min(999999, Math.round(+e.target.value))))
        }
      />
    </label>
  );
}
function SoundForm({ voice, song, apply, audition }) {
  const [o, set] = useState(song.voiceGen);
  const [all, A] = useState(false);
  const next = song.kit.map((p, i) => {
    if (!all && i !== voice && !(i >= 5 && voice >= 5)) return p;
    const gen = generateVoice(i, o);
    if (!all && i !== voice) gen[1] = p[1];
    gen[7] = p[7];
    return gen;
  });
  return (
    <div className="soundform">
      <div className="toolrow">
        <label>
          Generate{" "}
          <select
            value={all ? "kit" : "voice"}
            onChange={(e) => A(e.target.value === "kit")}
          >
            <option value="voice">{names[voice]}</option>
            <option value="kit">Whole kit</option>
          </select>
        </label>
        <Seed value={o.seed} set={(seed) => set({ ...o, seed })} />
        <Button
          size="sm"
          variant="outline"
          onClick={() => set({ ...o, seed: (o.seed + 1) % 1000000 })}
        >
          <RefreshCw />
          Reroll
        </Button>
      </div>
      <div className="controls">
        {["variation", "body", "grit"].map((k) => (
          <Control
            key={k}
            label={k[0].toUpperCase() + k.slice(1)}
            value={o[k]}
            onChange={(v) => set({ ...o, [k]: v })}
          />
        ))}
      </div>
      <div className="toolrow">
        {next.map((p, i) =>
          all || i === voice ? (
            <Button
              key={i}
              size="sm"
              variant="secondary"
              style={{ color: colors[i] }}
              onClick={() => audition(i, p)}
            >
              <Play />
              {names[i]}
            </Button>
          ) : null,
        )}
      </div>
      <div className="actions">
        <GeneratorDownload
          key={JSON.stringify([o, all, voice])}
          song={song}
          kit={next}
          seed={o.seed}
          all={all}
          voice={voice}
        />
        <Dialog.Close asChild>
          <Button onClick={() => apply({ kit: next, voiceGen: o })}>
            Apply {all ? "kit" : "voice"}
          </Button>
        </Dialog.Close>
      </div>
    </div>
  );
}
export function VoiceTool(props) {
  return (
    <Panel
      title="Generate voice"
      button="Sound"
      icon={<Dices />}
      description="Preview a seeded sound before applying it. Levels, modulation and locks stay in place. The two hats share sound settings except decay."
    >
      <SoundForm {...props} />
    </Panel>
  );
}
function Wave({ buffer, cuts, selected, pick }) {
  const line = useMemo(() => {
    if (!buffer) return "";
    const data = buffer.getChannelData(0),
      n = data.length / 1000;
    let path = "";
    for (let i = 0; i < 1000; i++) {
      let peak = 0;
      for (let j = Math.floor(i * n); j < (i + 1) * n; j++)
        peak = Math.max(peak, Math.abs(data[j] || 0));
      path += "M" + i + " " + (50 - 48 * peak) + "V" + (50 + 48 * peak);
    }
    return path;
  }, [buffer]);
  return (
    <div className="wave">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
        <path d={line} stroke="currentColor" />
      </svg>
      {cuts.slice(0, -1).map((pos, i) => (
        <button
          key={i}
          style={{
            left: pos * 100 + "%",
            width: (cuts[i + 1] - pos) * 100 + "%",
          }}
          aria-label={"Slice " + (i + 1)}
          aria-pressed={i === selected}
          onClick={() => pick(i)}
        >
          {cuts.length <= 33 || i % 4 === 0 ? i + 1 : ""}
        </button>
      ))}
    </div>
  );
}
export function Sampler({
  s,
  buffer,
  set,
  selected,
  pick,
  repeat,
  R,
  write,
  length,
  fail,
  remove,
  bpm,
  match,
  external,
}) {
  const file = useRef(),
    count = s.cuts.length - 1;
  const [busy, B] = useState(false);
  const empty = !hasAudio(s);
  async function upload(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    B(true);
    try {
      if (f.size > 16 * 1024 * 1024) throw Error("Choose a file up to 16 MB.");
      const data = await new Promise((ok, no) => {
        const reader = new FileReader();
        reader.onload = () =>
          ok(reader.result.replace(/^data:.*?;/, "data:audio/wav;"));
        reader.onerror = no;
        reader.readAsDataURL(f);
      });
      await decode({ source: 3, data });
      set({
        source: 3,
        data,
        filename: f.name.slice(0, 255),
        cuts: split(count),
      });
    } catch {
      fail(
        "Could not decode this sample. Choose a WAV up to 16 MB and 60 seconds.",
      );
    } finally {
      B(false);
    }
  }
  const duration = buffer?.duration || 0;
  const rate = Math.round((240 * s.bars) / duration);
  const move = (i, v) => set({ cuts: s.cuts.with(i, v / 100000) });
  return (
    <section className="sampler">
      <div className="toolrow">
        <h2>
          <AudioLines />
          Break slicer
        </h2>
        <select
          aria-label="Sample source"
          value={s.source === 3 ? ":upload" : bundled(s)}
          onChange={(e) =>
            set({
              ...(e.target.value === ":upload"
                ? { source: 3 }
                : { source: 0, file: e.target.value }),
              cuts: split(count),
            })
          }
        >
          {empty && (
            <option value={bundled(s)} disabled>
              {s.file ? "Missing: " + s.file : "No sample loaded"}
            </option>
          )}
          {breaks.map((file) => (
            <option value={file} key={file}>
              {labelOf(file)}
            </option>
          ))}
          {s.data && <option value=":upload">{s.filename}</option>}
        </select>
        <input
          type="file"
          accept="audio/*,.wav"
          hidden
          ref={file}
          onChange={upload}
        />
        <Button
          size="sm"
          variant={empty ? "primary" : "outline"}
          disabled={busy}
          onClick={() => file.current.click()}
        >
          <Upload />
          {busy ? "Loading…" : "Load audio"}
        </Button>
        <label>
          Slices{" "}
          <select
            aria-label="Slices"
            value={count}
            onChange={(e) => set({ cuts: split(+e.target.value) })}
          >
            {[8, 16, 32, 64].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Source bars{" "}
          <select
            value={s.bars}
            onChange={(e) => set({ bars: +e.target.value })}
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <Button
          variant={s.fit ? "secondary" : "ghost"}
          aria-pressed={s.fit}
          size="sm"
          onClick={() => set({ fit: !s.fit })}
        >
          {s.fit ? "Sync · " + bpm + " BPM" : "Free"}
        </Button>
        <div className="space" />
        <Button size="sm" variant="ghost" onClick={remove}>
          Disable lane
        </Button>
      </div>
      {empty ? (
        <button
          type="button"
          className="uploadPrompt"
          disabled={busy}
          onClick={() => file.current.click()}
        >
          <Upload />
          <strong>{busy ? "Loading…" : "Upload a sample"}</strong>
          <span>
            {s.file
              ? "This project uses " + s.file + ", which is not in this build. "
              : ""}
            {breaks.length
              ? "Pick one from the list above, or choose a break or loop of your own."
              : "Choose a break or loop of your own to slice, up to 16 MB and 60 seconds."}
          </span>
        </button>
      ) : (
        <div className="waveScroll">
          <Wave buffer={buffer} cuts={s.cuts} selected={selected} pick={pick} />
        </div>
      )}
      <div className="toolrow">
        <Button size="sm" variant="secondary" onClick={() => pick(selected)}>
          <Play />
          Slice {selected + 1}
        </Button>
        <label>
          Repeat{" "}
          <select value={repeat} onChange={(e) => R(+e.target.value)}>
            {[1, 2, 4].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </label>
        <Button
          size="sm"
          variant="outline"
          disabled={!duration || rate < 40 || rate > 240 || s.bars > 4}
          title="Set pattern length and reset pitch. Internal clock also sets tempo and clears swing."
          onClick={() => match(rate, s.bars * 16)}
        >
          Match {external ? "" : (duration ? rate : "…") + " BPM · "}
          {s.bars * 16} steps
        </Button>
        <span>
          Pick a slice, then click a step to place it. Right-click a step to
          audition it.
        </span>
      </div>
      <div className="controls">
        {[selected, selected + 1].map((k, i) =>
          k === 0 || k === count ? (
            <div className="fixed" key={k}>
              {i ? "End" : "Start"} · {Math.round(s.cuts[k] * duration * 1000)}{" "}
              ms
            </div>
          ) : (
            <Control
              key={k}
              label={
                (i ? "End" : "Start") +
                " · " +
                Math.round(s.cuts[k] * duration * 1000) +
                " ms"
              }
              min={Math.round(s.cuts[k - 1] * 100000) + 2}
              max={Math.round(s.cuts[k + 1] * 100000) - 2}
              value={Math.round(s.cuts[k] * 100000)}
              unit=""
              onChange={(v) => move(k, v)}
            />
          ),
        )}
        <Control
          label="Pitch"
          value={s.pitch}
          min={-24}
          max={24}
          unit=" st"
          onChange={(pitch) => set({ pitch })}
        />
      </div>
      <div className="toolrow">
        <h3>Sample pattern</h3>
        <select
          aria-label="Chop style"
          value={s.style}
          onChange={(e) => set({ style: e.target.value })}
        >
          {["Breakcore", "Jungle", "Drum & bass"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <Seed value={s.seed} set={(seed) => set({ seed })} />
        <div className="space" />
        <Button
          variant="outline"
          size="sm"
          onClick={() => write(chop(s, length, true))}
        >
          Original order
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => write(chop(s, length))}
        >
          Generate chops
        </Button>
        <Button
          size="sm"
          onClick={() => {
            const seed = (s.seed + 1) % 1000000;
            set({ seed });
            write(chop({ ...s, seed }, length));
          }}
        >
          <RefreshCw />
          Regenerate
        </Button>
      </div>
      <div className="controls">
        {["density", "shuffle", "roll"].map((k, i) => (
          <Control
            key={k}
            label={["Density", "Slice variation", "Retriggers"][i]}
            value={s[k]}
            onChange={(v) => set({ [k]: v })}
          />
        ))}
      </div>
    </section>
  );
}
