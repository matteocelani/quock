import ExpoModulesCore
import UIKit

// The system's own Liquid Glass (iOS 26+): refraction, merging and the press response come from UIKit, not a recipe.
// Below iOS 26 the module reports itself unavailable and the JS side keeps its blur recipe.
public class GlassSurfaceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("QuockGlassSurface")

    Function("isAvailable") { () -> Bool in
      guard #available(iOS 26.0, *) else { return false }
      // Some iOS 26 beta runtimes expose the version but crash in the initializer without this API check.
      guard let glassEffectClass = NSClassFromString("UIGlassEffect") as? NSObject.Type else { return false }
      return glassEffectClass.responds(to: Selector(("effectWithStyle:")))
    }

    View(GlassSurfaceView.self) {
      Prop("variant") { (view: GlassSurfaceView, value: String?) in
        view.variant = value ?? "regular"
      }
      Prop("isInteractive") { (view: GlassSurfaceView, value: Bool?) in
        view.isInteractive = value ?? false
      }
      Prop("glassTint") { (view: GlassSurfaceView, value: UIColor?) in
        view.glassTint = value
      }
      Prop("cornerRadius") { (view: GlassSurfaceView, value: Double?) in
        view.cornerRadius = CGFloat(value ?? 0)
      }
      OnViewDidUpdateProps { (view: GlassSurfaceView) in
        view.applyEffect()
      }
    }
  }
}
