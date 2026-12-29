# SCOREVERSE for the browser

One HTML file that opens with a double click, on Windows, Mac or Linux. No installation, no account and no
internet connection. Music stays in the browser on that computer; the page is not allowed to contact any server.

It opens backups from the iPad app, PDFs, and ChordPro or text songs. **Save backup** makes a file that the
iPad app can restore, so music added on a computer can move to the iPad.

## Get it

On GitHub: **Actions** → **Web** → newest green run → **scoreverse-web** (needs a free GitHub login). Unzip and
double-click `scoreverse.html`.

## Build it

Install [Node.js](https://nodejs.org) 22, then in this folder:

```sh
npm ci
npm run build                 # writes dist/scoreverse.html
npm test                      # rules, compared with the iPad app's own output
npx playwright install chromium
npm run test:browser          # drives the finished file; BROWSER=firefox or webkit for others
```

In Visual Studio Code: **File → Open Folder**, choose `apps/web`, then type the commands in **Terminal → New Terminal**.

## Where things are

| File | Does |
|---|---|
| `src/app.js` | Screens: library, setlists, songs; adding files |
| `src/reader.js`, `src/song.js` | Showing a score, showing a song |
| `src/backup.js` | Reads, merges and writes backups |
| `src/songs.js`, `src/library.js` | Chords, ChordPro, search: the same rules as `ScoreverseCore` |
| `src/store.js` | Keeps the library in the browser (IndexedDB) |
| `build.mjs` | Packs everything, with PDF.js (Apache 2.0) and sql.js (MIT), into one file |
| `test/sample/` | How the samples are made: one by the iPad app's code, one by the web version for the iPad app's tests |

When a rule changes in `ScoreverseCore`, change it here too and make the sample again.
