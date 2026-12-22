# SCOREVERSE V0.1 — iPad prototype

SCOREVERSE is an independent digital sheet-music workspace. This starter project implements the first local prototype: a PDF score library, PDF reader, and a first PencilKit annotation overlay.

## Requirements

- macOS with a current Xcode release
- iOS/iPadOS 17 or later
- XcodeGen (used to generate the `.xcodeproj` from `project.yml`)

## Quick start

1. Install Xcode from the Mac App Store or https://developer.apple.com/xcode/.
2. Open Terminal and install XcodeGen:

   ```bash
   brew install xcodegen
   ```

3. Move into this folder:

   ```bash
   cd SCOREVERSE-V0.1
   ```

4. Generate the Xcode project:

   ```bash
   xcodegen generate
   ```

5. Open `SCOREVERSE.xcodeproj` in Xcode.
6. Select an iPad simulator (or a connected iPad), choose the `SCOREVERSE` scheme, then press Run.
7. In the app, choose **Import PDF**, select one or more PDF scores, and open a score.

## What works in this starter

- Local PDF import through the iOS document picker
- Multiple-file import
- Local library metadata saved as JSON
- PDF reading with PDFKit
- A PencilKit drawing overlay
- Saving the current drawing as a `.drawing` file in the app's Documents/Annotations folder
- Deleting a score from the library

## Known V0.1 limitations

- Annotation is currently a viewport overlay, not yet anchored to individual PDF pages. This is a deliberate first prototype shortcut; page-aware annotations are a V0.2 engineering task.
- Annotation save is manual through the annotation tools sheet. Autosave and reopening a drawing are not yet implemented.
- No cloud account, sync, collaboration, OMR, MusicXML, MIDI, setlists, or Bluetooth pedal mapping yet.
- PDF files and metadata remain local to the app.

## Suggested next engineering tasks

1. Implement page-aware PDF annotations using PDFKit page overlay support.
2. Persist and reload drawings automatically per score and page.
3. Add a score detail/metadata editor.
4. Add setlists and Bluetooth keyboard/pedal command mapping.
5. Add unit tests for import, metadata persistence, and file deletion.

## Project structure

```text
Sources/SCOREVERSE/
├── App/
│   └── SCOREVERSEApp.swift
├── Models/
│   └── ScoreDocument.swift
├── Services/
│   └── ScoreLibraryStore.swift
├── Features/
│   ├── Library/
│   │   └── LibraryView.swift
│   ├── Reader/
│   │   └── ScoreReaderView.swift
│   └── Annotations/
└── Shared/
```

## Bundle identifier

The starter uses `com.scoreverse.ios`. Change it in Xcode before distributing the app if that identifier is already in use or you own a different reverse-domain identifier.
