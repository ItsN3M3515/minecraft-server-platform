// The files of the made-up server: a few examples that can be read, changed, moved and removed.

const EXAMPLES = {
  'server.properties': '# Example file\nmotd=Survival\nmax-players=20\n',
  'config/example.json': '{\n  "example": true\n}\n',
  'world/level.dat': 'example',
};
const EXAMPLE_FOLDERS = ['config', 'world', 'mods'];
const MODIFIED = '2026-12-01T12:00:00Z';
const NOT_FOUND = { ok: false, error: 'NOT_FOUND' };

export function createDemoFiles() {
  const files = new Map(Object.entries(EXAMPLES).map(([path, text]) => [path, Buffer.from(text)]));
  const folders = new Set(EXAMPLE_FOLDERS);
  const versions = new Map();   // how often each file was written; stands in for the time of the last change

  const versionOf = path => String(versions.get(path) ?? 1);
  return {
    get: path => files.get(path),
    put,
    operations: { files: listFolder, read, write, file: changeEntry },
  };

  function put(path, content) {
    files.set(path, content);
    versions.set(path, (versions.get(path) ?? 1) + 1);
  }

  function listFolder({ path }) {
    if (path && !folders.has(path)) return NOT_FOUND;
    const inside = entry => parentOf(entry) === path;
    const entries = [
      ...[...folders].filter(inside).map(folderEntry),
      ...[...files.keys()].filter(inside).map(file => fileEntry(file, files.get(file).length)),
    ];
    return { ok: true, path, level: 'world', entries };
  }

  function read({ path }) {
    if (!files.has(path)) return NOT_FOUND;
    return { ok: true, path, content: String(files.get(path)), editable: true, mtime: versionOf(path) };
  }

  function write({ path, content, mtime }) {
    if (!files.has(path)) return NOT_FOUND;
    if (mtime !== versionOf(path)) return { ok: false, error: 'FILE_CHANGED' };
    put(path, Buffer.from(content));
    return { ok: true, mtime: versionOf(path) };
  }

  function changeEntry({ action, path, name }) {
    if (action === 'mkdir') {
      folders.add(joined(path, name));
      return { ok: true };
    }
    if (!files.has(path) && !folders.has(path)) return NOT_FOUND;

    const newPath = action === 'rename' ? joined(parentOf(path), name) : null;
    moveOrRemove(path, newPath);
    return { ok: true };
  }

  /** The entry with everything inside it. Without a new path it is removed. */
  function moveOrRemove(path, newPath) {
    const isPart = entry => entry === path || entry.startsWith(path + '/');
    const moved = entry => newPath + entry.slice(path.length);

    for (const file of [...files.keys()].filter(isPart)) {
      if (newPath) files.set(moved(file), files.get(file));
      files.delete(file);
    }
    for (const folder of [...folders].filter(isPart)) {
      if (newPath) folders.add(moved(folder));
      folders.delete(folder);
    }
  }
}

function folderEntry(path) {
  return { name: nameOf(path), folder: true, modified: MODIFIED };
}

function fileEntry(path, size) {
  const isText = !path.endsWith('.dat');
  return { name: nameOf(path), size, modified: MODIFIED, viewable: isText, editable: isText };
}

function parentOf(path) {
  return path.split('/').slice(0, -1).join('/');
}

export function nameOf(path) {
  return path.split('/').at(-1);
}

export function joined(folder, name) {
  return folder ? `${folder}/${name}` : name;
}
