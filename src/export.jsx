import { useEffect, useRef, useState } from "react";
import {
  Download,
  AudioLines,
  FileJson,
  Package,
  Check,
  Grid2x2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "./features";
import { colors } from "./engine";
import { tracks, usedPatterns } from "./project";
import { isAudible } from "./sequence";
import { makePack, inventory, voices } from "./pack";
import { bounce } from "./bounce";
import { songSlots, songSteps } from "./arrange.js";
import { exportDigitakt } from "./digitakt-pack";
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
          : (result.project ? result.project + " + " : "") +
              result.count +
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

// Longer renders would not fit in the memory of a browser tab.
const maxMinutes = 10;
function ExportOptions({ song, save, externalBpm, songView }) {
  const { rows } = song.arrangement;
  const startSong = songView && rows.length > 0;
  const [type, mode] = useState(startSong ? "wav" : "pack"),
    [scope, choose] = useState(startSong ? "song" : "one"),
    [bits, depth] = useState(16),
    [selected, select] = useState(voices),
    [normalize, norm] = useState(true),
    [locks, include] = useState(false),
    [tail, ring] = useState(startSong),
    [chops, chop] = useState("all");
  const [bpm] = useState(externalBpm || song.bpm);
  const { busy, info, reset, create } = useFile();
  const slot = song.slot,
    used = usedPatterns(song),
    // Only a WAV can follow the song. The other types take every pattern instead.
    whole = scope === "song" && type === "wav",
    all = scope !== "one" && !whole,
    slots = whole ? songSlots(song) : all ? used : [slot],
    length = whole
      ? songSteps(song)
      : slots.reduce((sum, n) => sum + song.lengths[n], 0);
  const pack = type === "pack",
    digitakt = type === "digitakt";
  const letters = (list) => list.map((n) => "ABCD"[n]).join(", ");
  const sampleReady = song.sample.enabled && hasAudio(song.sample);
  const choices = sampleReady ? [...voices, 7] : voices;
  const synths = selected.filter((i) => i < 7),
    withSample = sampleReady && selected.includes(7);
  const variants = inventory(song, synths, true, slots).length - synths.length;
  const sliceCounts = {
    all: song.sample.cuts.length - 1,
    used: usedSlices(song, slots).length,
    full: 1,
  };
  const count =
    synths.length +
    (locks ? variants : 0) +
    (withSample ? sliceCounts[chops] : 0);
  const duration = (length * 15) / bpm,
    tooLong = whole && duration > maxMinutes * 60;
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
    !slots.some((n) =>
      lanes.some(
        (i) =>
          audible(i) &&
          song.patterns[n][i].slice(0, song.lengths[n]).some(Boolean),
      ),
    );
  return (
    <div className="exportOptions">
      <fieldset disabled={busy}>
        <div className="exportTypes">
          <button aria-pressed={pack} onClick={() => update(mode, "pack")}>
            <Package />
            Sample pack
          </button>
          <button
            aria-pressed={type === "wav"}
            onClick={() => update(mode, "wav")}
          >
            <AudioLines />
            Pattern WAV
          </button>
          <button
            aria-pressed={digitakt}
            onClick={() => update(mode, "digitakt")}
          >
            <Grid2x2 />
            Digitakt II
          </button>
        </div>
        {!digitakt && (
          <div className="formatRow">
            <label>
              Patterns{" "}
              <select
                aria-label="Patterns to export"
                value={whole ? "song" : all ? "all" : "one"}
                onChange={(e) => {
                  update(choose, e.target.value);
                  // A song has a real ending. A pattern is made to loop.
                  ring(e.target.value === "song");
                }}
              >
                <option value="one">
                  {"ABCD"[slot]} · {song.labels[slot] || "Untitled"}
                </option>
                <option value="all" disabled={!used.length}>
                  All patterns ({letters(used) || "empty"})
                </option>
                {type === "wav" && (
                  <option value="song" disabled={!rows.length}>
                    Song ({rows.length || "empty"}
                    {rows.length === 1
                      ? " block"
                      : rows.length
                        ? " blocks"
                        : ""}
                    )
                  </option>
                )}
              </select>
            </label>
            {all && used.length < 4 && <output>Empty patterns skipped</output>}
          </div>
        )}
        <div className="formatRow">
          <label>
            Format{" "}
            <select
              aria-label="Audio format"
              value={digitakt ? 16 : bits}
              disabled={digitakt}
              onChange={(e) => update(depth, +e.target.value)}
            >
              <option value="16">Digitakt II + Tonverk · 16-bit</option>
              <option value="24">Tonverk · 24-bit</option>
            </select>
          </label>
          <output>
            48 kHz · PCM ·{" "}
            {digitakt
              ? "Mono voices"
              : pack
                ? withSample
                  ? "Mono voices"
                  : "Mono"
                : "Stereo"}
          </output>
        </div>
        {digitakt ? (
          <>
            <p>
              A Digitakt II project with patterns A–D as A01–A04, plus the
              samples its tracks use. Steps, velocity, accents, lengths, swing
              tempo and retriggers carry over. Parameter locks and slices become
              sample locks.
            </p>
            <ol className="deviceSteps">
              <li>
                Import the .dt2prj into an empty slot with Elektron Transfer.
              </li>
              <li>
                In Transfer, drop the sample folder into INCOMING on the device.
              </li>
              <li>
                Open the project on the Digitakt II. Press FUNC + SAMPLING, go
                to +DRIVE / INCOMING, select everything in the folder and choose
                LOAD TO PROJECT. The samples fill slots A001 and up, where the
                tracks expect them.
              </li>
            </ol>
            <p>
              Uses an unofficial format. Back up your projects in Transfer
              first. Mute, solo and the master volume are not included.
              {song.sample.enabled &&
                !sampleReady &&
                " To include the sample track, load audio in the break slicer."}
            </p>
          </>
        ) : pack ? (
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
                    Slices used in {all ? "patterns" : "pattern"}{" "}
                    {letters(slots)} ({sliceCounts.used})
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
              Include distinct parameter locks from{" "}
              {all ? "patterns" : "pattern"} {letters(slots)} (+{variants})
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
                {whole
                  ? "Song"
                  : all
                    ? slots.map((n) => "ABCD"[n]).join(" → ")
                    : "ABCD"[slot] + " · " + (song.labels[slot] || "Untitled")}
              </strong>
              <output>
                {length} steps · {bpm} BPM · {duration.toFixed(3)} s
              </output>
            </div>
            {whole && (
              <div className="songOrder">
                {rows.map(({ slot, repeat }, i) => (
                  <span key={i}>
                    {"ABCD"[slot]}
                    {repeat > 1 && <small>×{repeat}</small>}
                  </span>
                ))}
              </div>
            )}
            <div className="mini" hidden={whole}>
              {(whole ? [] : lanes).map((i) => (
                <div
                  key={i}
                  style={{ "--ink": colors[i], opacity: audible(i) ? 1 : 0.28 }}
                >
                  <span>{tracks[i]}</span>
                  {slots.map((n) =>
                    song.patterns[n][i]
                      .slice(0, song.lengths[n])
                      .map((v, j) => (
                        <i
                          key={n + ":" + j}
                          className={"hit" + (i === 7 && v ? 2 : v)}
                        />
                      )),
                  )}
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
              {tooLong
                ? "Songs over " +
                  maxMinutes +
                  " minutes are too long to export in one file. Remove some repeats or export the patterns."
                : empty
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
          disabled={digitakt ? !used.length : pack ? !count : empty || tooLong}
          onClick={() =>
            create(async (progress) =>
              digitakt
                ? exportDigitakt(song, { bpm, sampleReady, progress })
                : pack
                  ? makePack(song, {
                      extra: withSample
                        ? await sampleShots(song, chops, bpm, slots)
                        : [],
                      slots,
                      selected: synths,
                      normalize,
                      locks,
                      bpm,
                      bits,
                      progress,
                    })
                  : bounce(song, {
                      bpm,
                      bits,
                      tail,
                      slots,
                      name: whole ? "Song" : undefined,
                      progress,
                    }),
            )
          }
        >
          <Download />
          {digitakt
            ? "Download project"
            : pack
              ? "Download ZIP · " + count
              : "Download WAV"}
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
