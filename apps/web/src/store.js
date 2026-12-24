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
export const readFile = path => run("readonly", store => store("files").get(path));

/** Saves the library together with new files and removals: either everything is kept or nothing. */
export const save = (library, { files = [], remove = [] } = {}) => run("readwrite", store => {
  for (const [path, blob] of files) store("files").put(blob, path);
  for (const path of remove) store("files").delete(path);
  store("state").put(library, "library");
});
export const saveFile = (path, blob) => run("readwrite", store => store("files").put(blob, path));
