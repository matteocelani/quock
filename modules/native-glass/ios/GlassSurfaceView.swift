import ExpoModulesCore
import UIKit

// One glass shape. React children mount inside the effect's content view, so an interactive glass sees the touches.
class GlassSurfaceView: ExpoView {
  var variant = "regular"
  var isInteractive = false
  var glassTint: UIColor?
  var cornerRadius: CGFloat = 0

  private let effectView = UIVisualEffectView(effect: nil)
  private var appliedKey = ""
  private var isMounted = false
  // Glass first drawn while an ancestor is fully transparent (the first frame of a fade-in, as MenuLayer and the toasts
  // open) stays blank for good, so the material waits for the first frame in which the view can actually be seen.
  private var visibilityLink: CADisplayLink?
  private var waitedFrames = 0
  // Past about two seconds of waiting the check drops to a few frames a second: glass kept hidden for long costs nothing.
  private static let eagerWaitFrames = 120
  private static let idleWaitFps: Float = 4
  // Below this an ancestor draws nothing, so the material would start blank; the system's own transition length.
  private static let invisibleOpacity: CGFloat = 0.01
  private static let materializeSeconds = 0.35
  private let edgelessScrolls = NSHashTable<UIScrollView>.weakObjects()
  // The ancestors this view was under while they drew nothing, see clearStaleHiding.
  private let unseenAncestors = NSHashTable<UIView>.weakObjects()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = false
    effectView.frame = bounds
    addSubview(effectView)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    effectView.frame = bounds
    applyCorners()
    isMounted = true
    applyEffect()
  }

  // UIKit creates the effect reliably during layout; reattachment needs a fresh pass even when geometry is unchanged.
  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil {
      isMounted = false
      appliedKey = ""
      stopWaiting()
      effectView.effect = UIVisualEffect()
      // React Native reuses its scroll views: the next owner gets the system's edges back.
      edgelessScrolls.allObjects.forEach { setScrollEdges(of: $0, isHidden: false) }
      edgelessScrolls.removeAllObjects()
      unseenAncestors.removeAllObjects()
    } else {
      // Noted here too: a fade can pass the threshold between this moment and the first layout.
      _ = isVisibleOnScreen()
      setNeedsLayout()
    }
  }

  // A later change of material (a disabled orb losing its press response) is the system's own animated transition.
  func applyEffect() {
    guard isMounted else { return }
    let key = "\(variant)|\(isInteractive)|\(String(describing: glassTint))"
    // Props that settle back on what is already drawn end any wait a change in between started.
    guard key != appliedKey else {
      stopWaiting()
      applyCorners()
      return
    }
    guard window != nil, bounds.width > 0, bounds.height > 0, isVisibleOnScreen() else {
      waitForVisibility()
      return
    }
    stopWaiting()
    let isFirst = appliedKey.isEmpty
    if isFirst {
      hideScrollEdges(in: effectView.contentView)
      clearStaleHiding()
    }
    appliedKey = key
    let effect = makeEffect()
    if isFirst {
      effectView.effect = effect
    } else {
      // Clearing first keeps UIKit from retaining the previous material or interactivity during the replacement.
      effectView.effect = UIVisualEffect()
      UIView.animate(withDuration: Self.materializeSeconds) { [weak self] in self?.effectView.effect = effect }
    }
    applyCorners()
  }

  // From iOS 26 a scroll view blurs its own edges. Inside glass that blur spread over the content and stayed (iOS 27).
  private func hideScrollEdges(in view: UIView) {
    if let scroll = view as? UIScrollView {
      setScrollEdges(of: scroll, isHidden: true)
      edgelessScrolls.add(scroll)
    }
    view.subviews.forEach(hideScrollEdges)
  }

  private func setScrollEdges(of scroll: UIScrollView, isHidden: Bool) {
    #if compiler(>=6.2)
    guard #available(iOS 26.0, *) else { return }
    for edge in [scroll.topEdgeEffect, scroll.bottomEdgeEffect, scroll.leftEdgeEffect, scroll.rightEdgeEffect] {
      edge.isHidden = isHidden
    }
    #endif
  }

  // Seen this frame: no ancestor hidden or at zero opacity, an in-flight opacity animation included.
  private func isVisibleOnScreen() -> Bool {
    var isVisible = true
    var view: UIView? = self
    while let current = view {
      let shown = current.layer.presentation()?.opacity ?? current.layer.opacity
      if current.isHidden || current.alpha <= Self.invisibleOpacity || CGFloat(shown) <= Self.invisibleOpacity {
        unseenAncestors.add(current)
        isVisible = false
      }
      view = current.superview
    }
    return isVisible
  }

  // UIKit marks what enters the window under a see-through ancestor as hidden, and draws no glass there. React Native
  // fades the layer, which never lifts the mark; hiding and showing that ancestor in one go does, with nothing seen.
  private func clearStaleHiding() {
    for ancestor in unseenAncestors.allObjects where !ancestor.isHidden {
      ancestor.isHidden = true
      ancestor.isHidden = false
    }
    unseenAncestors.removeAllObjects()
  }

  private func waitForVisibility() {
    guard visibilityLink == nil, window != nil else { return }
    waitedFrames = 0
    let link = CADisplayLink(target: self, selector: #selector(checkVisibility))
    link.add(to: .main, forMode: .common)
    visibilityLink = link
  }

  @objc private func checkVisibility() {
    guard window != nil else {
      stopWaiting()
      return
    }
    waitedFrames += 1
    if waitedFrames == Self.eagerWaitFrames {
      visibilityLink?.preferredFrameRateRange = CAFrameRateRange(
        minimum: Self.idleWaitFps, maximum: Self.idleWaitFps, preferred: Self.idleWaitFps)
    }
    if isVisibleOnScreen() { applyEffect() }
  }

  private func stopWaiting() {
    visibilityLink?.invalidate()
    visibilityLink = nil
  }

  private func makeEffect() -> UIVisualEffect? {
    // Below iOS 26 the JS side never mounts this view (isAvailable is false), so there is no material to draw.
    guard #available(iOS 26.0, *) else { return nil }
    let glass = UIGlassEffect(style: variant == "clear" ? .clear : .regular)
    glass.isInteractive = isInteractive
    glass.tintColor = glassTint
    return glass
  }

  private func applyCorners() {
    let radius = min(cornerRadius, min(bounds.width, bounds.height) / 2)
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
      let corner = UICornerRadius(floatLiteral: radius)
      effectView.cornerConfiguration = .corners(
        topLeftRadius: corner, topRightRadius: corner, bottomLeftRadius: corner, bottomRightRadius: corner)
      effectView.clipsToBounds = false
      return
    }
    #endif
    effectView.layer.cornerRadius = radius
    effectView.layer.cornerCurve = .continuous
    effectView.clipsToBounds = false
  }

  override func mountChildComponentView(_ childComponentView: UIView, index: Int) {
    effectView.contentView.insertSubview(childComponentView, at: index)
  }

  override func unmountChildComponentView(_ childComponentView: UIView, index: Int) {
    childComponentView.removeFromSuperview()
  }
}
