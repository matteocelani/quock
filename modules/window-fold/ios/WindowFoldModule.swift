import ExpoModulesCore
import UIKit

// Tells JS where the window bends while an iPhone Duo is half open, and null everywhere else. UIKit reports the fold as a
// region a view must divide around, so the layout never reads the hinge itself.
public class WindowFoldModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WindowFold")

    Events("onChange")

    OnCreate {
      WindowFold.shared.onChange = { [weak self] fold in
        self?.sendEvent("onChange", ["fold": fold ?? NSNull()])
      }
      DispatchQueue.main.async { WindowFold.shared.start() }
    }

    Function("current") { () -> [String: Double]? in
      WindowFold.shared.current
    }

    OnDestroy {
      WindowFold.shared.onChange = nil
    }
  }
}

final class WindowFold {
  static let shared = WindowFold()
  var onChange: (([String: Double]?) -> Void)?

  // Written on the main thread and read by the JS thread's first render.
  private let lock = NSLock()
  private var stored: [String: Double]?
  var current: [String: Double]? {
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
    return true
  }

  func update(_ fold: CGRect?) {
    let next = fold.map {
      ["x": Double($0.minX), "y": Double($0.minY), "width": Double($0.width), "height": Double($0.height)]
    }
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

  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
  }

  required init?(coder: NSCoder) { nil }

  override func layoutSubviews() {
    super.layoutSubviews()
    if #available(iOS 27.1, *) {
      WindowFold.shared.update(reservedRegions(kind: .division).first(where: \.isActive)?.frame)
    }
    // Opening the Duo swaps the display under the same window, and with it the ways the window may turn.
    let sizeClasses = [traitCollection.horizontalSizeClass, traitCollection.verticalSizeClass]
    guard sizeClasses != lastSizeClasses else { return }
    lastSizeClasses = sizeClasses
    window?.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
  }
}
