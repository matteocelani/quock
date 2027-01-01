import ExpoModulesCore
import UIKit

public class MacShellModule: Module {
  private var accentObserver: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("MacShell")

    Events("onCommand", "onSidebar", "onSegment", "onPane", "onWindow", "onFront", "onAccent")

    OnCreate {
      MacShell.shared.onEvent = { [weak self] name, body in self?.sendEvent(name, body) }
      self.accentObserver = NotificationCenter.default.addObserver(
        forName: Notification.Name("NSSystemColorsDidChangeNotification"), object: nil, queue: .main
      ) { [weak self] _ in self?.sendEvent("onAccent", ["colors": Self.accentColors()]) }
    }

    OnDestroy {
      MacShell.shared.onEvent = nil
      if let observer = self.accentObserver { NotificationCenter.default.removeObserver(observer) }
    }

    Function("setMenus") { (json: String) in
      guard let groups = MacMenuNode.decode(json, as: [MacMenuGroup].self) else { return }
      DispatchQueue.main.async {
        MacCommandKeys.watch()
        MacShell.shared.setMenus(groups)
      }
    }

    Function("setToolbar") { (json: String) in
      guard let state = MacMenuNode.decode(json, as: MacToolbarState.self) else { return }
      DispatchQueue.main.async { MacShell.shared.setToolbar(state) }
    }

    // What `onWindow` says at each change: the system can bring windows back before JS listens.
    AsyncFunction("getWindows") { () -> [String: Any] in MacShell.shared.windows }.runOnQueue(.main)

    Function("setSidebarVisible") { (isVisible: Bool) in
      DispatchQueue.main.async { MacShell.shared.mainWindow?.setSidebar(isVisible: isVisible) }
    }

    AsyncFunction("getSidebar") { () -> [String: Any]? in
      MacShell.shared.mainWindow?.currentSidebar()
    }.runOnQueue(.main)

    Function("setSettingsPanes") { (json: String, selected: String) in
      guard let panes = MacMenuNode.decode(json, as: [MacMenuNode].self) else { return }
      DispatchQueue.main.async {
        MacSettingsSceneDelegate.panes = panes
        MacSettingsSceneDelegate.selectedPane = selected
        MacSettingsSceneDelegate.current?.applyPanes()
      }
    }

    Function("setSettingsHeight") { (height: Double) in
      DispatchQueue.main.async { MacSettingsSceneDelegate.current?.setHeight(CGFloat(height)) }
    }

    Function("isFront") { MacShell.shared.isFront }

    // System Settings › Keyboard › Keyboard navigation, as AppKit reads it; the setting is off while it has no value.
    Function("isKeyboardNavigationOn") { UserDefaults.standard.integer(forKey: "AppleKeyboardUIMode") & 2 != 0 }

    // JS has registered the side windows' surfaces.
    Function("surfacesAreNamed") { DispatchQueue.main.async { MacShell.shared.surfacesAreNamed() } }

    Function("openSettings") { DispatchQueue.main.async { MacShell.shared.open(.settings) } }

    Function("closeSettings") { DispatchQueue.main.async { MacShell.shared.close(.settings) } }

    Function("openModels") { DispatchQueue.main.async { MacShell.shared.open(.models) } }

    Function("closeModels") { DispatchQueue.main.async { MacShell.shared.close(.models) } }

    Function("setModelsToolbar") { (json: String) in
      guard let state = MacMenuNode.decode(json, as: MacToolbarState.self) else { return }
      DispatchQueue.main.async {
        MacModelsSceneDelegate.toolbarState = state
        MacModelsSceneDelegate.current?.applyToolbarState()
      }
    }

    Function("openMain") { DispatchQueue.main.async { MacShell.shared.openMain() } }

    AsyncFunction("showAlert") { (json: String, window: String, promise: Promise) in
      guard let alert = MacMenuNode.decode(json, as: MacAlert.self), alert.show(over: window, then: promise.resolve) else {
        promise.resolve(MacAlert.unanswered)
        return
      }
    }.runOnQueue(.main)

    AsyncFunction("accentColors") { () -> [String: String] in Self.accentColors() }.runOnQueue(.main)

    Function("physicalMemory") { () -> Double in Double(ProcessInfo.processInfo.physicalMemory) }

    // The system's save panel, for a picture out of a chat.
    Function("exportFile") { (url: URL) in
      DispatchQueue.main.async {
        MacShell.shared.mainWindow?.present(UIDocumentPickerViewController(forExporting: [url], asCopy: true), animated: true)
      }
    }

    Function("share") { (text: String?, url: URL?) in
      DispatchQueue.main.async { MacShell.shared.share(text: text, url: url) }
    }

    View(MacControlView.self) {
      Events("onItemPress", "onHover", "onContextMenu")
      Prop("menu") { (view: MacControlView, json: String?) in view.setMenu(json) }
      Prop("contextMenu") { (view: MacControlView, json: String?) in view.setContextMenu(json) }
      Prop("tooltip") { (view: MacControlView, text: String?) in view.setTooltip(text) }
      Prop("isDisabled") { (view: MacControlView, value: Bool?) in view.setDisabled(value ?? false) }
      AsyncFunction("openMenu") { (view: MacControlView) in view.openMenu() }
    }

    View(MacKeysView.self) {
      ViewName("MacKeys")
      Events("onKey", "onFocusChange", "onType")
      Prop("keys") { (view: MacKeysView, keys: [String]?) in view.keys = keys ?? [] }
      Prop("isFocusable") { (view: MacKeysView, value: Bool?) in view.isFocusable = value ?? false }
      Prop("hasAutoFocus") { (view: MacKeysView, value: Bool?) in view.hasAutoFocus = value ?? false }
      AsyncFunction("focus") { (view: MacKeysView) in view.takeFocus() }
    }
  }

  // The accent the person picked in System Settings, as CSS colours for both appearances.
  private static func accentColors() -> [String: String] {
    func css(_ style: UIUserInterfaceStyle) -> String {
      var (red, green, blue): (CGFloat, CGFloat, CGFloat) = (0, 0, 0)
      let traits = UITraitCollection(userInterfaceStyle: style)
      UIColor.tintColor.resolvedColor(with: traits).getRed(&red, green: &green, blue: &blue, alpha: nil)
      let channels = [red, green, blue].map { Int((min(max($0, 0), 1) * 255).rounded()) }
      return String(format: "#%02X%02X%02X", channels[0], channels[1], channels[2])
    }
    return ["light": css(.light), "dark": css(.dark)]
  }
}
