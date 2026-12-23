# Status and roadmap

**Implemented** = the code exists. **Tested** = the test was run and passed.

Core tests run on Linux and on a Mac. Simulator and UI tests run on GitHub's Mac, on an iPad and an
iPhone simulator; results are on the repository's Actions page.

| Version | Implemented | Tested |
|---|---|---|
| **V0.1** import, reader, per-page ink, settings | Yes | Core and simulator tests passed. README acceptance test on a real iPad: not done |
| **V0.2** SQLite library, search, collections, details, thumbnails, bookmarks, full screen, iPhone layout | Yes | Core tests passed. UI tests passed on both, except the iPad search step, whose corrected test has not run yet |
| **V0.3** setlists, page-turn pedals, metronome, tuner | Yes | Core tests passed. Screens: not compiled yet |

## Only a real device can confirm

- Apple Pencil: feel, pressure, and drawing while a finger scrolls.
- Bluetooth pedals. UI tests press the same keys on a simulated keyboard.
- Metronome sound, and the tuner with a microphone. Their timing and accuracy are tested with generated audio.
- Large PDFs: speed and memory.

## Known limitations

- No app icon yet. Password-protected PDFs are refused with an explanation.
- The metronome and tuner stop when the app is in the background.
- Tuner instruments are a fixed list; own tunings cannot be saved yet.
- Setlists cannot be shared yet.
- An AI Studio tab appears when that feature works.

## Next

V0.4 Lyrics & Chords. The full roadmap is in [PLAN.md](PLAN.md).
