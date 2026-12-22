# Architecture

```text
apps/ios/
├── project.yml            Project definition; XcodeGen turns it into an .xcodeproj
├── App/                   Entry point and main navigation
├── Features/
│   ├── Library/           Library screen, details, collections, thumbnails, PDF checking
│   ├── Reader/            PDF screen, page overview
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

## Files on the iPad

```text
Documents/
├── score-library.sqlite                  Library index: scores, collections, bookmarks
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
- **Search runs in memory** (`LibraryQuery`), which makes ignoring accents simple.
- **Damaged data is never overwritten.** A broken library index is set aside and rebuilt from
  the V0.1 list and the PDFs; collections, bookmarks and details stay only in the set-aside copy. A page whose ink cannot be read is locked against drawing.
- **Save first, then display,** so the library never shows something that is not on disk.

## Changes to the starter's data

- Libraries created by the starter still open.
- The starter's `Annotations/<score id>.drawing` files are not shown: they recorded a position on
  the screen, not on a page. They stay on disk until the score is deleted.
- If a starter library list is damaged, its scores are recovered but not linked to their old ids.
