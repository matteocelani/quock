import ExpoModulesCore
import UIKit

struct SelectableRun: Decodable {
  let text: String
  let isBold: Bool?
  let isItalic: Bool?
  let isCode: Bool?
  let href: String?
  // A code token's own ink, in place of the block's.
  let color: String?
}

struct SelectableBlock: Decodable {
  let style: String
  // Bullet or "2." prefix; drawn in the secondary color on a fixed-width column.
  let marker: String?
  let runs: [SelectableRun]
  let isCentered: Bool?
  // Overrides the style's gap, so list items sit closer to each other than to the next paragraph.
  let spacingAfter: CGFloat?
}

struct SelectableStyle: Decodable {
  let fontSize: CGFloat
  let lineHeight: CGFloat
  let weight: String
  let kern: CGFloat
  let spacingAfter: CGFloat
  let spacingBefore: CGFloat?
  let color: String
  let markerWidth: CGFloat?
  // Where the marker starts in its column, and its weight: a heavier bullet is a larger dot on the same line.
  let markerInset: CGFloat?
  let markerWeight: String?
}

struct SelectableAction: Decodable {
  let id: String
  let title: String
  let isDisabled: Bool?
}

struct SelectableColors: Decodable {
  let label: String
  let secondary: String
  let link: String
}

struct SelectablePayload: Decodable {
  let blocks: [SelectableBlock]
  let styles: [String: SelectableStyle]
  let colors: SelectableColors
  let actions: [SelectableAction]
  // The menu of a right click with nothing selected (Mac).
  let emptyActions: [SelectableAction]?
  let codeFontSize: CGFloat
  // The system's monospaced face when it is absent.
  let codeFontFamily: String?
}

private let markerAttribute = NSAttributedString.Key("quock.marker")

extension UIColor {
  // "#RRGGBB" or "rgba(r,g,b,a)", the two forms the JS theme produces.
  static func quock(_ raw: String) -> UIColor {
    if raw.hasPrefix("#"), raw.count == 7, let value = UInt32(raw.dropFirst(), radix: 16) {
      return UIColor(
        red: CGFloat((value >> 16) & 0xFF) / 255,
        green: CGFloat((value >> 8) & 0xFF) / 255,
        blue: CGFloat(value & 0xFF) / 255,
        alpha: 1)
    }
    if raw.hasPrefix("rgba") {
      let parts =
        raw.dropFirst(5).dropLast().split(separator: ",").compactMap {
          Double($0.trimmingCharacters(in: .whitespaces))
        }
      if parts.count == 4 {
        return UIColor(
          red: parts[0] / 255, green: parts[1] / 255, blue: parts[2] / 255, alpha: parts[3])
      }
    }
    return .label
  }
}

#if targetEnvironment(macCatalyst)
  // A right click takes the focus and marks the word under it before anyone is asked for a menu: from then on the
  // system's text menu opens in place of the reply's. The text keeps the click only on a selection.
  private final class ReplyTextView: UITextView {
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
      let hit = super.hitTest(point, with: event)
      guard hit != nil, event?.buttonMask.contains(.secondary) == true else { return hit }
      let marked = selectedTextRange.map { selectionRects(for: $0) } ?? []
      return marked.contains { $0.rect.contains(point) } ? hit : nil
    }

    func link(at point: CGPoint) -> URL? {
      guard textStorage.length > 0 else { return nil }
      let inset = CGPoint(x: point.x - textContainerInset.left, y: point.y - textContainerInset.top)
      let glyph = layoutManager.glyphIndex(for: inset, in: textContainer)
      let box = layoutManager.boundingRect(forGlyphRange: NSRange(location: glyph, length: 1), in: textContainer)
      let index = layoutManager.characterIndexForGlyph(at: glyph)
      guard box.contains(inset), index < textStorage.length else { return nil }
      return textStorage.attribute(.link, at: index, effectiveRange: nil) as? URL
    }
  }

  // The system's own link menu takes the focus, leaves the link marked and gives way to the text menu the next time.
  extension SelectableTextView: UIContextMenuInteractionDelegate {
    func contextMenuInteraction(
      _ interaction: UIContextMenuInteraction, configurationForMenuAtLocation location: CGPoint
    ) -> UIContextMenuConfiguration? {
      guard let url = textView.link(at: convert(location, to: textView)) else { return nil }
      // As in mac-shell's MacControlView: the composer takes no picture while this menu is built.
      NotificationCenter.default.post(name: Notification.Name("quock.contextMenu"), object: nil)
      return UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { [weak self] _ in self?.linkMenu(url) }
    }
  }
