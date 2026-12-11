import ExpoModulesCore

// A wrapper that gives its React children the system context menu (long-press, lifted preview) or, as a primary
// action, a pull-down menu on tap. Symbols are SF Symbols names.
public class ContextMenuModule: Module {
  public func definition() -> ModuleDefinition {
    Name("QuockContextMenu")

    View(ContextMenuView.self) {
      Events("onItemPress")

      Prop("items") { (view: ContextMenuView, value: String) in
        view.apply(itemsJson: value)
      }

      Prop("isPrimary") { (view: ContextMenuView, value: Bool?) in
        view.setPrimary(value ?? false)
      }

      Prop("menuLabel") { (view: ContextMenuView, value: String?) in
        view.setMenuLabel(value)
      }

      Prop("cornerRadius") { (view: ContextMenuView, value: Double?) in
        view.cornerRadius = CGFloat(value ?? 0)
      }
    }
  }
}
