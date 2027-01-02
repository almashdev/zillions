import XCTest

// Uses the app the way a person does, where a picture of a page proves nothing: a real photo goes up and is moved, and a field low on a page is
// typed in (REQ-037). Started by use.mjs, which has already opened the page. From its environment: OUT (folder), NAME (the
// picture's name), FIELD (the start of the field's label), OPEN (the button to press first), ANSWER (words that come back once it is sent).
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
    if env["DUO"] == "yes" { wait(6) }  // the picture above is the outer screen: use.mjs takes the one in use when the text file appears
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
    let photos = app.images.matching(NSPredicate(format: "label BEGINSWITH[c] 'Photo' OR label BEGINSWITH[c] 'Screenshot' OR identifier CONTAINS 'PXGGridLayout'"))
    XCTAssertTrue(photos.firstMatch.waitForExistence(timeout: 60), "the photo library shows no photo")
    wait(3); shot("photos")
    // the first ones can lie under the picker's bar, and the picker answers "not hittable" for pictures a finger does reach: press the middle of one in full view
    let page = app.frame
    let seen = photos.allElementsBoundByIndex.map { $0.frame }.first { $0.minY > page.height * 0.2 && $0.maxY < page.height * 0.9 } ?? photos.firstMatch.frame
    app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: seen.midX, dy: seen.midY)).tap()
    let done = app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Uploaded'")).firstMatch
    let there = done.waitForExistence(timeout: 60) || app.otherElements.matching(NSPredicate(format: "label CONTAINS 'Uploaded'")).firstMatch.exists
    wait(1); shot("after")
    XCTAssertTrue(there, "the page does not say that the photo is uploaded")
    // a finger on the artwork moves the artwork: the page neither scrolls away under it nor closes on a sideways stroke
    let art = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'Your artwork'")).firstMatch
    reach(art, "Your artwork")
    let title = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'Proof preview of your design on the product'")).firstMatch
    for (way, by) in [("down", CGVector(dx: 0, dy: 45)), ("side", CGVector(dx: 40, dy: 0))] {
      let was = art.frame, page = title.frame, from = art.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
      from.press(forDuration: 0.1, thenDragTo: from.withOffset(by)); wait(1.5); shot("dragged-\(way)")
      XCTAssertTrue(art.exists, "the page closed under a stroke \(way)")
      print("SEEN \(who): artwork \(way) \(was) to \(art.frame), garment \(page) to \(title.frame)")
      XCTAssertEqual(title.frame.minY, page.minY, accuracy: 2, "the page moved under a stroke \(way)")
      // down it stops at the edge of the print area, which a tall picture reaches after a few points
      XCTAssertGreaterThan(by.dy > 0 ? art.frame.midY - was.midY : art.frame.midX - was.midX, by.dy > 0 ? 3 : 10, "the artwork did not move \(way)")
    }
  }

  /// duo-eye.py folds or opens the phone when it finds this file, and answers with one of its own
  private func pose(_ to: String, _ n: Int) {
    let file = "\(env["OUT"] ?? "/tmp")/\(who)-\(n).pose"
    try? to.write(toFile: file, atomically: true, encoding: .utf8)
    for _ in 0..<150 where !FileManager.default.fileExists(atPath: file + ".done") { wait(1) }
    XCTAssertEqual(try? String(contentsOfFile: file + ".done", encoding: .utf8), "ok", "the phone did not \(to)")
    wait(5)
  }

  /// a half-written form while the phone is opened and folded, and opened again: the app stays open and keeps every word
  func testFold() {
    let label = env["FIELD"] ?? "", first = env["OPEN"] ?? "", text = "Is my order on time?"
    if !first.isEmpty { let open = called(app.buttons, first); reach(open, first); open.tap(); wait(2) }
    let field = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH[c] %@ AND (elementType == %d OR elementType == %d)", label, XCUIElement.ElementType.textView.rawValue, XCUIElement.ElementType.textField.rawValue)).firstMatch
    reach(field, label); field.tap(); wait(2); app.typeText(text); wait(1.5); shot("typed")
    XCTAssertEqual(field.value as? String, text, "the field does not hold what was typed")
    for (n, to) in ["open", "close", "open", "close", "open"].enumerated() {
      pose(to, n)
      XCTAssertEqual(app.state, .runningForeground, "the app closed at step \(n + 1): \(to)")
      XCTAssertTrue(field.waitForExistence(timeout: 20), "the field is gone at step \(n + 1): \(to)")
      print("SEEN \(who): step \(n + 1) \(to), words \(field.value as? String ?? "")")
      XCTAssertEqual(field.value as? String, text, "the words are gone at step \(n + 1): \(to)")
      shot("\(n + 1)-\(to)")
    }
  }

  func testTyping() {
    let label = env["FIELD"] ?? "", first = env["OPEN"] ?? ""
    if !first.isEmpty { let open = called(app.buttons, first); reach(open, first); open.tap(); wait(2) }
    // an empty long box is named by its label and its hint together
    let any = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH[c] %@ AND (elementType == %d OR elementType == %d)", label, XCUIElement.ElementType.textView.rawValue, XCUIElement.ElementType.textField.rawValue)).firstMatch
    if !any.waitForExistence(timeout: 30) { shot("missing") }
    reach(any, label); any.tap(); wait(2)
    let keys = app.keyboards.firstMatch
    XCTAssertTrue(keys.waitForExistence(timeout: 10), "no keyboard came up")
    app.typeText("Is my order on time?"); wait(1.5); shot("typing")
    let words = any.value as? String ?? ""
    print("SEEN \(who): field \(any.frame), keyboard \(keys.frame), words \(words)")
    XCTAssertEqual(words, "Is my order on time?", "the field does not hold what was typed")
    // the whole box stands above the keyboard; one taller than the room left may go under it with its end
    let room = keys.frame.minY - app.frame.height * 0.15
    XCTAssertLessThanOrEqual(any.frame.minY + min(any.frame.height, room), keys.frame.minY + 1, "the keyboard covers the field")
    guard let back = env["ANSWER"], !back.isEmpty else { return }
    called(app.buttons, "Send").tap()
    // the first chat words on a phone wait for a yes, because AI services read them
    let allow = app.buttons["Allow and send"]
    if allow.waitForExistence(timeout: 3) { allow.tap() }
    wait(3)
    let all = app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", back))
    let answer = all.element(boundBy: max(0, all.count - 1))   // an earlier run's answer can stand higher up
    let came = answer.waitForExistence(timeout: 20); wait(2); shot("answer")
    XCTAssertTrue(came, "no answer came")
    print("SEEN \(who): answer \(answer.frame), box \(any.frame), keyboard \(keys.exists ? keys.frame : .zero)")
    XCTAssertGreaterThanOrEqual(answer.frame.minY, 0, "the answer stands above the screen")
    XCTAssertLessThanOrEqual(answer.frame.maxY, any.frame.minY + 1, "the answer stands behind the box or the keyboard")
  }
}
