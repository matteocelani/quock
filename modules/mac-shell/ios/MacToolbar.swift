import UIKit

struct MacToolbarState: Decodable {
  struct Segments: Decodable {
    let items: [String]
    let selected: Int
  }

  var title = ""
  // Command ids with their symbols, leading to trailing, after the title.
  var buttons: [MacMenuNode] = []
  var segments: Segments?
  // First run has no sidebar and no commands.
  var isBare = true
}

#if targetEnvironment(macCatalyst)
  extension NSToolbar {
    // Shows its delegate's items, and leaves alone the ones that are there already.
    func showDefaultItems() {
      let wanted = delegate?.toolbarDefaultItemIdentifiers?(self) ?? []
      guard items.map(\.itemIdentifier) != wanted else { return }
      while !items.isEmpty { removeItem(at: 0) }
      for (index, identifier) in wanted.enumerated() { insertItem(withItemIdentifier: identifier, at: index) }
    }
  }

  // A toolbar button that opens a menu. Its commands are the menu bar's own and show the same keys.
  final class MacMenuToolbarItem: NSMenuToolbarItem {
    private var shown: MacMenuNode?

    func show(_ node: MacMenuNode, style: UIUserInterfaceStyle) {
      image = node.letter.map { Self.disc($0, style: style) } ?? image
      // A menu replaced while it is open would close under the pointer.
      guard shown?.children != node.children else { return }
      shown = node
      itemMenu = UIMenu(children: (node.children ?? []).enumerated().map { $1.command(at: "toolbar.\($0)") })
    }

    // design: 10-window.mac.html#Mac · Home · empty
    // AppKit draws the image as it is, so it is made again for Light and for Dark.
    private static func disc(_ letter: String, style: UIUserInterfaceStyle) -> UIImage {
      let traits = UITraitCollection(userInterfaceStyle: style)
      let bounds = CGRect(origin: .zero, size: CGSize(width: MacMetrics.profileDisc, height: MacMetrics.profileDisc))
      let image = UIGraphicsImageRenderer(bounds: bounds).image { _ in
        MacMetrics.fillSecondary.resolvedColor(with: traits).setFill()
        UIBezierPath(ovalIn: bounds).fill()
        let text = NSAttributedString(string: letter, attributes: [
          .font: UIFont.systemFont(ofSize: MacMetrics.profileLetter, weight: .semibold),
          .foregroundColor: UIColor.label.resolvedColor(with: traits),
        ])
        let size = text.size()
        text.draw(at: CGPoint(x: (bounds.width - size.width) / 2, y: (bounds.height - size.height) / 2))
      }
      return image.withRenderingMode(.alwaysOriginal)
    }
  }

  extension NSToolbarItem {
    func dress(as button: MacMenuNode) {
      label = button.title ?? ""
      toolTip = button.subtitle ?? button.title
      if button.letter == nil { image = button.symbol.flatMap { UIImage(systemName: $0) } }
      isEnabled = button.isDisabled != true
      // In a narrow window the title is cut, and the buttons stay.
      visibilityPriority = .high
    }
  }
#endif
