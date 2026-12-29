# SCOREVERSE

*Your Music. Your Scores. Your Performance. One Intelligent Space.*

An independent, offline-first sheet-music app for iPad and iPhone: PDF scores with Apple Pencil
notes, setlists, page-turn pedals, songs with chords, recording and playing along, a paper scanner,
metronome, tuner and backup.

See [documentation/STATUS.md](documentation/STATUS.md) for what is implemented, tested
and planned, [documentation/ARCHITECTURE.md](documentation/ARCHITECTURE.md) for how it is built, and
[documentation/PLAN.md](documentation/PLAN.md) for the road to V1.0.

**On a computer, without a Mac:** the [web version](apps/web/README.md) opens a backup from the iPad app, or
your own PDFs and songs, in a browser.

## Run it (first time)

You need a Mac with a current version of Xcode, Apple's free app for building iPad apps.

1. Install **Xcode** from the Mac App Store and open it once. If it offers extra
   components, install the **iOS** one: it contains the iPad simulator.
2. Install **Homebrew**, a tool that installs developer tools, from <https://brew.sh>.
3. Open the **Terminal** app and install XcodeGen, which creates the Xcode project
   file from `project.yml`:

   ```bash
   brew install xcodegen
   ```

4. Download the project and open it in Xcode:

   ```bash
   git clone https://github.com/hm-abdo/scoreverse-v0.1-starter-zip.git
   cd scoreverse-v0.1-starter-zip/apps/ios
   xcodegen generate
   open SCOREVERSE.xcodeproj
   ```

5. At the top of the Xcode window, choose the **SCOREVERSE** scheme and any **iPad** simulator.
6. Press **⌘R** to run the app, or **⌘U** to run the simulator tests.

Run `xcodegen generate` again whenever source files are added, moved or removed.

**On a real iPad:** connect it, choose the *SCOREVERSE* target → *Signing & Capabilities*,
tick *Automatically manage signing* and pick your Apple ID as the team. A free Apple ID is
enough; the app then runs for 7 days, and pressing ⌘R again renews it. Deleting the app deletes your scores. If Xcode says the
bundle identifier is taken, change `com.scoreverse.ios` in `project.yml` to one of your own
and generate again.

**A PDF in the simulator:** drag a PDF from the Mac onto the simulator window and save it to
*On My iPad*. It then appears in the app's import window.

## On an iPad from Windows, without a Mac

Not tried yet by the project. It uses [Sideloadly](https://sideloadly.io), a free tool that is not made by Apple
and asks for an Apple ID; a second, free Apple ID made for this purpose is safer.

1. Install iTunes and iCloud from Apple's website, not from the Microsoft Store, then Sideloadly.
2. On GitHub, open **Actions** → **iOS** → newest green run, and download **SCOREVERSE-app**. Unzip it.
3. Connect the iPad, tap **Trust**, drag `SCOREVERSE-unsigned.ipa` into Sideloadly and click **Start**.
4. On the iPad, turn on **Settings → Privacy & Security → Developer Mode**, and trust the Apple ID in
   **Settings → General → VPN & Device Management**.

The app runs for 7 days. Repeat step 3 with the same Apple ID, without deleting the app, to renew it.

## Core tests only

```bash
swift test --package-path apps/ios/Core
```

## V0.1 acceptance test

1. Launch SCOREVERSE on an iPad or iPad simulator.
2. Tap **+** and choose a PDF with several pages.
3. Check that it appears in the library with the right page count.
4. Open it.
5. Scroll, and use the arrows at the top; the page number should follow.
6. Tap the pencil and draw on pages 1 and 2. Zoom: the ink should stay in place on the music.
7. Tap the pencil again to stop. There is no Save button; saving is automatic.
8. Close the app completely (swipe it away in the app switcher).
9. Reopen the app and the score.
10. Check that the ink on both pages is still there and in the same place.

Also worth checking on a real iPad: with **Settings → Draw with finger** off, Apple Pencil
draws while a finger scrolls; undo works from the pen palette; rotating keeps ink aligned.
