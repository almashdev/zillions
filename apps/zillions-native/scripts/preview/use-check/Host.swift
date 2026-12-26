import SwiftUI

// An Xcode UI test needs an app of its own to start from; the test works in the Zillions app.
@main
struct Host: App {
  var body: some Scene { WindowGroup { Text("Use check") } }
}
