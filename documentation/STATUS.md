# Status and roadmap

**Implemented** = the code exists. **Tested** = the test was run and passed.

## V0.1

| Feature | Implemented | Tested |
|---|---|---|
| Library list saved, reloaded, repaired when damaged | Yes | Core tests, on Linux |
| Import: copy, clean up after failure | Yes | Core tests, on Linux |
| Import: PDFKit check, several files at once | Yes | Not yet: needs a Mac |
| Ink files per score and page | Yes | Core tests, on Linux |
| Ink drawn, autosaved and restored on the page | Yes | Not yet: needs a Mac |
| Reader: scroll, zoom, page arrows and counter | Yes | Not yet: needs a Mac |
| Navigation, settings, deletion with confirmation | Yes | Not yet: needs a Mac |

The app target has only been checked for syntax; it has **not been compiled**, because that
needs Xcode. The 16 core tests passed with Swift 5.8 on Linux, through a small custom runner. The simulator tests
in `apps/ios/Tests` and the CI workflow have not been run. V0.1 is complete once the project
builds, those tests pass, and the acceptance test in the README passes on an iPad.

## Known limitations

- iPad only; no app icon yet.
- Tabs for Setlists, Practice and AI Studio appear when those features work.
- Password-protected PDFs are refused with an explanation.

## Next

- **V0.2 Reader engine:** thumbnails, full-screen mode, search, sorting, favourites, collections,
  metadata editing, large-PDF performance. (Per-page ink and its persistence came early, in V0.1,
  because the acceptance test depends on them.)
- **V0.3 Performance:** setlists, Bluetooth pedals, metronome, practice tools.
- **V0.4 Cloud** · **V0.5 AI music** · **V0.6 Collaboration** · **V1.0 Release**
