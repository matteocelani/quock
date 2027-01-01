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

// React's view covers the window and stays transparent over the sidebar. The split view behind it is the system's: its
// sidebar floats over the page, whose colour therefore has to be drawn here.
final class MacMainController: UIViewController, UISplitViewControllerDelegate {
  private let react: UIViewController
  private let split = UISplitViewController(style: .doubleColumn)
  private var lastSidebar: MacSidebar?
  private var wasHiddenByWidth = false

  struct MacSidebar: Equatable {
    let width: CGFloat
    let isVisible: Bool
    let isOverlay: Bool
  }

  init(react: UIViewController) {
    self.react = react
    super.init(nibName: nil, bundle: nil)
  }

  required init?(coder: NSCoder) { fatalError("not used") }

  override func loadView() {
    view = MacPassthroughView()
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    split.setViewController(UIViewController(), for: .primary)
    let page = UIViewController()
    page.view.backgroundColor = MacMetrics.page
    split.setViewController(page, for: .secondary)
    split.primaryBackgroundStyle = .sidebar
    split.minimumPrimaryColumnWidth = MacMetrics.sidebarMinimum
    split.maximumPrimaryColumnWidth = MacMetrics.sidebarMaximum
    split.preferredPrimaryColumnWidth = MacMetrics.sidebarWidth
    split.preferredSplitBehavior = .tile
    split.preferredDisplayMode = MacShell.shared.isSidebarWanted ? .oneBesideSecondary : .secondaryOnly
    split.delegate = self
    for child in [split, react] {
      addChild(child)
      child.view.frame = view.bounds
      child.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
      view.addSubview(child.view)
      child.didMove(toParent: self)
    }
    react.view.backgroundColor = .clear
    (view as? MacPassthroughView)?.dividerView = split.view
    applyToolbarState()
  }

  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    followWidth()
    reportSidebar()
  }

  // The change is still to come when this is called.
  func splitViewController(
    _ splitViewController: UISplitViewController, willChangeTo displayMode: UISplitViewController.DisplayMode
  ) {
    DispatchQueue.main.async { self.reportSidebar() }
  }

  var isSidebarVisible: Bool { split.displayMode != .secondaryOnly }

  func setSidebar(isVisible: Bool) {
    MacShell.shared.isSidebarWanted = isVisible
    wasHiddenByWidth = false
    if isVisible { split.show(.primary) } else { split.hide(.primary) }
  }

  // The sidebar leaves when the window gets narrow and returns only if the window, not the person, hid it.
  private func followWidth() {
    guard !MacShell.shared.toolbarState.isBare else { return }
    let isNarrow = view.bounds.width < MacMetrics.sidebarBesideFrom
    let behavior: UISplitViewController.SplitBehavior = isNarrow ? .overlay : .tile
    guard split.preferredSplitBehavior != behavior else { return }
    split.preferredSplitBehavior = behavior
    if isNarrow, isSidebarVisible {
      wasHiddenByWidth = true
      split.hide(.primary)
    } else if !isNarrow, wasHiddenByWidth {
      wasHiddenByWidth = false
      split.show(.primary)
    }
  }

  private func reportSidebar() {
    let sidebar = MacSidebar(
      width: split.primaryColumnWidth, isVisible: isSidebarVisible, isOverlay: split.preferredSplitBehavior == .overlay)
    guard sidebar != lastSidebar else { return }
    lastSidebar = sidebar
    (view as? MacPassthroughView)?.dividerX = sidebar.isVisible && !sidebar.isOverlay ? sidebar.width : nil
    MacShell.shared.onEvent?(
      "onSidebar", ["width": sidebar.width, "isVisible": sidebar.isVisible, "isOverlay": sidebar.isOverlay])
  }

  func currentSidebar() -> [String: Any] {
    ["width": split.primaryColumnWidth, "isVisible": isSidebarVisible, "isOverlay": split.preferredSplitBehavior == .overlay]
  }

  @objc override func toggleSidebar(_ sender: Any?) {
    setSidebar(isVisible: !isSidebarVisible)
  }

  func applyToolbarState() {
    #if targetEnvironment(macCatalyst)
      let state = MacShell.shared.toolbarState
      if state.isBare, isSidebarVisible { split.hide(.primary) }
      guard let scene = view.window?.windowScene else { return }
      scene.title = state.title
      guard let toolbar = scene.titlebar?.toolbar else { return }
      let wanted = toolbarDefaultItemIdentifiers(toolbar)
      if toolbar.items.map(\.itemIdentifier) != wanted {
        while !toolbar.items.isEmpty { toolbar.removeItem(at: 0) }
        for (index, identifier) in wanted.enumerated() { toolbar.insertItem(withItemIdentifier: identifier, at: index) }
      }
      for item in toolbar.items { dress(item) }
    #endif
  }
}

// Presses on the line between sidebar and content belong to the split view, which resizes with them.
private final class MacPassthroughView: UIView {
  weak var dividerView: UIView?
  var dividerX: CGFloat?

  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    if let dividerX, let dividerView, abs(point.x - dividerX) <= MacMetrics.dividerReach {
      return dividerView.hitTest(convert(point, to: dividerView), with: event)
    }
    return super.hitTest(point, with: event)
  }
}

#if targetEnvironment(macCatalyst)
  extension MacMainController: NSToolbarDelegate {
    private static let segments = NSToolbarItem.Identifier("quock.segments")

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
      let state = MacShell.shared.toolbarState
      if state.isBare { return [] }
      return [.toggleSidebar, .primarySidebarTrackingSeparatorItemIdentifier, .flexibleSpace]
        + (state.segments == nil ? [] : [Self.segments])
        + state.buttons.map { NSToolbarItem.Identifier($0.id ?? "") }
    }

    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
      toolbarDefaultItemIdentifiers(toolbar)
    }

    func toolbar(
      _ toolbar: NSToolbar, itemForItemIdentifier identifier: NSToolbarItem.Identifier,
      willBeInsertedIntoToolbar flag: Bool
    ) -> NSToolbarItem? {
      let item: NSToolbarItem
      if identifier == Self.segments {
        let titles = MacShell.shared.toolbarState.segments?.items ?? []
        item = NSToolbarItemGroup(
          itemIdentifier: identifier, titles: titles, selectionMode: .selectOne, labels: titles, target: self,
          action: #selector(segmentChanged(_:)))
      } else {
        item = NSToolbarItem(itemIdentifier: identifier)
        item.target = self
        item.action = #selector(buttonPressed(_:))
        item.isBordered = true
        item.autovalidates = false
      }
      dress(item)
      return item
    }

    private func dress(_ item: NSToolbarItem) {
      let state = MacShell.shared.toolbarState
      if let group = item as? NSToolbarItemGroup, let segments = state.segments {
        group.setSelected(true, at: segments.selected)
        return
      }
      guard let button = state.buttons.first(where: { $0.id == item.itemIdentifier.rawValue }) else { return }
      item.label = button.title ?? ""
      item.toolTip = button.subtitle ?? button.title
      item.image = button.symbol.flatMap { UIImage(systemName: $0) }
      item.isEnabled = button.isDisabled != true
    }

    @objc private func buttonPressed(_ sender: NSToolbarItem) {
      MacShell.shared.send(sender.itemIdentifier.rawValue)
    }

    @objc private func segmentChanged(_ sender: NSToolbarItemGroup) {
      MacShell.shared.onEvent?("onSegment", ["index": sender.selectedIndex])
    }
  }
#endif
