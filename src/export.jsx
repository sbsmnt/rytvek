import { useEffect, useRef, useState } from "react";
import { Download, AudioLines, FileJson, Package, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "./features";
import { colors } from "./engine";
import { tracks } from "./project";
import { isAudible } from "./sequence";
import { makePack, inventory, voices } from "./pack";
import { bounce } from "./bounce";
import { hasAudio } from "./samples";
import { sampleShots, usedSlices } from "./slices";
import "./export.css";

function download(url, filename) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
}

function useFile() {
  const [busy, working] = useState(false),
    [message, say] = useState(""),
    [file, set] = useState(null);
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(
    () => () => {
      if (file) URL.revokeObjectURL(file.url);
    },
    [file],
  );
  function reset() {
    set(null);
    say("");
  }
  async function create(build) {
    reset();
    working(true);
    try {
      const result = await build((i, n) =>
        say("Rendering " + i + " / " + n + "…"),
      );
      if (!live.current) return;
      const audio = result.filename.endsWith(".wav");
      const url = URL.createObjectURL(
        new Blob([result.data], {
          type: audio ? "audio/wav" : "application/zip",
        }),
      );
      set({ url, audio, name: result.filename, loop: result.loop });
      say(
        audio
          ? result.duration.toFixed(3) + " s · stereo WAV"
          : result.count +
              " WAV files" +
              (result.skipped.length
                ? " · Silent voices skipped: " + result.skipped.join(", ")
                : ""),
      );
      download(url, result.filename);
    } catch (e) {
      say(e.message || "Audio export failed. Please try again.");
    } finally {
      working(false);
    }
  }
  return {
    busy,
    create,
    reset,
    info: (
      <div role="status" className="exportResult">
        {message}
        {file && (
          <>
            <a href={file.url} download={file.name}>
              Download again
            </a>
            {file.audio && <audio controls loop={file.loop} src={file.url} />}
          </>
        )}
      </div>
    ),
  };
}

export function GeneratorDownload({ song, kit, seed, all, voice }) {
  const { create, busy, info } = useFile();
  return (
    <div className="quickPack">
      <Button
        size="sm"
        variant="outline"
        loading={busy}
        onClick={() =>
          create((progress) =>
            makePack(
              { ...song, kit, title: "Seed" + seed + "-" + song.title },
              { selected: all ? voices : [voice], progress },
            ),
          )
        }
      >
        <Download />
        Save {all ? "kit" : "voice"} ZIP
      </Button>
      {info}
    </div>
  );
}

