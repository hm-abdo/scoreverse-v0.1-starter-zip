# Status and roadmap

**Implemented** = the code exists. **Tested** = the test was run and passed.

Core tests run on Linux and on a Mac. Simulator and UI tests run on GitHub's Mac, on an iPad and an
iPhone simulator; results are on the repository's Actions page.

| Version | Implemented | Tested |
|---|---|---|
| **V0.1** import, reader, per-page ink, settings | Yes | Core and simulator tests passed. README acceptance test on a real iPad: not done |
| **V0.2** SQLite library, search, collections, details, thumbnails, bookmarks, full screen, iPhone layout | Yes | Core tests passed. UI tests passed on both |
| **V0.3** setlists, page-turn pedals, metronome, tuner | Yes | Core and UI tests passed on both |
| **V0.4** songs: ChordPro editor, tap-to-place chords, transposition, diagrams, import, PDF | Yes | Core tests passed. UI test passed on iPhone; on iPad up to the chord picker, corrected test not run yet |
| **V0.5** recorder, audio and video player, speed, A-B loop, notes, automatic page turns, practice history | Yes | Core, simulator and UI tests passed on both. Recording itself: not tested, needs a microphone |
| **V0.6** scanner: camera or photos, corner correction, shadow removal, save as PDF | Yes | Core and UI tests passed on both. Of the PDF test, the check that an unreadable photo is refused is corrected but not run yet. Camera: not tested |
| **V0.7** backup and restore in one file | Yes | Core tests passed. Compiled on the Mac; UI tests not run yet |
| **V0.7** accounts and sync | No: needs a choice of online service | – |

## Only a real device can confirm

- Apple Pencil: feel, pressure, and drawing while a finger scrolls.
- Bluetooth pedals. UI tests press the arrow keys and space on a simulated keyboard. The simulator does
  not deliver Page Up and Page Down, so try those with a real pedal.
- Metronome sound, and the tuner with a microphone. Their timing and accuracy are tested with generated audio.
- The document camera, and how well real, creased or curved paper is cleaned.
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
- A scan is lost if the app closes before it is saved, and pages cannot be added to a saved score.
- The scanner makes a picture of the page. It does not read the notes.
- Restoring adds what is missing and never changes or removes anything. Settings are not in a backup.
- Backups are not encrypted: anyone with the file can read it.
- Only one score can be open at a time.
- Songs import from ChordPro and plain text only, not from PDF or Word.
- An AI Studio tab appears when that feature works.

## Next

V0.7 accounts and sync, once an online service is chosen. The full roadmap is in [PLAN.md](PLAN.md).
