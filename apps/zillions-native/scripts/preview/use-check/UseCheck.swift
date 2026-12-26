import XCTest

// Uses the app the way a person does, where a picture of a page proves nothing: a real photo goes up, and a field low on a page is
// typed in (REQ-037). Started by use.mjs, which has already opened the page. From its environment: OUT (folder), NAME (the
// picture's name), FIELD (the field's label).
@MainActor final class UseCheck: XCTestCase {
  private let app = XCUIApplication(bundleIdentifier: "ink.zillions.app")
  private let env = ProcessInfo.processInfo.environment
  private var who: String { env["NAME"] ?? "" }  // not "name": XCTestCase has one

  override func setUp() { continueAfterFailure = false; app.activate() }
  private func wait(_ s: Double) { Thread.sleep(forTimeInterval: s) }
  private func shot(_ step: String) {
    let file = "\(env["OUT"] ?? "/tmp")/\(who)-\(step)"
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: file + ".png"))
    try? app.debugDescription.write(toFile: file + ".txt", atomically: true, encoding: .utf8)
  }
  private func called(_ q: XCUIElementQuery, _ label: String) -> XCUIElement { q.matching(NSPredicate(format: "label ==[c] %@", label)).firstMatch }
  /// down the page until the finger can reach it
  private func reach(_ e: XCUIElement, _ label: String) {
    XCTAssertTrue(e.waitForExistence(timeout: 30), "\(label) is not on the page")
    let page = app.frame
    for _ in 0..<25 where !(e.isHittable && e.frame.minY > page.height * 0.12 && e.frame.minY < page.height * 0.85) {
      let up = e.frame.minY >= page.height * 0.5
      app.coordinate(withNormalizedOffset: CGVector(dx: 0.03, dy: up ? 0.7 : 0.35)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.03, dy: up ? 0.35 : 0.7)))
      wait(0.8)
    }
  }

  func testUpload() {
    let choose = called(app.buttons, "Choose a photo")
    reach(choose, "Choose a photo"); shot("before"); choose.tap(); wait(6); shot("library")
    // the phone's own picker is another program: its pictures show as images named by their date
    let photo = app.images.matching(NSPredicate(format: "label BEGINSWITH[c] 'Photo' OR label BEGINSWITH[c] 'Screenshot' OR identifier CONTAINS 'PXGGridLayout'")).firstMatch
    XCTAssertTrue(photo.waitForExistence(timeout: 20), "the photo library shows no photo")
    photo.tap()
    let done = app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Uploaded'")).firstMatch
    let there = done.waitForExistence(timeout: 60) || app.otherElements.matching(NSPredicate(format: "label CONTAINS 'Uploaded'")).firstMatch.exists
    wait(1); shot("after")
    XCTAssertTrue(there, "the page does not say that the photo is uploaded")
  }

  func testTyping() {
    let label = env["FIELD"] ?? ""
    let any = app.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@ AND (elementType == %d OR elementType == %d)", label, XCUIElement.ElementType.textView.rawValue, XCUIElement.ElementType.textField.rawValue)).firstMatch
    reach(any, label); any.tap(); wait(2)
    let keys = app.keyboards.firstMatch
    XCTAssertTrue(keys.waitForExistence(timeout: 10), "no keyboard came up")
    app.typeText("Is my order on time?"); wait(1.5); shot("typing")
    let words = any.value as? String ?? ""
    print("SEEN \(who): field \(any.frame), keyboard \(keys.frame), words \(words)")
    XCTAssertTrue(words.contains("on time"), "the words did not arrive in the field")
    // a tall box may go under the keyboard with its end, never with the line being typed
    XCTAssertLessThan(any.frame.minY + min(any.frame.height, 44), keys.frame.minY, "the keyboard covers the field")
  }
}
