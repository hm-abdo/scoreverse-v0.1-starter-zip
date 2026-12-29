# Status and roadmap

**Implemented** = the code exists. **Tested** = the test was run and passed.

Core tests run on Linux and on a Mac. Simulator and UI tests run on GitHub's Mac, on an iPad and an
iPhone simulator; results are on the repository's Actions page.

| Version | Implemented | Tested |
|---|---|---|
| **V0.1** import, reader, per-page ink, settings | Yes | Core and simulator tests passed. README acceptance test on a real iPad: not done |
| **V0.2** SQLite library, search, collections, details, thumbnails, bookmarks, full screen, iPhone layout | Yes | Core tests passed. UI tests passed on both |
| **V0.3** setlists, page-turn pedals, metronome, tuner | Yes | Core and UI tests passed on both |
| **V0.4** songs: ChordPro editor, tap-to-place chords, transposition, diagrams, import, PDF | Yes | Core, simulator and UI tests passed on both |
| **V0.5** recorder, audio and video player, speed, A-B loop, notes, automatic page turns, practice history | Yes | Core, simulator and UI tests passed on both. Recording itself: not tested, needs a microphone |
| **V0.6** scanner: camera or photos, corner correction, shadow removal, save as PDF | Yes | Core and UI tests passed on both. Camera: not tested |
| **V0.7** backup and restore in one file | Yes | Core and simulator tests passed on both. The screens for choosing a file are Apple’s and were not tested |
| **V0.7.1** songs that scroll by themselves, several scores in tabs, cleaner scan edges | Yes | Core and UI tests passed on both |
| **V0.10** hands-free page turns by moving the head | Yes | Core and UI tests passed on both with a simulated head. Camera and real playing: not tested |
| **V0.11** pedals and head movements in songs, app icon | Yes | Core and UI tests passed on both |
| **V0.8** web version in one file: iPad backups, PDFs, setlists, songs with chords | Yes | Rules compared with the iPad app's own output: passed. Browser tests passed in Chromium, Firefox and Safari's engine. A backup from a real iPad: not tried |
| **V0.12** Pencil notes in the web version, through pictures in the backup | Yes | Core, simulator (with PencilKit ink) and web tests passed. Ink from a real Pencil: not tried |
| **V0.13** web version saves backups, which move music from a computer to the iPad | Yes | Core, simulator, UI and web tests passed; the iPad app's restore code accepts them. On a real iPad: not tried |
| Accounts and sync | No: needs a choice of online service | – |

## Only a real device can confirm

- Apple Pencil: feel, pressure, and drawing while a finger scrolls.
- Bluetooth pedals. UI tests press the arrow keys and space on a simulated keyboard. The simulator does
  not deliver Page Up and Page Down, so try those with a real pedal.
- Metronome sound, and the tuner with a microphone. Their timing and accuracy are tested with generated audio.
- The document camera, and how well real, creased or curved paper is cleaned.
- Recording: sound quality, recording while the metronome runs, and an interruption by a phone call.
- Hands-free: the camera, light, glasses, and how often a page turns by mistake while really playing. The goal
  is less than one false turn in 30 minutes; so far only simulated swaying has been tried.
- Large PDFs: speed and memory.
- Songs that scroll: one of the last two iPhone test runs failed although the song reached its end. In its
  recording the picture froze for some seconds just before the end, probably because the simulator stalled.
  Watch for a pause near the end of a song.

## Known limitations

- Password-protected PDFs are refused with an explanation.
- The metronome and tuner stop when the app is in the background.
- Tuner instruments are a fixed list; own tunings cannot be saved yet.
- Setlists cannot be shared yet.
- Drawing on a song needs its PDF copy; later changes to the song do not update that copy.
- Songs scroll at an even speed over the length you set. They do not listen to the music. Recordings and
  learned page turns belong to scores.
- Recordings are uncompressed, about 5 MB per minute, so that one cut off by a crash stays readable.
- Recording and playing stop when the app is in the background.
- The A-B loop jumps back within about a twentieth of a second, not exactly on the sample.
- Practice history counts the time a score is open, whether or not anyone plays.
- A scan is lost if the app closes before it is saved, and pages cannot be added to a saved score.
- The scanner makes a picture of the page. It does not read the notes.
- Restoring adds what is missing and never changes or removes anything. Settings are not in a backup.
- Backups are not encrypted: anyone with the file can read it.
- Tabs show one score at a time, not two side by side. Switching tabs stops a recording.
- Songs import from ChordPro and plain text only, not from PDF or Word.
- Hands-free knows head tilts and turns, not winks.
- An AI Studio tab appears when that feature works.
- The web version shows Pencil notes but cannot change them. They need a backup made with V0.12 or later, and
  always follow the backup opened last.
- The web version does not play recordings or scan, and its backups contain no recordings.
- Moving music by backup only adds: a title or song changed on one side is not changed on the other. Opening a newer backup adds
  new items and updates Pencil notes, but does not change anything else already there.
- Firefox itself can crash if the web version is reloaded in the instant its library appears. Saved music stays.
- Clearing the browser's data also deletes the music kept there.

## Next

A first try on a real iPad. Accounts, sync and note recognition wait until an online service is chosen. V0.10
was built before V0.9 because it needs no online service. The full roadmap is in [PLAN.md](PLAN.md).
