// Writes ../web.scoreversebackup, which the iPad app's own tests restore: node test/sample/make-web.mjs
import { writeFile } from "node:fs/promises";
import initSqlJs from "sql.js";
import { emptyLibrary, inkPath, makeBackup, picturePath } from "../../src/backup.js";

const id = number => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const [etude, ipad] = [id(1), id(2)];
const score = { arranger: "", instrument: "", key: "", difficulty: null, favorite: false, composer: "", added: 1_700_000_000 };
const library = {
  ...emptyLibrary(),
  scores: [
    { ...score, id: etude, title: "Étude: 1/2", composer: "Chopin", favorite: true, file: `${etude}.pdf`, pages: 2 },
    { ...score, id: ipad, title: "From the iPad", file: `${ipad}-Old name.pdf`, pages: 3 },
  ],
  collections: [{ id: id(3), name: "Recital", scoreIDs: [etude] }],
  bookmarks: [{ scoreID: ipad, page: 2, label: "Coda" }],
  setlists: [{ id: id(4), name: "Concert", notes: "Bring the stand", scoreIDs: [etude, ipad, etude] }],
  songs: [{ id: id(5), body: "{title: Song}\n[G]Hello", transpose: -3, added: 1_700_000_001 }],
  ink: { [ipad]: [1] }, pictures: { [ipad]: { 1: 0 } }, inkFiles: { [ipad]: { 1: 0 } },
};
const files = {
  [`${etude}.pdf`]: "%PDF-etude", [`${ipad}-Old name.pdf`]: "%PDF-ipad", [picturePath(ipad, 1)]: "picture",
  [inkPath(ipad, 1)]: JSON.stringify({ formatVersion: 1, canvasWidth: 600, canvasHeight: 800, drawing: btoa("\x01\x02\x03") }),
};
let next = 100;
const { blob } = await makeBackup(library, {
  SQL: await initSqlJs(), readFile: async path => new Blob([files[path]]), newID: () => id(next++),
});
await writeFile(new URL("../web.scoreversebackup", import.meta.url), await blob.bytes());
