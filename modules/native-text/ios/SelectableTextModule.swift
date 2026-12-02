import ExpoModulesCore

// One UITextView per run of consecutive text blocks, so the system owns selection, handles and the edit menu.
// React Native's own <Text selectable> is swallowed inside the message list on Fabric, which is why this exists.
public class SelectableTextModule: Module {
  public func definition() -> ModuleDefinition {
    Name("QuockSelectableText")

    View(SelectableTextView.self) {
      Events("onMenuAction", "onLinkPress", "onLinkShare", "onContentSize")

      // The whole document as JSON: blocks, the style table and the colors all come from the JS design tokens.
      Prop("payload") { (view: SelectableTextView, value: String) in
        view.apply(json: value)
      }

      // Dev previews only: selects a range so the handles can be compared with the frame without a long-press.
      Prop("previewSelection") { (view: SelectableTextView, value: [Int]?) in
        view.previewSelection(value)
      }
    }
  }
}
