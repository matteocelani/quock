import UIKit

// The share menu, opened where the person clicked. React Native's own gives a Mac window no place to open at, and the
// system then hangs it outside the window.
extension MacShell {
  func share(text: String?, url: URL?) {
    #if targetEnvironment(macCatalyst)
      guard let mainWindow else { return }
      // From the menu bar with the window closed, or behind Settings: the menu hangs on this window.
      guard front == "main" else {
        openMain { self.showShareMenu(in: mainWindow, text: text, url: url) }
        return
      }
      showShareMenu(in: mainWindow, text: text, url: url)
    #endif
  }

  private func showShareMenu(in mainWindow: MacMainController, text: String?, url: URL?) {
    #if targetEnvironment(macCatalyst)
      var top: UIViewController = mainWindow
      while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
      var items: [Any] = []
      if let text { items.append(text) }
      if let url { items.append(url) }
      guard !items.isEmpty else { return }
      let menu = UIActivityViewController(activityItems: items, applicationActivities: nil)
      menu.modalPresentationStyle = .popover
      let toolbar = mainWindow.view.window?.windowScene?.titlebar?.toolbar
      if let point = lastPress {
        menu.popoverPresentationController?.sourceView = top.view
        menu.popoverPresentationController?.sourceRect = CGRect(
          origin: top.view.convert(point, from: nil), size: CGSize(width: 1, height: 1))
      } else if let button = toolbar?.items.first(where: { $0.itemIdentifier.rawValue == "shareChat" }) {
        // From the toolbar or the menu bar: both mean this button.
        menu.popoverPresentationController?.sourceItem = button
      } else {
        menu.popoverPresentationController?.sourceView = top.view
        menu.popoverPresentationController?.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 1, height: 1)
      }
      top.present(menu, animated: true)
    #endif
  }
}

// Notes where a press lands, either button, and leaves it to everyone else.
final class MacPressTracker: UIGestureRecognizer {
  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    MacShell.shared.lastPress = location(in: nil)
    state = .failed
  }
}
