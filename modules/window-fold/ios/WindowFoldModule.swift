import ExpoModulesCore
import UIKit

// Tells JS what only UIKit knows of the window: where it bends while an iPhone Duo is half open (a region a view must
// divide around, so the layout never reads the hinge itself), and how an iPad's window sits on the display.
public class WindowFoldModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WindowFold")

    Events("onChange")

    OnCreate {
      WindowFold.shared.onChange = { [weak self] report in
        self?.sendEvent("onChange", report.dictionary)
      }
      DispatchQueue.main.async { WindowFold.shared.start() }
    }

    Function("current") { () -> [String: Any] in
      WindowFold.shared.current.dictionary
    }

    OnDestroy {
      WindowFold.shared.onChange = nil
    }
  }
}

struct WindowReport: Equatable {
  var fold: CGRect?
  // Where content clears the controls iPadOS draws in the corner of a window; 0 when it draws none.
  var controlsTop: CGFloat = 0
  // From the window's bottom edge to the display's, which is what the keyboard's height is counted from.
  var gapBelow: CGFloat = 0

  var dictionary: [String: Any] {
    let band: Any = fold.map {
      ["x": Double($0.minX), "y": Double($0.minY), "width": Double($0.width), "height": Double($0.height)]
    } ?? NSNull()
    return ["fold": band, "controlsTop": Double(controlsTop), "gapBelow": Double(gapBelow)]
  }
}

final class WindowFold {
  static let shared = WindowFold()
  var onChange: ((WindowReport) -> Void)?

  // Written on the main thread and read by the JS thread's first render.
  private let lock = NSLock()
  private var stored = WindowReport()
  var current: WindowReport {
    lock.lock()
    defer { lock.unlock() }
    return stored
  }

  private var keyObserver: NSObjectProtocol?

  func start() {
    if attach() { return }
    guard keyObserver == nil else { return }
    keyObserver = NotificationCenter.default.addObserver(
      forName: UIWindow.didBecomeKeyNotification, object: nil, queue: .main
    ) { [weak self] _ in
      guard let self, self.attach(), let observer = self.keyObserver else { return }
      NotificationCenter.default.removeObserver(observer)
      self.keyObserver = nil
    }
  }

  private func attach() -> Bool {
    guard let window = UIApplication.shared.delegate?.window ?? nil else { return false }
    if window.subviews.contains(where: { $0 is WindowFoldView }) { return true }
    let view = WindowFoldView(frame: window.bounds)
    view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    window.insertSubview(view, at: 0)
    ScrollToTopGuard.attach(to: window)
    return true
  }

  func update(_ next: WindowReport) {
    lock.lock()
    let isSame = next == stored
    stored = next
    lock.unlock()
    if !isSame { onChange?(next) }
  }
}

// An empty view behind the app: UIKit lays it out again whenever the regions it asked for in layoutSubviews change.
final class WindowFoldView: UIView {
  private var lastSizeClasses: [UIUserInterfaceSizeClass] = []
  private var geometryObserver: NSKeyValueObservation?

  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
  }

  required init?(coder: NSCoder) { nil }

  // A window dragged across the display keeps its size, so nothing is laid out again.
  override func didMoveToWindow() {
    super.didMoveToWindow()
    geometryObserver = window?.windowScene?.observe(\.effectiveGeometry) { [weak self] _, _ in
      DispatchQueue.main.async { self?.report() }
    }
  }

  override func safeAreaInsetsDidChange() {
    super.safeAreaInsetsDidChange()
    setNeedsLayout()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    report()
    // Opening the Duo swaps the display under the same window, and with it the ways the window may turn.
    let sizeClasses = [traitCollection.horizontalSizeClass, traitCollection.verticalSizeClass]
    guard sizeClasses != lastSizeClasses else { return }
    lastSizeClasses = sizeClasses
    window?.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
  }

  private func report() {
    guard let window else { return }
    var next = WindowReport()
    // Needs the iOS 27.1 SDK: eas.json pins an image that has it.
    if #available(iOS 27.1, *) {
      next.fold = reservedRegions(kind: .division).first(where: \.isActive)?.frame
    }
    if traitCollection.userInterfaceIdiom == .pad {
      if #available(iOS 26.0, *) {
        let cleared = edgeInsets(for: .safeArea(cornerAdaptation: .vertical)).top
        next.controlsTop = cleared > safeAreaInsets.top ? cleared : 0
      }
      let display = window.screen.coordinateSpace
      next.gapBelow = max(0, display.bounds.maxY - window.convert(window.bounds, to: display).maxY)
    }
    WindowFold.shared.update(next)
  }
}
