import { useEffect, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { projectTitle } from "./titles.js";
import {
  Dices,
  FilePlus,
  Library,
  Save,
  FolderOpen,
  Download,
  HardDrive,
  Trash2,
} from "lucide-react";
import { Panel } from "./features";
import { blankProject, check, initial, tracks } from "./project";
import { colors } from "./engine";
import {
  store,
  listFolder,
  saveFolder,
  sameProject,
  savedFolder,
  rememberFolder,
  allowed,
} from "./storage";
import { Button } from "@/components/ui/button";
function Preview({ entry, load, remove, busy }) {
  const { song: s, date } = entry;
  const [slot, set] = useState(s.slot);
  const [confirming, confirm] = useState(false);
  const count = s.lengths[slot];
  const title = s.title || "Untitled project";
  return (
    <article className="snapshot">
      <div className="toolrow">
        <strong>{title}</strong>
        <div className="space" />
        <small>{s.bpm} BPM</small>
        {remove && (
          <button
            type="button"
            className="deleteProject"
            aria-label={"Delete " + title}
            title="Delete project"
            disabled={busy || confirming}
            onClick={() => confirm(true)}
          >
            <Trash2 />
          </button>
        )}
      </div>
      <div className="date">
        {new Date(date).toLocaleString()} · {count} steps
      </div>
      <div className="mini">
        {s.patterns[slot].slice(0, s.sample.enabled ? 8 : 7).map((r, i) => (
          <div key={i} style={{ "--ink": colors[i] }}>
            <span>{tracks[i]}</span>
            {r.slice(0, count).map((v, j) => (
              <i key={j} className={"hit" + (i === 7 && v ? 2 : v)} />
            ))}
          </div>
        ))}
      </div>
      <div className="slotpreview">
        {s.labels.map((x, i) => (
          <button
            key={i}
            title={x}
            aria-pressed={i === slot}
            onClick={() => set(i)}
          >
            {"ABCD"[i]}
          </button>
        ))}
        <span>{s.labels[slot]}</span>
        <Button size="sm" onClick={() => load({ ...s, slot })}>
          Load
        </Button>
      </div>
      {confirming && (
        <div className="confirmNew" role="group" aria-label="Delete project">
          <p>Delete “{title}”? This cannot be undone.</p>
          <div className="toolrow">
            <Button
              size="sm"
              variant="destructive"
              disabled={busy}
              onClick={remove}
            >
              <Trash2 />
              Delete
            </Button>
            <Button
              size="sm"
              variant="ghost"
              autoFocus
              onClick={() => confirm(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}
function Browser({ song, patch, load, save, location, locate }) {
  const [entries, set] = useState([]),
    [status, msg] = useState(""),
    [busy, B] = useState(false),
    [search, Q] = useState(""),
    [confirming, confirm] = useState(false),
    [blocked, block] = useState(false);
  const input = useRef();
  const [history, remember] = useState([]);
  function rename(title) {
    remember((old) =>
      [song.title, ...old]
        .filter((x, i, all) => x.trim() && x !== title && all.indexOf(x) === i)
        .slice(0, 5),
    );
    patch({ title });
    msg("");
  }
  function roll() {
    rename(
      projectTitle([
        song.title,
        ...history,
        ...entries.map((x) => x.song.title),
      ]),
    );
  }
  async function refresh(dest = location) {
    const items = [];
    let skipped = 0;
    if (dest) {
      const files = Array.isArray(dest) ? dest : await listFolder(dest);
      for (const f of files) {
        if (!/\.json$/i.test(f.name)) continue;
        try {
          if (f.size > 26000000) throw Error();
          const raw = JSON.parse(await f.text());
          const data = check(raw);
          if (!raw.title) data.title = f.name.slice(0, 80);
          items.push({ song: data, date: f.lastModified, id: f.name });
        } catch {
          skipped++;
        }
      }
    } else {
      for (const item of await store("getAll"))
        if (item.id) {
          try {
            items.push({ ...item, song: check(item.song) });
          } catch {
            skipped++;
          }
        }
    }
    set(items.sort((a, b) => b.date - a.date));
    if (skipped) msg(skipped + " invalid or unrelated files skipped.");
    return items;
  }
  async function task(fn) {
    B(true);
    msg("");
    try {
      await fn();
    } catch (err) {
      if (err.name !== "AbortError")
        msg(
          "Could not access this location. Try Export or choose another folder.",
        );
    } finally {
      B(false);
    }
  }
  // Reads the folder in use every time the window opens. After a restart it is still unknown,
  // so look up the one chosen last time.
  async function reopen() {
    const dest =
      location === undefined ? await savedFolder().catch(() => null) : location;
    locate(dest);
    const closed = Boolean(dest?.requestPermission) && !(await allowed(dest));
    block(closed);
    if (!closed) await refresh(dest);
  }
  useEffect(() => {
    task(reopen);
  }, []);
  async function choose(dest) {
    await refresh(dest);
    locate(dest);
    block(false);
    // A list of files cannot be kept, and some browsers refuse to store a folder.
    await rememberFolder(Array.isArray(dest) ? null : dest).catch(() => {});
  }
  async function snapshot() {
    // Read the location again, since another tab may have changed it.
    const existing = sameProject(await refresh(), song.title);
    const date = Date.now(),
      id = existing?.id ?? String(date);
    if (location) await saveFolder(location, song, existing?.id);
    else await store("put", { id, date, song }, id);
    await refresh();
    msg((existing ? "Updated " : "Saved ") + song.title);
  }
  async function remove({ id, song: s }) {
    if (location) await location.removeEntry(id);
    else await store("delete", id);
    await refresh();
    msg("Deleted " + (s.title || "Untitled project"));
  }
  const updates = sameProject(entries, song.title);
  const canSave = song.title.trim() && !Array.isArray(location) && !blocked;
  // Keep the listening level. Everything else starts from the defaults.
  const startNew = () => load({ ...blankProject(), volume: song.volume });
  function requestNew() {
    const current = JSON.stringify({ ...song, volume: 0 });
    const untouched = [initial, blankProject()].some(
      (s) => JSON.stringify({ ...s, volume: 0 }) === current,
    );
    if (untouched) startNew();
    else confirm(true);
  }
  const results = entries.filter(({ song: s }) =>
    [s.title, ...s.labels]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <div className="library">
      <div className="toolrow">
        <div className="titlePicker">
          <input
            aria-label="Project name"
            maxLength={80}
            value={song.title}
            onChange={(e) => patch({ title: e.target.value })}
            placeholder="Project name"
          />
          <Button
            size="sm"
            variant="secondary"
            aria-label="Generate project name"
            title="Generate project name"
            onClick={roll}
          >
            <Dices />
            Random
          </Button>
        </div>
        <Button
          size="sm"
          disabled={!canSave || busy}
          onClick={() => task(snapshot)}
        >
          <Save />
          {updates ? "Update project" : "Save project"}
        </Button>
        <Button size="sm" variant="outline" onClick={save}>
          <Download />
          Export
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={busy || confirming}
          onClick={requestNew}
        >
          <FilePlus />
          New project
        </Button>
      </div>
      {confirming && (
        <div className="confirmNew" role="group" aria-label="New project">
          <p>
            Start a new project? This clears the patterns, kit, mixer and sample
            track. Changes to “{song.title.trim() || "Untitled project"}” that
            you have not saved or exported will be lost.
          </p>
          <div className="toolrow">
            {canSave && (
              <Button
                size="sm"
                autoFocus
                disabled={busy}
                onClick={() =>
                  task(async () => {
                    await snapshot();
                    startNew();
                  })
                }
              >
                {updates ? "Update" : "Save"} project and start new
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={startNew}
            >
              Start without saving
            </Button>
            <Button size="sm" variant="ghost" onClick={() => confirm(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {history.length > 0 && (
        <div className="recentTitles">
          <small>Recent</small>
          {history.map((x) => (
            <button type="button" key={x} onClick={() => rename(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
      <div className="toolrow">
        <Button
          variant={!location ? "secondary" : "outline"}
          size="sm"
          disabled={busy}
          onClick={() => task(() => choose(null))}
        >
          <HardDrive />
          Browser
        </Button>
        <Button
          variant={location ? "secondary" : "outline"}
          size="sm"
          disabled={busy}
          onClick={() =>
            task(async () => {
              if (window.showDirectoryPicker)
                await choose(
                  await window.showDirectoryPicker({ mode: "readwrite" }),
                );
              else input.current.click();
            })
          }
        >
          <FolderOpen />
          Choose folder
        </Button>
        <input
          hidden
          ref={input}
          type="file"
          webkitdirectory=""
          multiple
          onChange={(e) => {
            const files = [...e.target.files];
            e.target.value = "";
            task(() => choose(files));
          }}
        />
        <div className="space" />
        <input
          type="search"
          placeholder="Find project or pattern"
          value={search}
          onChange={(e) => Q(e.target.value)}
        />
      </div>
      <p>
        {!location
          ? "Browser storage on this device"
          : Array.isArray(location)
            ? "Read-only folder · use Export to save a file"
            : location.name}{" "}
        ·{" "}
        {busy
          ? "Reading…"
          : blocked
            ? "needs your permission"
            : results.length +
              (results.length === 1 ? " project" : " projects")}
      </p>
      {blocked && !busy && (
        <div className="confirmNew" role="group" aria-label="Folder access">
          <p>
            Your browser asks again before Rytvek can use “{location.name}”.
          </p>
          <div className="toolrow">
            <Button size="sm" autoFocus onClick={() => task(reopen)}>
              <FolderOpen />
              Allow access
            </Button>
          </div>
        </div>
      )}
      <div role="status">{status}</div>
      <div className="collection">
        {results.map((entry) => (
          <Preview
            key={entry.id + entry.date}
            entry={entry}
            load={load}
            busy={busy}
            remove={
              Array.isArray(location) ? null : () => task(() => remove(entry))
            }
          />
        ))}
      </div>
    </div>
  );
}
export function Projects(props) {
  // undefined: not looked up yet, null: browser storage
  const [location, locate] = useState();
  const [open, toggle] = useState(false);
  return (
    <Panel
      title="Projects"
      open={open}
      onOpenChange={toggle}
      icon={<Library />}
      description="Save under a new name to add a project, or under the same name to update it. Choose A–D to preview a pattern before loading. Loading replaces the working session."
    >
      <Browser
        {...props}
        location={location}
        locate={locate}
        load={(s) => {
          props.load(s);
          toggle(false);
        }}
      />
    </Panel>
  );
}
