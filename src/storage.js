let db;
function connect() {
  return (db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("pulsegrid-projects", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("projects");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
export async function store(action, ...args) {
  const base = await connect();
  return new Promise((resolve, reject) => {
    const tx = base.transaction(
      "projects",
      ["put", "delete"].includes(action) ? "readwrite" : "readonly",
    );
    const req = tx.objectStore("projects")[action](...args);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
export const filename = (title) =>
  (title
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .slice(0, 55) || "Rytvek") +
  "-" +
  Date.now() +
  ".rytvek.json";
// The newest entry with this project name. Saving again updates it.
export const sameProject = (entries, title) =>
  entries
    .filter((x) => x.song.title.trim() === title.trim())
    .reduce((a, b) => (a && a.date >= b.date ? a : b), undefined);
export async function saveFolder(dir, song, name = filename(song.title)) {
  const handle = await dir.getFileHandle(name, { create: true });
  const out = await handle.createWritable();
  await out.write(JSON.stringify(song));
  await out.close();
  return name;
}
export async function listFolder(dir) {
  const files = [];
  for await (const h of dir.values())
    if (h.kind === "file" && /\.json$/i.test(h.name))
      files.push(await h.getFile());
  return files;
}
