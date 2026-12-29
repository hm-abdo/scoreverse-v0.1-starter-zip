# Expansion plan: V0.2 to V1.0

Covers the seven new modules and how they join the V0.1 app. Everything here is **planned**,
not implemented; [STATUS.md](STATUS.md) records what exists.

Contents: [1 Architecture](#1-architecture) · [2 Dependencies](#2-module-dependencies) ·
[3 Database](#3-database-changes) · [4 API](#4-api-changes) · [5 Build order](#5-implementation-plan) ·
[6 Tests](#6-testing-and-acceptance-criteria) · [7 Limits](#7-technical-limits-that-shape-the-product) ·
[8 Decisions](#8-decisions-needed-from-the-owner)

## 1. Architecture

```mermaid
flowchart TB
  subgraph ios["iPad and iPhone app"]
    UI["Feature screens (SwiftUI)<br/>Library · Reader · Lyrics & Chords · Tools · Scanner · Workspace · Settings"]
    APP["Application services<br/>library · annotations · playback · page turning · sync · entitlements"]
    CORE["ScoreverseCore (Foundation only)<br/>chords · song format · timing maps · pitch detection · sync rules"]
    LOCAL[("On the device<br/>SQLite index + files")]
    APPLE["Apple frameworks<br/>PDFKit · PencilKit · AVFoundation · Vision/VisionKit · ARKit · StoreKit"]
    UI --> APP --> CORE
    APP --> LOCAL
    APP --> APPLE
  end
  WEB["Web app"]
  subgraph server["Backend"]
    API["FastAPI /v1"]
    WORKER["Workers: recognition, exports"]
    PG[("PostgreSQL")]
    S3[("Object storage")]
    API --> PG
    API --> S3
    API --> WORKER
    WORKER --> S3
  end
  APP <-->|"sync when online"| API
  WEB <--> API
  APPSTORE["App Store server"] --> API
```

Rules carried over from V0.1: the device works fully without the server; screens never touch files
directly; anything that can be plain Swift goes in `ScoreverseCore`, where it is tested without a
simulator; imported PDFs are never modified.

### Three shared pieces, to avoid building things twice

| Shared piece | Used by | Idea |
|---|---|---|
| **Timing map** | Audio, video and lyrics sync, automatic page turning, A-B loops, section markers | A list of "at this time, be at this place in the score". Built once, used everywhere. |
| **Page-turn commands** | Touch, pedals, keyboard, face gestures, automatic scroll | Every input produces the same commands (`next`, `previous`, `pause`…). The reader does not know which device sent them, so pausing hands-free control never affects touch. |
| **Entitlements** | Every premium feature | Screens ask "is `omr.advanced` available?", never "did the user buy X?". A new premium feature is one new key. |

### Interfaces between modules

```swift
protocol PageTurnSource {
    var commands: AsyncStream<ReaderCommand> { get }   // next, previous, scroll, pause…
    func start() async throws
    func stop()
}
protocol ScoreRecognizer {                             // replaceable recognition engine
    func recognize(pages: [URL]) async throws -> RecognitionResult  // MusicXML + confidence per symbol
}
protocol EntitlementChecking {
    func isAvailable(_ feature: FeatureKey) -> Bool
}
protocol SyncTransport {
    func pull(since cursor: String?) async throws -> ChangePage
    func push(_ changes: [Change]) async throws -> [ChangeResult]
}
```

### New folders (created with their first code)

```text
apps/ios/Features/   LyricsChords/ MusicTools/ Setlists/ Scanner/ PageTurning/ Workspace/ Premium/
apps/ios/Core/       Chords/ SongFormat/ Timing/ Audio/ Sync/
apps/web/            web client
backend/  ai-engine/ API and recognition workers
```

## 2. Module dependencies

An arrow means "needs".

```mermaid
flowchart LR
  LIB["Library index (SQLite)"]
  READ["Reader V0.1"] --> LIB
  SET["Setlists"] --> LIB
  TURN["Page-turn commands"] --> READ
  PEDAL["Pedals"] --> TURN
  FACE["Face gestures"] --> TURN
  METRO["Metronome · Tuner"]
  LYR["Lyrics & Chords"] --> LIB
  REC["Recorder · Player"] --> LIB
  TIME["Timing map"] --> REC
  TIME --> READ
  LYR -. "follow along" .-> TIME
  AUTO["Automatic page turning"] --> TIME
  AUTO --> TURN
  WORK["Workspace"] --> READ
  WORK --> REC
  SCAN["Scanner (capture)"] --> LIB
  OMR["Recognition"] --> SCAN
  OMR --> BACK
  BACK["Backend + accounts"]
  SYNC["Sync"] --> BACK
  SYNC --> LIB
  WEB["Web app"] --> SYNC
  PREM["Entitlements"] -. "gates" .-> OMR
  PREM --> BACK
```

- The **library index** blocks the most work, so it comes first.
- **Metronome and tuner** depend on nothing and carry little risk.
- **Recognition, sync and web** all wait for the backend.

## 3. Database changes

### On the device

V0.1 keeps one JSON list. Setlists, tags, recordings and sync need relations and partial updates, so
V0.2 moves the *index* to SQLite. PDFs, ink and audio remain ordinary files.

Migration: on first launch of V0.2, import `score-library.json` in one transaction, check that the
score count matches, then keep the JSON as a backup. Ink files keep their present location and format.

| Table | Main columns | From |
|---|---|---|
| `scores` | id, title, composer, arranger, instrument, musical_key, difficulty, page_count, file_name, is_favorite, date_added, last_opened | V0.2 |
| `collections`, `collection_scores` | name; score | V0.2 |
| `bookmarks` | score, page, label | V0.2 |
| `setlists`, `setlist_items` | name, notes; score, position (songs join as PDF copies) | V0.3 |
| `songs` | body (ChordPro text, which holds title, artist, key and capo), transpose | V0.4 |
| `media` | score, kind (recording, audio, video), title, file_extension | V0.5 |
| `media_notes` | media, time, text | V0.5 |
| `timing_points` | media, time, page_index | V0.5 |
| `practice_sessions` | score, started_at, seconds | V0.5 |

Added to every synced table in V0.7: `revision`, `updated_at`, `deleted_at`, `dirty`. Deletions are
kept as markers, otherwise a deleted score would return from another device.

### On the server (PostgreSQL)

The master prompt's entities stay. Changes:

| Change | Reason |
|---|---|
| Every user-owned table gets `owner_id`, `revision`, `deleted_at` | Access checks, sync, deletion |
| Add `songs`, `bookmarks`, `media`, `timing_maps`, `practice_sessions` | New modules |
| Add `file_versions` (score, hash, storage key, created_at) | Version history and recovery |
| Add `changes` (sequence, owner, entity, id, revision) | One ordered feed behind `GET /sync/changes` |
| Replace `subscriptions` with `purchases` and `entitlements` | A lifetime purchase is not a subscription |
| Add `usage_counters` (user, feature, period, used, allowance) | Caps features that cost money on every use |

Ink is stored per score **and page**, with two parts: the original PencilKit data and a picture of it.
See [section 7](#7-technical-limits-that-shape-the-product).

## 4. API changes

Existing `/v1` endpoints stay. Additions:

| Endpoint | Purpose |
|---|---|
| `POST /v1/auth/apple`, `POST /v1/auth/refresh`, `POST /v1/auth/logout` | Replace `POST /v1/auth/login`: Sign in with Apple, so no passwords to store |
| `GET /v1/devices`, `DELETE /v1/devices/{id}` | Device list and remote sign-out |
| `GET /v1/me/export`, `DELETE /v1/me` | Data export and account deletion |
| `GET /v1/sync/changes?cursor=` · `POST /v1/sync/changes` | Pull and push. A push names the revision it was based on; a mismatch returns the conflict |
| `POST /v1/files/uploads` | Temporary direct-upload link, so large files bypass the API |
| `PUT` / `GET /v1/scores/{id}/pages/{page}/annotation` | Replace the general annotations endpoint: ink is per page |
| `GET /v1/scores/{id}/versions` · `POST …/versions/{v}/restore` | Version history |
| `/v1/songs`, `/v1/setlists`, `/v1/media` | Create, read, update, delete |
| `POST /v1/ai/omr` → `GET /v1/jobs/{id}` | Recognition is a job; the client checks progress |
| `GET /v1/entitlements` · `POST /v1/purchases/verify` · `POST /v1/webhooks/app-store` | Purchases, restores, refunds |

Common rules: every query is limited to the owner; lists use cursors; retried writes carry an
`Idempotency-Key` so nothing is created twice; errors share one JSON shape; file links expire.

### When two devices change the same thing

| Data | Rule |
|---|---|
| Titles, favourites, settings | Merge field by field; the latest change to a field wins |
| Setlist order, song text | Keep both versions and ask |
| Ink on one page | Keep both and ask. Different pages never conflict |
| Deleted on one device, edited on the other | The edit wins; the item is restored |

## 5. Implementation plan

Each version ends with working software. The next does not start until its tests pass.

| Version | Contents | Asks the user for |
|---|---|---|
| **V0.1** | Finish: Mac build green and acceptance test passed on an iPad | – |
| **V0.2 Library and reader** | SQLite index and migration; metadata, search, favourites, collections; thumbnails, bookmarks, full screen; iPhone layout | – |
| **V0.3 Stage tools** | Setlists; page-turn commands and pedals; metronome; tuner | Microphone |
| **V0.4 Lyrics & Chords** | Song editor, chords above syllables, transposition, diagrams, ChordPro import/export, printable PDF | – |
| **V0.5 Practice workspace** | Recorder, player, speed, A-B loop; timing map; score with audio or video side by side; practice history; automatic page turning. *Moved to V0.7.1: several scores in tabs, songs that scroll* | Microphone |
| **V0.6 Scanner** | Camera capture, edge and perspective correction, clean-up, save as PDF. *No note recognition yet* | Camera |
| **V0.7 Backup** | Backup and restore in one file. V0.7.1: scores in tabs, songs that scroll | – |
| **Later: accounts and sync** | Backend, Sign in with Apple, sync, conflicts, versions | Account (optional) |
| **V0.8 Web** | Library, viewer, search, setlists, songs, from an iPad backup. *Built without accounts. V0.12: Pencil notes, read-only* | – |
| **V0.9 Recognition** | Recognition, correction editor, MusicXML and MIDI export, notation transposition | – |
| **V0.10 Hands-free** | Head gestures, calibration, emergency pause. *Built before V0.8. Winks: later, if players ask* | Camera |
| **V1.0 Release** | StoreKit purchase, restore, server checks; security and accessibility review; App Store | – |

Collaboration (groups, shared annotations) follows the web app, once sync has proven reliable.

Differences from the first roadmap, and why:

- **Lyrics & Chords, recorder and scanner come before the cloud.** They work offline, cost nothing to
  run, and make the free app useful sooner.
- **The scanner is split from recognition.** Clean PDFs from paper are dependable today; recognition is
  the riskiest part of the product and should not hold them back.
- **Face gestures come late.** Pedals solve the same problem more reliably for most players.

### First slice of V0.2

1. Add the SQLite index beside the JSON list, with migration tests using real V0.1 data.
2. Switch `ScoreLibraryStore` to it. The screens do not change.
3. Add metadata editing, search, sorting and favourites.
4. Add thumbnails and bookmarks to the reader.

## 6. Testing and acceptance criteria

Three levels: **core tests** (fast, no simulator), **simulator tests** (GitHub runs both on every push),
and a **device checklist** for what only hardware can show: Pencil, pedals, camera, microphone.

| Module | Accepted when |
|---|---|
| Library migration | A V0.1 library opens in V0.2 with every score and all ink; an interrupted migration can be repeated |
| Reader | A 500-page PDF opens and scrolls on the oldest supported iPad without running out of memory |
| Pedals | Next/previous work with two common pedal models; every action can be reassigned |
| Metronome | In generated audio, beats stay within 1 ms of their ideal time after 10 minutes at 40, 120 and 240 BPM |
| Tuner | Within ±2 cents on synthetic tones from 55 to 1760 Hz; shows nothing for silence or noise |
| Lyrics & Chords | Import then export of a ChordPro test set loses nothing; transposing up and back restores every chord; sharps or flats follow the key |
| Recorder / player | A recording survives a phone call and the app closing; A-B loop repeats without audible gaps; speed changes keep pitch |
| Timing map | The page shown is right at every marked point, including after seeking backwards |
| Scanner | A page photographed at an angle becomes a straight, readable PDF page |
| Sync | Two simulated devices making random offline edits end up identical with nothing silently lost; repeated and out-of-order messages are harmless |
| Security | Tests prove that one user cannot read, change or guess another user's files through any endpoint |
| Recognition | Accuracy is measured on a fixed set of scores and published in this repository. The release target is set after the first measurement, not before |
| Face gestures | Fewer than one false page turn per 30 minutes of filmed playing; pausing takes one tap; no image leaves the device |
| Premium | Buy, restore, refund and offline use all verified in Apple's test environment; free features work with no account |

## 7. Technical limits that shape the product

- **Lyrics are not transposed; chords are.** Moving a song from C to D changes the chords, and the
  words stay the same.
- **Apple provides no music recognition.** Vision and VisionKit find page edges and ordinary text, not
  notes. Recognition needs a separate model. Even good ones make mistakes on dense, handwritten or
  poorly scanned music, so the correction screen is an essential part, not an extra.
- **Recognition will start on the server.** Phone-sized models are a later goal. The offline promise
  therefore does not cover it at first.
- **A PDF cannot be transposed directly.** It must first be recognised and corrected.
- **PencilKit ink cannot be edited on the web.** Apple's format is private, so the web shows a picture
  of it. Editing the same ink in both places would need our own drawing engine.
- **Free drawing cannot follow lyrics that move.** Lyrics reflow when the font or key changes, so
  drawing is done on a PDF copy of the song.
- **Face tracking depends on the device.** ARKit reports whether it is supported; elsewhere the option
  is hidden. Camera images are processed on the device and never stored.
- **The simulator cannot test** Pencil pressure, pedals, face tracking or the document camera.
- **"Lifetime" covers features that run on the device.** Cloud storage and server recognition cost money
  on every use, so they need a stated allowance. The offer must say so before purchase.
- **Purchases must be checked in two places.** The server guards features that run on the server. The app
  relies on Apple's signed receipt on the device, so premium keeps working on stage without internet.

## 8. Decisions needed from the owner

None of these blocks V0.2.

| Decision | Needed before | Recommendation |
|---|---|---|
| Paid Apple Developer membership | Testing by other people; V0.7 sign-in | Join when V0.2 is ready for testers |
| Recognition engine: existing open-source or our own | V0.9 | Test existing engines first, and check each licence. Some use the AGPL, which can require publishing the code of the service around them |
| Where the backend is hosted, and the monthly budget | V0.7 | One small managed service at first |
| Monthly allowance for cloud recognition in Lifetime Premium | V1.0 | Set it from the measured cost per page in V0.9 |
