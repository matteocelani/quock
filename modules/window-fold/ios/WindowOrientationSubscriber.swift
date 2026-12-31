import ExpoModulesCore
import UIKit

// A compact iPhone window stays upright, as its screens are drawn; an iPad and an open iPhone Duo turn freely. The
// Info.plist cannot say this, since both kinds of iPhone share one list.
public class WindowOrientationSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    supportedInterfaceOrientationsFor window: UIWindow?
  ) -> UIInterfaceOrientationMask {
    if UIDevice.current.userInterfaceIdiom == .pad { return .all }
    return window?.traitCollection.horizontalSizeClass == .regular ? .allButUpsideDown : .portrait
  }
}
