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
    // A large iPhone on its side is regular in width alone; an open Duo is in both.
    let traits = window?.traitCollection
    return traits?.horizontalSizeClass == .regular && traits?.verticalSizeClass == .regular ? .allButUpsideDown : .portrait
  }
}
