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
        XCTAssertTrue(element.waitForExistence(timeout: 10), "\(element) not found", file: file, line: line)
        element.tap()
    }

    private func button(containing text: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
    }

    private func waitForPage(_ text: String, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(button(containing: text).waitForExistence(timeout: 10), text, file: file, line: line)
    }

    /// The list needs a moment to update, so an immediate check would be unreliable.
    private func waitUntilGone(_ text: String, file: StaticString = #filePath, line: UInt = #line) {
        let gone = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: button(containing: text))
        XCTAssertEqual(XCTWaiter.wait(for: [gone], timeout: 10), .completed, "\(text) still shown", file: file, line: line)
    }

    func testInkBookmarksAndPagesSurviveRelaunch() {
        XCTAssertTrue(button(containing: "Prelude in C").waitForExistence(timeout: 10))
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
        XCTAssertTrue(app.buttons["Page 1, annotated"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.buttons["Page 2, bookmarked"].exists)
        capture("05-pages")
        tap(app.buttons["Page 3"])
        waitForPage("page 3 of 3")

        tap(app.buttons["More"])
        tap(app.buttons["Full screen"])
        XCTAssertTrue(app.buttons["Exit full screen"].waitForExistence(timeout: 10))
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
        XCTAssertTrue(app.buttons["Recital"].waitForExistence(timeout: 10))

        button(containing: "Prelude in C").press(forDuration: 1.2)
        tap(app.buttons["Edit details"])
        XCTAssertTrue(app.textFields["Title"].waitForExistence(timeout: 10))
        capture("07-details")
        app.swipeUp()
        tap(app.switches["Recital"].switches.firstMatch)
        tap(app.buttons["Save"])

        tap(app.buttons["Recital"])
        XCTAssertTrue(button(containing: "Prelude in C").waitForExistence(timeout: 10))
        waitUntilGone("Après un rêve")
        tap(app.buttons["All"])

        let search = app.searchFields.firstMatch
        // iPad shows a search button that opens the field; iPhone shows the field itself.
        if !search.waitForExistence(timeout: 3) { tap(app.navigationBars.buttons["Search"]) }
        tap(search)
        search.typeText("faure")
        XCTAssertTrue(button(containing: "Après un rêve").waitForExistence(timeout: 10))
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
        XCTAssertTrue(app.buttons["Start"].waitForExistence(timeout: 10))
        capture("10-setlist")

        tap(app.buttons["Start"])
        waitForPage("Prelude in C, page 1 of 3")
        // A pedal is a keyboard to the iPad, so key presses stand in for one.
        app.typeKey(.rightArrow, modifierFlags: [])
        waitForPage("Prelude in C, page 2 of 3")
        app.typeKey(.pageDown, modifierFlags: [])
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
        XCTAssertTrue(app.buttons["Stop metronome"].waitForExistence(timeout: 10))
        capture("12-metronome")
        tap(app.buttons["Stop metronome"])
        tap(app.buttons["Tuner"])
        XCTAssertTrue(app.buttons["Start tuner"].waitForExistence(timeout: 10))
        capture("13-tuner")
        openTab("Settings")
        tap(app.buttons["Page-turn pedal"])
        capture("14-pedal")
    }

    /// Tabs are at the top on iPad and at the bottom on iPhone.
    private func openTab(_ name: String) {
        tap(app.buttons[name].firstMatch)
    }
}