#endif

class SelectableTextView: ExpoView, UITextViewDelegate {
  let onMenuAction = EventDispatcher()
  let onLinkPress = EventDispatcher()
  let onLinkShare = EventDispatcher()
  let onContentSize = EventDispatcher()

  // TextKit 2 takes the baseline offset off the line on the Mac, which would set a reply tighter than it streamed.
  #if targetEnvironment(macCatalyst)
    fileprivate let textView = ReplyTextView(usingTextLayoutManager: false)
  #else
    private let textView = UITextView()
  #endif
  private var actions: [SelectableAction] = []
  private var emptyActions: [SelectableAction] = []
  private var lastHeight: CGFloat = -1
  private var measuredWidth: CGFloat = 0
  private var lastJson: String = ""
  private var payload: SelectablePayload?
  // Sub-point layout jitter would otherwise re-fire onContentSize on every pass.
  private static let heightReportThreshold: CGFloat = 0.5
  // The Mac names the thing a context menu acts on, and draws no glyphs in it.
  #if targetEnvironment(macCatalyst)
    private static let openLinkTitle = "Open Link"
    private static func menuImage(_ name: String) -> UIImage? { nil }
    private static func section(_ items: [UIMenuElement]) -> [UIMenuElement] { [UIMenu(options: .displayInline, children: items)] }
  #else
    private static let openLinkTitle = "Open"
    private static func menuImage(_ name: String) -> UIImage? { UIImage(systemName: name) }
    private static func section(_ items: [UIMenuElement]) -> [UIMenuElement] { items }
  #endif

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    textView.isEditable = false
    textView.isSelectable = true
    textView.isScrollEnabled = false
    textView.backgroundColor = .clear
    textView.textContainerInset = .zero
    textView.textContainer.lineFragmentPadding = 0
    textView.delegate = self
    textView.linkTextAttributes = [:]
    addSubview(textView)
    #if targetEnvironment(macCatalyst)
      addInteraction(UIContextMenuInteraction(delegate: self))
    #endif
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    textView.frame = bounds
    // Only the width or the text moves the height, and measuring lays the whole text out on the main thread.
    if bounds.width != measuredWidth { reportHeight() }
  }

  func apply(json: String) {
    guard json != lastJson, let data = json.data(using: .utf8) else { return }
    let payload: SelectablePayload
    do {
      payload = try JSONDecoder().decode(SelectablePayload.self, from: data)
    } catch {
      NSLog("SelectableText: bad payload: %@", String(describing: error))
      return
    }
    lastJson = json
    actions = payload.actions
    emptyActions = payload.emptyActions ?? []
    textView.tintColor = UIColor.quock(payload.colors.link)
    textView.linkTextAttributes = [
      .foregroundColor: UIColor.quock(payload.colors.link),
      .underlineStyle: 0,
    ]
    self.payload = payload
    showText(of: payload)
  }

  // The fonts are scaled once, when the text is built, so a new system text size builds it again.
  override func traitCollectionDidChange(_ previous: UITraitCollection?) {
    super.traitCollectionDidChange(previous)
    let size = traitCollection.preferredContentSizeCategory
    guard size != previous?.preferredContentSizeCategory, let payload else { return }
    showText(of: payload)
  }

  private func showText(of payload: SelectablePayload) {
    textView.attributedText = build(payload)
    setNeedsLayout()
    lastHeight = -1
    reportHeight()
  }

  func previewSelection(_ range: [Int]?) {
    guard let range, range.count == 2 else { return }
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      self.textView.becomeFirstResponder()
      self.textView.selectedRange = NSRange(location: range[0], length: range[1])
    }
  }

  // Height is reported, not measured by Yoga: a UITextView has no intrinsic size inside a Fabric view.
  private func reportHeight() {
    let width = bounds.width
    measuredWidth = width
    guard width > 0 else { return }
    let height = ceil(
      textView.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height)
    if abs(height - lastHeight) > Self.heightReportThreshold {
      lastHeight = height
      onContentSize(["height": height])
    }
  }

  private func weight(_ name: String) -> UIFont.Weight {
    switch name {
    case "heavy": return .heavy
    case "bold": return .bold
    case "semibold": return .semibold
    case "medium": return .medium
    default: return .regular
    }
  }

  // The Mac has no Dynamic Type, yet UIKit's metrics shrink there: its sizes arrive as they are to be drawn.
  private func scaled(_ value: CGFloat) -> CGFloat {
    #if targetEnvironment(macCatalyst)
      return value
    #else
      return UIFontMetrics.default.scaledValue(for: value, compatibleWith: traitCollection)
    #endif
  }

  private func scaled(_ font: UIFont) -> UIFont {
    #if targetEnvironment(macCatalyst)
      return font
    #else
      return UIFontMetrics.default.scaledFont(for: font, compatibleWith: traitCollection)
    #endif
  }

  private func font(_ style: SelectableStyle, run: SelectableRun, payload: SelectablePayload) -> UIFont {
    var base: UIFont
    if run.isCode == true {
      let size = payload.codeFontSize
      base = payload.codeFontFamily.flatMap { UIFont(name: $0, size: size) }
        ?? UIFont.monospacedSystemFont(ofSize: size, weight: .regular)
    } else {
      let w = run.isBold == true ? max(weight(style.weight), .semibold) : weight(style.weight)
      base = UIFont.systemFont(ofSize: style.fontSize, weight: w)
      // The traits given replace the font's own, so its bold goes along.
      let traits = base.fontDescriptor.symbolicTraits.union(.traitItalic)
      if run.isItalic == true, let d = base.fontDescriptor.withSymbolicTraits(traits) {
        base = UIFont(descriptor: d, size: style.fontSize)
      }
    }
    return scaled(base)
  }

  private func build(_ payload: SelectablePayload) -> NSAttributedString {
    let out = NSMutableAttributedString()
    let label = UIColor.quock(payload.colors.label)
    let secondary = UIColor.quock(payload.colors.secondary)
    let link = UIColor.quock(payload.colors.link)
    for (index, block) in payload.blocks.enumerated() {
      guard let style = payload.styles[block.style] else { continue }
      let isLast = index == payload.blocks.count - 1
      let lineHeight = scaled(style.lineHeight)
      let paragraph = NSMutableParagraphStyle()
      paragraph.minimumLineHeight = lineHeight
      paragraph.maximumLineHeight = lineHeight
      paragraph.paragraphSpacing = isLast ? 0 : (block.spacingAfter ?? style.spacingAfter)
      paragraph.paragraphSpacingBefore = index == 0 ? 0 : (style.spacingBefore ?? 0)
      if block.isCentered == true { paragraph.alignment = .center }
      if let markerWidth = style.markerWidth, block.marker != nil {
        let indent = scaled(markerWidth)
        paragraph.headIndent = indent
        paragraph.firstLineHeadIndent = scaled(style.markerInset ?? 0)
        paragraph.tabStops = [NSTextTab(textAlignment: .left, location: indent)]
        paragraph.defaultTabInterval = indent
      }
      let color = style.color == "secondary" ? secondary : label
      let start = out.length
      if let marker = block.marker {
        let markerFont = scaled(
          UIFont.systemFont(ofSize: style.fontSize, weight: weight(style.markerWeight ?? "regular")))
        out.append(
          NSAttributedString(
            string: marker + "\t",
            attributes: [.font: markerFont, .foregroundColor: secondary, markerAttribute: true]))
      }
      for run in block.runs {
        var attrs: [NSAttributedString.Key: Any] = [
          .font: font(style, run: run, payload: payload),
          .foregroundColor: run.color.map { UIColor.quock($0) } ?? color,
        ]
        if let href = run.href, let url = URL(string: href) {
          attrs[.link] = url
          attrs[.foregroundColor] = link
        }
        out.append(NSAttributedString(string: run.text, attributes: attrs))
      }
      if !isLast { out.append(NSAttributedString(string: "\n")) }
      let range = NSRange(location: start, length: out.length - start)
      out.addAttribute(.paragraphStyle, value: paragraph, range: range)
      // Even a kern of 0 would replace the font's own tracking.
      if style.kern != 0 { out.addAttribute(.kern, value: style.kern, range: range) }
      // Centers the glyphs in the fixed leading, which UIKit would otherwise stack above the text.
      let baseFont = UIFont.systemFont(ofSize: style.fontSize)
      out.addAttribute(
        .baselineOffset, value: (lineHeight - baseFont.lineHeight) / 2, range: range)
    }
    return out
  }

  // The selection as plain words: list markers are decoration, never part of what was selected.
  private func plainText(in range: NSRange) -> String {
    let slice = textView.attributedText.attributedSubstring(from: range)
    let result = NSMutableString()
    slice.enumerateAttributes(in: NSRange(location: 0, length: slice.length)) { attrs, r, _ in
      if attrs[markerAttribute] == nil { result.append(slice.attributedSubstring(from: r).string) }
    }
    return (result as String).trimmingCharacters(in: .whitespacesAndNewlines)
  }

  func textView(
    _ textView: UITextView, editMenuForTextIn range: NSRange, suggestedActions: [UIMenuElement]
  ) -> UIMenu? {
    if range.length == 0, !emptyActions.isEmpty { return UIMenu(children: items(emptyActions, text: "")) }
    guard range.length > 0, !actions.isEmpty else { return UIMenu(children: suggestedActions) }
    // Quock's items come after the system ones; iOS pages the menu on its own.
    return UIMenu(children: suggestedActions + Self.section(items(actions, text: plainText(in: range))))
  }

  private func items(_ actions: [SelectableAction], text: String) -> [UIMenuElement] {
    actions.map { action in
      UIAction(title: action.title, attributes: action.isDisabled == true ? .disabled : []) {
        [weak self] _ in
        self?.onMenuAction(["id": action.id, "text": text])
      }
    }
  }

  @available(iOS 17.0, *)
  func textView(
    _ textView: UITextView, primaryActionFor textItem: UITextItem, defaultAction: UIAction
  ) -> UIAction? {
    guard case .link(let url) = textItem.content else { return defaultAction }
    return UIAction { [weak self] _ in self?.onLinkPress(["href": url.absoluteString]) }
  }

  @available(iOS 17.0, *)
  func textView(
    _ textView: UITextView, menuConfigurationFor textItem: UITextItem, defaultMenu: UIMenu
  ) -> UITextItem.MenuConfiguration? {
    guard case .link(let url) = textItem.content else { return nil }
    return UITextItem.MenuConfiguration(preview: .default, menu: linkMenu(url))
  }

  fileprivate func linkMenu(_ url: URL) -> UIMenu {
    let open = UIAction(title: Self.openLinkTitle, image: Self.menuImage("safari")) { [weak self] _ in
      self?.onLinkPress(["href": url.absoluteString])
    }
    let copy = UIAction(title: "Copy Link", image: Self.menuImage("link")) { _ in
      UIPasteboard.general.url = url
    }
    let share = UIAction(title: "Share…", image: Self.menuImage("square.and.arrow.up")) {
      [weak self] _ in
      self?.onLinkShare(["href": url.absoluteString])
    }
    return UIMenu(children: [open, copy, share])
  }
}
