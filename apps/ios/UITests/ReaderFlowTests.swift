import XCTest

/// Walks through the app like a user, and keeps a screenshot of each screen.
@MainActor
final class ReaderFlowTests: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() async throws {
        continueAfterFailure = false
        app.launchArguments = ["-demoLibrary", "-resetDemoLibrary"]
        app.launch()
    }

    private func capture(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func tap(_ element: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(element.waitForExistence(timeout: 20), "\(element) not found", file: file, line: line)
        // Buttons are disabled while the app is busy, and a tap would then do nothing.
        let enabled = expectation(for: NSPredicate(format: "enabled == true"), evaluatedWith: element)
        XCTAssertEqual(XCTWaiter.wait(for: [enabled], timeout: 20), .completed, "\(element) disabled", file: file, line: line)
        element.tap()
    }

    private func button(containing text: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
    }

    private func waitForPage(_ text: String, file: StaticString = #filePath, line: UInt = #line) {
        // Test machines are sometimes several times slower than usual.
        guard !button(containing: text).waitForExistence(timeout: 60) else { return }
        // Say what was there instead, so that a failure explains itself.
        let shown = ["pageIndicator", "handsFreeBadge"].map { app.buttons[$0].firstMatch }.filter(\.exists)
            .map { "\($0.label) \($0.value as? String ?? "")" }
        XCTFail("\(text) did not appear; shown: \(shown)", file: file, line: line)
    }

    /// The list needs a moment to update, so an immediate check would be unreliable.
    private func waitUntilGone(_ text: String, file: StaticString = #filePath, line: UInt = #line) {
        let gone = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: button(containing: text))
        XCTAssertEqual(XCTWaiter.wait(for: [gone], timeout: 20), .completed, "\(text) still shown", file: file, line: line)
    }

    func testInkBookmarksAndPagesSurviveRelaunch() {
        XCTAssertTrue(button(containing: "Prelude in C").waitForExistence(timeout: 20))
        capture("01-library")
        tap(button(containing: "Prelude in C"))
        waitForPage("page 1 of 3")
        capture("02-reader")

        tap(app.buttons["Annotate"])
        let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.35))
        start.press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.6, dy: 0.45)))
        capture("03-ink")
        tap(app.buttons["Stop annotating"])

        tap(app.buttons["Next page"])
        waitForPage("page 2 of 3")
        tap(app.buttons["More"])
        tap(app.buttons["Bookmark this page"])
        tap(app.alerts.buttons["Save"])

        app.terminate()
        app.launchArguments = ["-demoLibrary"]
        app.launch()
        tap(button(containing: "Prelude in C"))
        waitForPage("page 1 of 3")
        capture("04-ink-after-relaunch")

        tap(app.buttons["More"])
        tap(app.buttons["All pages"])
        XCTAssertTrue(app.buttons["Page 1, annotated"].waitForExistence(timeout: 20))
        XCTAssertTrue(app.buttons["Page 2, bookmarked"].exists)
        capture("05-pages")
        tap(app.buttons["Page 3"])
        waitForPage("page 3 of 3")

        tap(app.buttons["More"])
        tap(app.buttons["Full screen"])
        XCTAssertTrue(app.buttons["Exit full screen"].waitForExistence(timeout: 20))
        capture("06-full-screen")
        tap(app.buttons["Exit full screen"])
        waitForPage("page 3 of 3")
    }

    func testSearchDetailsAndCollections() {
        tap(app.buttons["New collection"])
        let name = app.alerts.textFields.firstMatch
        tap(name)
        name.typeText("Recital")
        tap(app.alerts.buttons["Save"])
        XCTAssertTrue(app.buttons["Recital"].waitForExistence(timeout: 20))

        button(containing: "Prelude in C").press(forDuration: 1.2)
        tap(app.buttons["Edit details"])
        XCTAssertTrue(app.textFields["Title"].waitForExistence(timeout: 20))
        capture("07-details")
        app.swipeUp()
        tap(app.switches["Recital"].switches.firstMatch)
        tap(app.buttons["Save"])

        tap(app.buttons["Recital"])
        XCTAssertTrue(button(containing: "Prelude in C").waitForExistence(timeout: 20))
        waitUntilGone("Après un rêve")
        tap(app.buttons["All"])

        let search = app.searchFields.firstMatch
        // iPad shows a search button that opens the field; iPhone shows the field itself.
        if !search.waitForExistence(timeout: 3) { tap(app.navigationBars.buttons["Search"]) }
        tap(search)
        search.typeText("faure")
        XCTAssertTrue(button(containing: "Après un rêve").waitForExistence(timeout: 20))
        waitUntilGone("Prelude in C")
        capture("08-search")
    }

    func testSetlistPlaysThroughWithKeyboard() {
        openTab("Setlists")
        tap(app.navigationBars.buttons["New setlist"])
        let name = app.alerts.textFields.firstMatch
        tap(name)
        name.typeText("Concert")
        tap(app.alerts.buttons["Save"])
        tap(button(containing: "Concert"))
        tap(app.buttons["Add scores"].firstMatch)
        tap(button(containing: "Prelude in C"))
        tap(button(containing: "Après un rêve"))
        capture("09-add-scores")
        tap(app.buttons["Add 2"])
        XCTAssertTrue(app.buttons["Start"].waitForExistence(timeout: 20))
        capture("10-setlist")

        tap(app.buttons["Start"])
        waitForPage("Prelude in C, page 1 of 3")
        // A pedal is a keyboard to the iPad, so key presses stand in for one.
        app.typeKey(.rightArrow, modifierFlags: [])
        waitForPage("Prelude in C, page 2 of 3")
        app.typeKey(" ", modifierFlags: [])
        waitForPage("Prelude in C, page 3 of 3")
        app.typeKey(.rightArrow, modifierFlags: [])
        waitForPage("Après un rêve, page 1 of 12")
        capture("11-next-score")
        app.typeKey(.leftArrow, modifierFlags: [])
        waitForPage("Prelude in C, page 3 of 3")
    }

    func testPracticeTools() {
        openTab("Practice")
        tap(app.buttons["Start metronome"])
        XCTAssertTrue(app.buttons["Stop metronome"].waitForExistence(timeout: 20))
        capture("12-metronome")
        tap(app.buttons["Stop metronome"])
        tap(app.buttons["Tuner"])
        XCTAssertTrue(app.buttons["Start tuner"].waitForExistence(timeout: 20))
        capture("13-tuner")
        openTab("Settings")
        tap(app.buttons["Page-turn pedal"])
        capture("14-pedal")
    }

    func testSongChordsAndPrinting() {
        openTab("Songs")
        tap(button(containing: "Amazing Grace"))
        XCTAssertTrue(app.descendants(matching: .any)["Key G, Original"].firstMatch.waitForExistence(timeout: 20))
        capture("15-song")
        tap(app.buttons["Raise key"])
        tap(app.buttons["Raise key"])
        XCTAssertTrue(app.descendants(matching: .any)["Key A, +2"].firstMatch.waitForExistence(timeout: 20))
        capture("16-transposed")

        tap(app.buttons["Chord diagrams"])
        XCTAssertTrue(app.navigationBars["Chords"].waitForExistence(timeout: 20))
        capture("17-diagrams")
        tap(app.buttons["Done"])
        // The song cannot be tapped reliably while the chord window is still closing.
        let closed = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: app.navigationBars["Chords"])
        XCTAssertEqual(XCTWaiter.wait(for: [closed], timeout: 20), .completed, "Chord window did not close")

        tap(app.buttons["Edit song"])
        tap(app.buttons["Chords"])
        tap(app.buttons["wretch"])
        tap(app.buttons["Root E"])
        // On iPad the chord types start below the visible part of the window.
        if !app.buttons["m7"].waitForExistence(timeout: 3) { app.swipeUp() }
        tap(app.buttons["m7"])
        capture("18-chord-picker")
        tap(app.buttons["Save"])
        XCTAssertTrue(app.buttons["wretch, Em7 chord"].waitForExistence(timeout: 20))
        capture("19-chord-editor")
        tap(app.buttons["Done"])

        tap(app.buttons["Share"])
        tap(app.buttons["Add PDF to library"])
        tap(app.alerts.buttons["OK"])
        openTab("Library")
        tap(button(containing: "Amazing Grace, 1 page"))
        waitForPage("Amazing Grace, page 1 of 1")
        capture("20-song-as-score")
    }

    func testSongScrollsByItself() {
        openTab("Songs")
        tap(button(containing: "Long Road"))
        let lastLine = app.descendants(matching: .any)["Home at last"].firstMatch
        XCTAssertTrue(app.buttons["Start scrolling"].waitForExistence(timeout: 20))
        XCTAssertFalse(lastLine.exists && lastLine.isHittable, "The song must be longer than the screen")
        capture("31-song-before-scrolling")

        // A pedal moves by one screen and back.
        let firstVerse = app.descendants(matching: .any)["Verse 1"].firstMatch
        XCTAssertTrue(firstVerse.isHittable)
        app.typeKey(.rightArrow, modifierFlags: [])
        let gone = expectation(for: NSPredicate(format: "hittable == false"), evaluatedWith: firstVerse)
        XCTAssertEqual(XCTWaiter.wait(for: [gone], timeout: 20), .completed, "The pedal did not move the song")
        app.typeKey(.leftArrow, modifierFlags: [])
        let back = expectation(for: NSPredicate(format: "hittable == true"), evaluatedWith: firstVerse)
        XCTAssertEqual(XCTWaiter.wait(for: [back], timeout: 20), .completed, "The pedal did not move the song back")

        tap(app.buttons["Start scrolling"])
        XCTAssertTrue(app.buttons["Stop scrolling"].waitForExistence(timeout: 20))
        // Nobody touches the screen: the last line arrives, and then the scrolling stops.
        let arrived = expectation(for: NSPredicate(format: "exists == true AND hittable == true"), evaluatedWith: lastLine)
        XCTAssertEqual(XCTWaiter.wait(for: [arrived], timeout: 90), .completed, "The last line did not arrive")
        XCTAssertTrue(app.buttons["Start scrolling"].waitForExistence(timeout: 60), "The scrolling did not stop")
        capture("32-song-after-scrolling")
    }

    func testScoresInTabs() {
        tap(button(containing: "Prelude in C"))
        waitForPage("Prelude in C, page 1 of 3")
        tap(app.buttons["Next page"])
        waitForPage("Prelude in C, page 2 of 3")
        tap(app.buttons["More"])
        tap(app.buttons["Open another score"])
        XCTAssertTrue(app.navigationBars["Open score"].waitForExistence(timeout: 20))
        capture("33-choose-score")
        tap(app.navigationBars["Open score"].buttons["Cancel"])
        let closed = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: app.navigationBars["Open score"])
        XCTAssertEqual(XCTWaiter.wait(for: [closed], timeout: 20), .completed)
        tap(app.buttons["More"])
        tap(app.buttons["Open another score"])
        XCTAssertTrue(app.navigationBars["Open score"].waitForExistence(timeout: 20))
        tap(app.collectionViews.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Après un rêve")).firstMatch)
        waitForPage("Après un rêve, page 1 of 12")
        capture("34-tabs")

        // Each tab keeps its own page.
        tap(app.buttons["Tab Prelude in C"])
        waitForPage("Prelude in C, page 2 of 3")

        // The tabs are still there after the app was closed.
        app.terminate()
        app.launchArguments = ["-demoLibrary"]
        app.launch()
        tap(button(containing: "Prelude in C"))
        waitForPage("Prelude in C, page 2 of 3")
        tap(app.buttons["Close Prelude in C"])
        waitForPage("Après un rêve, page 1 of 12")
        XCTAssertFalse(app.buttons["Tab Après un rêve"].exists, "One score needs no tabs")
    }

    func testHeadMovementsTurnPages() {
        app.terminate()
        // The simulator has no camera, so a pretend head tilts every four seconds.
        app.launchArguments = ["-demoLibrary", "-resetDemoLibrary", "-demoHandsFree"]
        app.launch()
        openTab("Settings")
        tap(app.buttons["Hands-free page turns"])
        XCTAssertTrue(app.buttons["Set up"].waitForExistence(timeout: 20))
        capture("35-hands-free-settings")

        openTab("Library")
        tap(button(containing: "Prelude in C"))
        waitForPage("page 1 of 3")
        // The first time, the app learns the movement.
        tap(app.buttons["More"])
        tap(app.buttons["Turn pages with your head"])
        XCTAssertTrue(app.navigationBars["Hands-free setup"].waitForExistence(timeout: 20))
        capture("36-hands-free-setup")
        XCTAssertTrue(app.staticTexts["Ready"].waitForExistence(timeout: 30), "The movement was not learned")
        capture("37-hands-free-ready")
        tap(app.buttons["Done"])

        // Nobody touches the screen: the head turns the pages.
        waitForPage("page 3 of 3")
        capture("38-hands-free")
        tap(app.buttons["Pause hands-free"])
        XCTAssertTrue(app.buttons["Resume hands-free"].waitForExistence(timeout: 20))
        // Touch still works while paused, and the page then stays where it is.
        tap(app.buttons["Previous page"])
        waitForPage("page 2 of 3")
        XCTAssertFalse(button(containing: "page 3 of 3").waitForExistence(timeout: 9), "A page turned while paused")
    }

    func testPlayingAlongTurnsPages() {
        tap(button(containing: "Prelude in C"))
        waitForPage("page 1 of 3")
        tap(app.buttons["More"])
        tap(app.buttons["Record and play along"])
        XCTAssertTrue(app.buttons["Record"].waitForExistence(timeout: 20))
        capture("21-player")
        tap(app.buttons["Play"])
        // Nobody touches the screen: the recording turns the pages.
        waitForPage("page 3 of 3")
        tap(app.buttons["Loop from here"])
        capture("22-playing")
        tap(app.buttons["Pause"])

        tap(app.buttons["Notes"])
        let field = app.textFields.firstMatch
        tap(field)
        field.typeText("Breathe here")
        tap(app.buttons["Add"])
        XCTAssertTrue(button(containing: "Breathe here").waitForExistence(timeout: 20))
        capture("23-notes")
    }

    func testPracticeHistory() {
        openTab("Practice")
        tap(app.buttons["History"])
        let streak = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Days in a row'"))
        XCTAssertTrue(streak.firstMatch.waitForExistence(timeout: 20))
        capture("24-history")
    }

    func testScanBecomesScore() {
        app.terminate()
        app.launchArguments = ["-demoLibrary", "-resetDemoLibrary", "-demoScan"]
        app.launch()
        tap(app.buttons["Add score"])
        tap(app.buttons["Scan paper"])
        tap(app.buttons["Scanned page 1"])
        XCTAssertTrue(app.buttons["Adjust corners"].waitForExistence(timeout: 20), "Page editor did not open")
        capture("25-scan-result")
        tap(app.buttons["Adjust corners"])
        XCTAssertTrue(app.buttons["Show result"].waitForExistence(timeout: 20), "Corner editor did not open")
        capture("26-scan-corners")
        tap(app.buttons["Done"])
        let title = app.textFields["Title"]
        tap(title)
        title.typeText("Old waltz")
        capture("27-scan-pages")
        tap(app.buttons["Save"])
        tap(button(containing: "Old waltz, 1 page"))
        waitForPage("Old waltz, page 1 of 1")
        capture("28-scan-as-score")
    }

    func testBackupScreen() {
        openTab("Settings")
        tap(app.buttons["Backup"])
        XCTAssertTrue(app.buttons["Restore from backup"].waitForExistence(timeout: 20))
        capture("29-backup")
        tap(app.buttons["Create backup"])
        // Next comes the system's own screen for choosing a place; only an error would show an alert.
        XCTAssertFalse(app.alerts.firstMatch.waitForExistence(timeout: 8))
        capture("30-backup-destination")
    }

    /// Tabs are at the top on iPad and at the bottom on iPhone.
    private func openTab(_ name: String) {
        tap(app.buttons[name].firstMatch)
    }
}
