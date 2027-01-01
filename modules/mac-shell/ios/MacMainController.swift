import UIKit

// React's view covers the window and stays transparent over the sidebar. The split view behind it is the system's: its
// sidebar floats over the page, whose colour therefore has to be drawn here.
final class MacMainController: UIViewController, UISplitViewControllerDelegate {
  private let react: UIViewController
  private let split = UISplitViewController(style: .doubleColumn)
  private var lastSidebar: MacSidebar?
  // A reopened window's toolbar fills itself a moment later; filled by hand before that, its sidebar button is not tied
  // to the sidebar and stands at the far end.
  var isToolbarFilling = false
  private var isTyingToolbar = false

  struct MacSidebar: Equatable {
    let width: CGFloat
    let inset: CGFloat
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
    split.preferredDisplayMode = MacShell.shared.isSidebarKnown && MacShell.shared.isSidebarWanted ? .oneBesideSecondary : .secondaryOnly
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
    registerForTraitChanges([UITraitUserInterfaceStyle.self]) { (controller: MacMainController, _) in
      controller.applyToolbarState()
      controller.mendToolbarLater()
    }
    applyToolbarState()
  }

  // Expo keeps one splash and a side window's surface takes its place, so the one still over this page at launch would
  // never be told to go.
  func dropSplash() {
    react.view.subviews.filter { type(of: $0) == UIView.self }.forEach { $0.removeFromSuperview() }
  }

  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    followWidth()
    reportSidebar()
    mendToolbarLater()
  }

  // The change is still to come when this is called.
  func splitViewController(
    _ splitViewController: UISplitViewController, willChangeTo displayMode: UISplitViewController.DisplayMode
  ) {
    let startedAt = Date().timeIntervalSince1970 * 1000
    DispatchQueue.main.async { self.reportSidebar(startedAt: startedAt) }
  }

  // By a sheet or an alert, under which AppKit does not tie the sidebar to the toolbar.
  private var isCovered: Bool { presentedViewController != nil || MacShell.shared.alertsOverMain > 0 }

  var isSidebarVisible: Bool { split.displayMode != .secondaryOnly }

  func setSidebar(isVisible: Bool) {
    // Over a narrow window it is only looked at: what a wide one shows stays as it was.
    if split.preferredSplitBehavior == .tile { MacShell.shared.isSidebarWanted = isVisible }
    if isVisible { split.show(.primary) } else { split.hide(.primary) }
  }

  // The sidebar leaves when the window gets narrow and returns, if it is wanted, when it is wide again.
  private func followWidth() {
    guard !MacShell.shared.toolbarState.isBare else { return }
    let isNarrow = view.bounds.width < MacMetrics.sidebarBesideFrom
    let behavior: UISplitViewController.SplitBehavior = isNarrow ? .overlay : .tile
    guard split.preferredSplitBehavior != behavior else { return }
    split.preferredSplitBehavior = behavior
    // A first run that ends in a narrow window: a wide one will open with the sidebar.
    if isNarrow, !MacShell.shared.isSidebarKnown { MacShell.shared.isSidebarWanted = true }
    if !isNarrow, MacShell.shared.isSidebarWanted {
      split.show(.primary)
    } else if isSidebarVisible {
      split.hide(.primary)
    }
  }

  // React moves the page along with the panel, and has to know when that left.
  private func reportSidebar(startedAt: Double? = nil) {
    let sidebar = readSidebar()
    guard sidebar != lastSidebar else { return }
    lastSidebar = sidebar
    (view as? MacPassthroughView)?.dividerX = sidebar.isVisible && !sidebar.isOverlay ? sidebar.width + sidebar.inset : nil
    var body = currentSidebar()
    if let startedAt { body["startedAt"] = startedAt }
    MacShell.shared.onEvent?("onSidebar", body)
  }

  // From macOS 26 the sidebar is a panel that floats inside the window; before that it meets the window's edges.
  private func readSidebar() -> MacSidebar {
    var inset: CGFloat = 0
    if #available(iOS 26.0, *) { inset = MacMetrics.sidebarInset }
    return MacSidebar(
      width: split.primaryColumnWidth, inset: inset, isVisible: isSidebarVisible,
      isOverlay: split.preferredSplitBehavior == .overlay)
  }

  func currentSidebar() -> [String: Any] {
    let sidebar = readSidebar()
    return [
      "width": sidebar.width, "inset": sidebar.inset, "isVisible": sidebar.isVisible, "isOverlay": sidebar.isOverlay,
    ]
  }

  @objc override func toggleSidebar(_ sender: Any?) {
    setSidebar(isVisible: !isSidebarVisible)
  }

  // A sheet that was open comes back with the window, before the new toolbar is tied to the sidebar.
  func mendAfterReopening() {
    DispatchQueue.main.asyncAfter(deadline: .now() + MacMetrics.reopenSettle) { [weak self] in
      guard let self, !self.isTyingToolbar else { return }
      self.isTyingToolbar = true
      self.tieToolbarToSidebar()
    }
  }

  override func validate(_ command: UICommand) {
    super.validate(command)
    guard command.action == #selector(toggleSidebar(_:)) else { return }
    command.title = isSidebarVisible ? "Hide Sidebar" : "Show Sidebar"
  }

  private var isSidebarDue: Bool {
    let shell = MacShell.shared
    guard !shell.toolbarState.isBare else { return false }
    if !shell.isSidebarKnown { return true }
    return shell.isSidebarWanted && !isSidebarVisible && split.preferredSplitBehavior == .tile
  }

  // The sidebar leaves with the first run and comes back, as it was left, when that is over.
  func followToolbarState() {
    // Until the page is ready the width is not followed, and a window opened narrow is never laid out again by itself.
    followWidth()
    if MacShell.shared.toolbarState.isBare {
      if isSidebarVisible { split.hide(.primary) }
    } else if isSidebarDue {
      // Shown under a sheet on its way out, it is not tied to the toolbar, which then draws the title over it.
      guard !isCovered else {
        DispatchQueue.main.asyncAfter(deadline: .now() + MacMetrics.sheetRetry) { [weak self] in self?.followToolbarState() }
        return
      }
      if MacShell.shared.isSidebarKnown { split.show(.primary) } else { setSidebar(isVisible: true) }
    }
    applyToolbarState()
  }

  private func mendToolbarLater() {
    guard !isTyingToolbar, isCovered else { return }
    isTyingToolbar = true
    tieToolbarToSidebar()
  }

  // Going Light or Dark, or resized, under a sheet or a popover, AppKit lets the toolbar go of the sidebar and draws the title over the chats list.
  // Laying the sidebar out once the sheet has gone ties them again.
  private func tieToolbarToSidebar() {
    guard !isCovered else {
      DispatchQueue.main.asyncAfter(deadline: .now() + MacMetrics.sheetRetry) { [weak self] in self?.tieToolbarToSidebar() }
      return
    }
    isTyingToolbar = false
    split.view.setNeedsLayout()
  }

  func applyToolbarState() {
    #if targetEnvironment(macCatalyst)
      let state = MacShell.shared.toolbarState
      guard let scene = view.window?.windowScene else { return }
      scene.title = state.title
      // Left to itself the title bar would name the app where the page has no title.
      scene.titlebar?.titleVisibility = state.title.isEmpty ? .hidden : .visible
      guard !isToolbarFilling, let toolbar = scene.titlebar?.toolbar else { return }
      toolbar.showDefaultItems()
      allButtons.forEach(dress)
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
    // Share and New Chat. From macOS 26 a group lies on one piece of glass and what stands beside it on its own.
    private static let actions = NSToolbarItem.Identifier("quock.actions")

    private var actionButtons: [MacMenuNode] { MacShell.shared.toolbarState.buttons.filter { $0.children == nil } }
    private var menuButtons: [MacMenuNode] { MacShell.shared.toolbarState.buttons.filter { $0.children != nil } }

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
      let state = MacShell.shared.toolbarState
      if state.isBare { return [] }
      return [.flexibleSpace, .toggleSidebar, .primarySidebarTrackingSeparatorItemIdentifier, .flexibleSpace]
        + (actionButtons.isEmpty ? [] : [Self.actions]) + menuButtons.map { NSToolbarItem.Identifier($0.id ?? "") }
    }

    func toolbarWillAddItem(_ notification: Notification) {
      guard isToolbarFilling else { return }
      isToolbarFilling = false
      // What the page asked for meanwhile.
      DispatchQueue.main.async { self.applyToolbarState() }
    }

    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
      toolbarDefaultItemIdentifiers(toolbar)
    }

    func toolbar(
      _ toolbar: NSToolbar, itemForItemIdentifier identifier: NSToolbarItem.Identifier,
      willBeInsertedIntoToolbar flag: Bool
    ) -> NSToolbarItem? {
      if identifier == Self.actions {
        let group = NSToolbarItemGroup(itemIdentifier: identifier)
        group.subitems = actionButtons.map { button in
          let item = NSToolbarItem(itemIdentifier: NSToolbarItem.Identifier(button.id ?? ""))
          item.target = self
          item.action = #selector(buttonPressed(_:))
          prepare(item)
          return item
        }
        group.visibilityPriority = .high
        return group
      }
      let item = MacMenuToolbarItem(itemIdentifier: identifier)
      item.showsIndicator = false
      prepare(item)
      return item
    }

    // Every button, the grouped ones too.
    private var allButtons: [NSToolbarItem] {
      let items = view.window?.windowScene?.titlebar?.toolbar?.items ?? []
      return items.flatMap { ($0 as? NSToolbarItemGroup)?.subitems ?? [$0] }
    }

    func toolbarItem(_ id: String) -> NSToolbarItem? { allButtons.first { $0.itemIdentifier.rawValue == id } }

    private func prepare(_ item: NSToolbarItem) {
      item.isBordered = true
      item.autovalidates = false
      dress(item)
    }

    private func dress(_ item: NSToolbarItem) {
      guard let button = button(of: item.itemIdentifier) else { return }
      item.dress(as: button)
      (item as? MacMenuToolbarItem)?.show(button, style: traitCollection.userInterfaceStyle)
    }

    private func button(of identifier: NSToolbarItem.Identifier) -> MacMenuNode? {
      MacShell.shared.toolbarState.buttons.first { $0.id == identifier.rawValue }
    }

    @objc private func buttonPressed(_ sender: NSToolbarItem) {
      MacShell.shared.send(sender.itemIdentifier.rawValue)
    }
  }
#endif
