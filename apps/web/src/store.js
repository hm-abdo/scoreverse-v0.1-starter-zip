// Keeps the library in this browser (IndexedDB). Nothing leaves the computer.

let opening;
const open = () => opening ??= new Promise((resolve, reject) => {
  const request = indexedDB.open("scoreverse", 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore("files");
    request.result.createObjectStore("state");
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
  request.onblocked = () => reject(new Error("Close other SCOREVERSE tabs and try again."));
});

async function run(mode, work) {
  const database = await open();
  return new Promise((resolve, reject) => {
    const change = database.transaction(["files", "state"], mode);
    const request = work(name => change.objectStore(name));
    change.oncomplete = () => resolve(request?.result);
    change.onerror = change.onabort = () => reject(change.error ?? new Error("The browser could not save."));
  });
}

export const loadLibrary = () => run("readonly", store => store("state").get("library"));
export async function readFile(path) {
  const bytes = await run("readonly", store => store("files").get(path));
  return bytes && new Blob([bytes]);
}

/** Stored as plain bytes: not every browser can store a part of another file. */
export async function saveFile(path, blob) {
  const bytes = await blob.arrayBuffer();
  await run("readwrite", store => store("files").put(bytes, path));
}

const removeFiles = paths => run("readwrite", store => { for (const path of paths) store("files").delete(path); });

/**
 * Saves the library together with new files and removals. Files are written one at a time, to need little
 * memory, and before the library, which therefore never mentions a file that is not there.
 */
export async function save(library, { files = [], remove = [] } = {}) {
  const written = [];
  try {
    for (const [path, blob] of files) {
      written.push(path);
      await saveFile(path, blob);
    }
    await run("readwrite", store => {
      for (const path of remove) store("files").delete(path);
      store("state").put(library, "library");
    });
  } catch (error) {
    await removeFiles(written).catch(() => {});
    throw error;
  }
}