function ExportOptions({ song, save, externalBpm }) {
  const [pack, mode] = useState(true),
    [bits, depth] = useState(16),
    [selected, select] = useState(voices),
    [normalize, norm] = useState(true),
    [locks, include] = useState(false),
    [tail, ring] = useState(false),
    [chops, chop] = useState("all");
  const [bpm] = useState(externalBpm || song.bpm);
  const { busy, info, reset, create } = useFile();
  const slot = song.slot,
    length = song.lengths[slot],
    grid = song.patterns[slot];
  const sampleReady = song.sample.enabled && hasAudio(song.sample);
  const choices = sampleReady ? [...voices, 7] : voices;
  const synths = selected.filter((i) => i < 7),
    withSample = sampleReady && selected.includes(7);
  const variants = inventory(song, synths, true).length - synths.length;
  const sliceCounts = {
    all: song.sample.cuts.length - 1,
    used: usedSlices(song).length,
    full: 1,
  };
  const count =
    synths.length +
    (locks ? variants : 0) +
    (withSample ? sliceCounts[chops] : 0);
  const duration = (length * 15) / bpm;
  function update(set, v) {
    reset();
    set(v);
  }
  const lanes = tracks
    .map((_, i) => i)
    .filter((i) => i < 7 || song.sample.enabled);
  const audible = (i) => isAudible(song, i) && song.levels[i] > -60;
  const empty =
    !song.volume ||
    !lanes.some((i) => audible(i) && grid[i].slice(0, length).some(Boolean));
  return (
    <div className="exportOptions">
      <fieldset disabled={busy}>
        <div className="exportTypes">
          <button aria-pressed={pack} onClick={() => update(mode, true)}>
            <Package />
            Sample pack
          </button>
          <button aria-pressed={!pack} onClick={() => update(mode, false)}>
            <AudioLines />
            Pattern WAV
          </button>
        </div>
        <div className="formatRow">
          <label>
            Format{" "}
            <select
              aria-label="Audio format"
              value={bits}
              onChange={(e) => update(depth, +e.target.value)}
            >
              <option value="16">Digitakt II + Tonverk · 16-bit</option>
              <option value="24">Tonverk · 24-bit</option>
            </select>
          </label>
          <output>
            48 kHz · PCM ·{" "}
            {pack ? (withSample ? "Mono voices" : "Mono") : "Stereo"}
          </output>
        </div>
        {pack ? (
          <>
            <div className="packSelect">
              <strong>Voices</strong>
              <button
                onClick={() =>
                  update(
                    select,
                    selected.length === choices.length ? [] : choices,
                  )
                }
              >
                {selected.length === choices.length
                  ? "Clear selection"
                  : "Select all"}
              </button>
            </div>
            <div className="voiceChoices">
              {choices.map((i) => (
                <button
                  key={i}
                  style={{ "--voice": colors[i] }}
                  aria-pressed={selected.includes(i)}
                  onClick={() =>
                    update(
                      select,
                      selected.includes(i)
                        ? selected.filter((v) => v !== i)
                        : [...selected, i].sort(),
                    )
                  }
                >
                  <span>{selected.includes(i) && <Check />}</span>
                  {tracks[i]}
                </button>
              ))}
            </div>
            {withSample && (
              <label className="sampleChoice">
                Sample as
                <select
                  aria-label="Sample export"
                  value={chops}
                  onChange={(e) => update(chop, e.target.value)}
                >
                  <option value="all">All slices ({sliceCounts.all})</option>
                  <option value="used" disabled={!sliceCounts.used}>
                    Slices used in pattern {"ABCD"[slot]} ({sliceCounts.used})
                  </option>
                  <option value="full">Full sample (1)</option>
                </select>
              </label>
            )}
            <label className="switchRow">
              <input
                type="checkbox"
                checked={normalize}
                onChange={(e) => update(norm, e.target.checked)}
              />
              Normalize each hit to −1 dBFS
            </label>
            <label className="switchRow">
              <input
                type="checkbox"
                disabled={!variants}
                checked={locks && !!variants}
                onChange={(e) => update(include, e.target.checked)}
              />
              Include distinct parameter locks from pattern {"ABCD"[slot]} (+
              {variants})
            </label>
            <p>
              One-shots include voice modulation at {bpm} BPM. Mixer settings
              are excluded.
              {withSample &&
                " The sample keeps its pitch, sync and channels. All slices share one gain to keep their balance."}
              {song.sample.enabled &&
                !sampleReady &&
                " To include the sample track, load audio in the break slicer."}
            </p>
          </>
        ) : (
          <>
            <div className="bouncePreview">
              <strong>
                {"ABCD"[slot]} · {song.labels[slot] || "Untitled"}
              </strong>
              <output>
                {length} steps · {bpm} BPM · {duration.toFixed(3)} s
              </output>
            </div>
            <div className="mini">
              {lanes.map((i) => (
                <div
                  key={i}
                  style={{ "--ink": colors[i], opacity: audible(i) ? 1 : 0.28 }}
                >
                  <span>{tracks[i]}</span>
                  {grid[i].slice(0, length).map((v, j) => (
                    <i key={j} className={"hit" + (i === 7 && v ? 2 : v)} />
                  ))}
                </div>
              ))}
            </div>
            <label className="switchRow">
              <input
                type="checkbox"
                checked={tail}
                onChange={(e) => update(ring, e.target.checked)}
              />
              Let the last hits ring out (up to 3 seconds)
            </label>
            <p>
              {empty
                ? "No audible steps. Check mute, solo and volume."
                : (tail
                    ? "Starts from silence."
                    : "Exact loop length with tails carried across the downbeat.") +
                  " Includes swing, accents, locks, mixer levels and all audible tracks."}
            </p>
          </>
        )}
      </fieldset>
      <div className="actions">
        <Button size="sm" variant="ghost" onClick={save}>
          <FileJson />
          Project JSON
        </Button>
        <div className="space" />
        <Button
          loading={busy}
          disabled={pack ? !count : empty}
          onClick={() =>
            create(async (progress) =>
              pack
                ? makePack(song, {
                    extra: withSample
                      ? await sampleShots(song, chops, bpm)
                      : [],
                    selected: synths,
                    normalize,
                    locks,
                    bpm,
                    bits,
                    progress,
                  })
                : bounce(song, { bpm, bits, tail, progress }),
            )
          }
        >
          <Download />
          {pack ? "Download ZIP · " + count : "Download WAV"}
        </Button>
      </div>
      {info}
    </div>
  );
}
export function ExportDialog(props) {
  return (
    <Panel
      title="Export"
      icon={<Download />}
      description={props.song.title || "Untitled project"}
    >
      <ExportOptions {...props} />
    </Panel>
  );
}
