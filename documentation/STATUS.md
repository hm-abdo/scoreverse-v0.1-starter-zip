# Status and roadmap

**Implemented** = the code exists. **Tested** = the test was run and passed.

Core tests run on Linux and on a Mac. Simulator and UI tests run on GitHub's Mac, on an iPad and an
iPhone simulator; results are on the repository's Actions page.

| Version | Implemented | Tested |
|---|---|---|
| **V0.1** import, reader, per-page ink, settings | Yes | Core and simulator tests passed. README acceptance test on a real iPad: not done |
| **V0.2** SQLite library, search, collections, details, thumbnails, bookmarks, full screen, iPhone layout | Yes | Core tests passed. UI tests passed on both |
| **V0.3** setlists, page-turn pedals, metronome, tuner | Yes | Core tests passed. Metronome and tuner screens passed on both. Setlist: the → key turns pages; the Page Down key failed in the simulator, cause not known yet |
| **V0.4** songs: ChordPro editor, tap-to-place chords, transposition, diagrams, import, PDF | Yes | Core tests passed. PDF printing and song screens passed up to the chord editor, which has not been tested yet |
| **V0.5** recorder, audio and video player, speed, A-B loop, notes, automatic page turns, practice history | Yes | Core tests passed. Screens: not compiled yet |

## Only a real device can confirm

- Apple Pencil: feel, pressure, and drawing while a finger scrolls.
- Bluetooth pedals. UI tests press the same keys on a simulated keyboard.
- Metronome sound, and the tuner with a microphone. Their timing and accuracy are tested with generated audio.
- Recording: sound quality, recording while the metronome runs, and an interruption by a phone call.
- Large PDFs: speed and memory.

## Known limitations

- No app icon yet. Password-protected PDFs are refused with an explanation.
- The metronome and tuner stop when the app is in the background.
- Tuner instruments are a fixed list; own tunings cannot be saved yet.
- Setlists cannot be shared yet.
- Drawing on a song needs its PDF copy; later changes to the song do not update that copy.
- Recordings and page turns belong to scores. Songs do not scroll with the music yet, but the PDF copy
  of a song can turn its pages.
- Recordings are uncompressed, about 5 MB per minute, so that one cut off by a crash stays readable.
- Recording and playing stop when the app is in the background.
- The A-B loop jumps back within about a twentieth of a second, not exactly on the sample.
- Practice history counts the time a score is open, whether or not anyone plays.
- Only one score can be open at a time.
- Songs import from ChordPro and plain text only, not from PDF or Word.
- An AI Studio tab appears when that feature works.

## Next

V0.6 Scanner. The full roadmap is in [PLAN.md](PLAN.md).
