# Architecture

```text
apps/ios/
├── project.yml            Project definition; XcodeGen turns it into an .xcodeproj
├── App/                   Entry point and main navigation
├── Features/
│   ├── Library/           Library screen, its state, PDF checking
│   ├── Reader/            PDF screen, current page
│   ├── Annotation/        Ink: one canvas per page, autosave
│   └── Settings/          Theme, finger drawing
├── Core/                  Swift package "ScoreverseCore": data and file rules
└── Tests/                 Simulator tests using the real PDFKit and PencilKit
```

Folders for later modules (`backend/`, `ai-engine/`, …) are created with their first code.

| Layer | Where | May use |
|---|---|---|
| Presentation | SwiftUI views | Application |
| Application | `ScoreLibraryStore`, `ReaderModel`, `AnnotationController` | Core, Apple frameworks |
| Domain and infrastructure | `ScoreverseCore` | Foundation only |

## Files on the iPad

```text
Documents/
├── score-library.json                    Library list
├── <score id>-<title>.pdf                Imported copy; never modified
└── Annotations/<score id>/page-<n>.json  Ink for page n, starting at 1
```

## Decisions

- **Ink is per page and separate from the PDF.** PDFKit places a canvas over each page, so ink
  moves and zooms with the music. Each file records the canvas size it was drawn at, which makes
  positions relative to the page.
- **JSON files, not a database, for now.** One short list does not need one. Revisit when V0.2
  adds collections and search; `LibraryRepository` is the only type that knows the format.
- **Damaged data is never overwritten.** A broken library list is set aside and rebuilt from the
  PDFs. A page whose ink cannot be read is locked against drawing.
- **Save first, then display,** so the library never shows something that is not on disk.

## Changes to the starter's data

- Libraries created by the starter still open.
- The starter's `Annotations/<score id>.drawing` files are not shown: they recorded a position on
  the screen, not on a page. They stay on disk until the score is deleted.
- If a starter library list is damaged, its scores are recovered but not linked to their old ids.
