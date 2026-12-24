# Architecture

```text
apps/ios/
├── project.yml            Project definition; XcodeGen turns it into an .xcodeproj
├── App/                   Entry point and main navigation
├── Features/
│   ├── Library/           Library screen, details, collections, thumbnails, PDF checking
│   ├── Reader/            PDF screen, page overview, tabs, playing a setlist, pedal input
│   ├── Setlists/          Setlist list and editor
│   ├── MusicTools/        Metronome and tuner
│   ├── Practice/          Recorder, player, page turns, practice history
│   ├── HandsFree/         Page turns by head movement: camera, setup, on-screen pause
│   ├── Scanner/           Photos of paper to a PDF score
│   ├── LyricsChords/      Songs: sheet, scrolling, editor, chord diagrams, printing
│   ├── Annotation/        Ink: one canvas per page, autosave
│   └── Settings/          Theme, finger drawing
├── Core/                  Swift package "ScoreverseCore": data and file rules
├── Tests/                 Simulator tests using the real PDFKit and PencilKit
└── UITests/               Walk through the app and take screenshots, on iPad and iPhone
```

Folders for later modules (`backend/`, `ai-engine/`, …) are created with their first code.

| Layer | Where | May use |
|---|---|---|
| Presentation | SwiftUI views | Application |
| Application | `ScoreLibraryStore`, `ReaderModel`, `AnnotationController` | Core, Apple frameworks |
| Domain and infrastructure | `ScoreverseCore` | Foundation and SQLite only |

The web version in `apps/web` is separate: plain JavaScript, everything in the browser, nothing uploaded. Its
only link to the iPad app is the backup file, whose format is described in `BackupArchive.swift`.

## Files on the iPad

```text
Documents/
├── score-library.sqlite                  Library index: scores, collections, bookmarks, setlists, songs, media, practice
├── score-library.json                    V0.1 list; read once, then kept as a backup
├── <score id>-<title>.pdf                Imported copy; never modified
└── Annotations/<score id>/page-<n>.json  Ink for page n, starting at 1
```

## Decisions

- **Ink is per page and separate from the PDF.** PDFKit places a canvas over each page, so ink
  moves and zooms with the music. Each file records the canvas size it was drawn at, which makes
  positions relative to the page.
- **SQLite for the index, plain files for content.** Collections and bookmarks refer to scores, and
  SQLite keeps those links consistent. It is built into iOS, so there is no added library.
  `LibraryRepository` is the only type that knows the tables. To change them, add a step to its
  `schema` list; never edit a released step.
- **Upgrades are all or nothing.** The V0.1 list is imported in the same transaction that creates
  the tables, so an interrupted upgrade simply runs again.
- **Page turning has one entry point.** Buttons and pedals all become a `ReaderCommand`, so later
  inputs such as face gestures need no change to the reader. Pedals act as keyboards; their key
  mapping is a small setting, so it is not in the database.
- **A song is its ChordPro text.** Title, key and chords are read from that text and nothing is
  stored twice, so import and export lose nothing, including parts the app does not understand.
- **Transposing changes the view, not the song.** Only the number of semitones is stored, so going
  back always restores the original.
- **Chord fingerings are calculated** from the tuning instead of taken from a table, so rare chords
  and new instruments work. Tests check that familiar chords give their usual shape.
- **Drawing on a song happens on a PDF copy in the library.** Words move when the font or key
  changes, and free drawing cannot follow them.
- **A recording's file name says what it is and which score it belongs to.** A recording cut off by a
  crash is on disk but not in the library; at the next start it is found by its name and added.
- **Page turns are learned, not recognised.** You turn the pages once while listening, and the times
  are stored with that recording (`TimingMap`).
- **`AudioSession` is the only place that sets up sound** for the metronome, player and recorder, so
  that starting one does not silence another. The tuner needs a special mode and sets its own.
- **A scan keeps the photo and a list of choices** (corners, rotation, look) and applies them when the
  page is shown or saved, so every choice can be undone. Photos are temporary and deleted afterwards.
- **Shadow removal is our own code** (`PaperCleaner`), so it is tested without a simulator.
- **Restoring a backup only adds.** What is already in the library stays as it is, so an old backup
  cannot undo newer work. The file is unpacked and checked completely before the library is touched.
  The format is described in `BackupArchive`; iOS can make zip files but not open them.
- **The metronome counts audio samples,** not screen or timer events, so it does not drift.
- **The tuner analyses sound in memory** and stores nothing.
- **Search runs in memory** (`LibraryQuery`), which makes ignoring accents simple.
- **Damaged data is never overwritten.** A broken library index is set aside and rebuilt from
  the V0.1 list and the PDFs; collections, bookmarks and details stay only in the set-aside copy. A page whose ink cannot be read is locked against drawing.
- **Save first, then display,** so the library never shows something that is not on disk.

## Changes to the starter's data

- Libraries created by the starter still open.
- The starter's `Annotations/<score id>.drawing` files are not shown: they recorded a position on
  the screen, not on a page. They stay on disk until the score is deleted.
- If a starter library list is damaged, its scores are recovered but not linked to their old ids.
