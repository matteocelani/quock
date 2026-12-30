import { readFileSync } from "fs";

const MODULE = "modules/composer-intake/ios/ComposerIntakeModule.swift";

function bodyOf(source: string, name: string): string {
  return (
    new RegExp(`func ${name}\\([^{]*\\{([\\s\\S]*?)\\n\\}`).exec(source)?.[1] ??
    ""
  );
}

describe("the native paste probe", () => {
  // No gate compiles Swift: without these checks Paste silently leaves VoiceOver's rotor in every field.
  it("gives assistive technologies the real answer", () => {
    const source = readFileSync(MODULE, "utf8");
    expect(bodyOf(source, "isKeyboardPasteProbe")).toContain(
      "&& !isAssistiveTechnologyRunning()",
    );
    const running = bodyOf(source, "isAssistiveTechnologyRunning");
    expect(running).toContain("UIAccessibility.isVoiceOverRunning");
    expect(running).toContain("UIAccessibility.isSwitchControlRunning");
    expect(running).toContain(
      "AccessibilitySettings.isApplicationAccessibilityEnabled",
    );
  });

  // Without an image among the types it lists, a field freezes the app now and then as its keyboard comes up.
  it("lists an image for every view the keyboard asks", () => {
    const source = readFileSync(MODULE, "utf8");
    expect(bodyOf(source, "addingImages")).toContain("addAcceptableTypeIdentifiers([UTType.png.identifier])");
    expect(source).toContain("#selector(getter: UITextView.quock_pasteConfiguration)");
    expect(source).toContain("#selector(getter: UITextField.quock_pasteConfiguration)");
    expect(source).toContain("#selector(getter: UIView.quock_containerPasteConfiguration)");
    expect(source.match(/addingImages\(to: self\./g)).toHaveLength(3);
  });

  // With the image still listed, a field refuses the text dragged onto it and keeps a picture from the drop on the card.
  it("answers a drag as if no image were listed", () => {
    const source = readFileSync(MODULE, "utf8");
    expect(source.match(/withoutImages \{ quock_canPaste\(itemProviders\) \}/g)).toHaveLength(2);
    expect(source).toContain("#selector(UITextView.quock_canPaste(_:))");
    expect(source).toContain("#selector(UITextField.quock_canPaste(_:))");
    expect(source).toContain("#selector(UIView.quock_containerCanPaste(_:))");
  });

  // UIKit stops the app at a tap on a sticker when the view that lists an image cannot take one.
  it("takes the images React Native's view around a field lists", () => {
    const source = readFileSync(MODULE, "utf8");
    expect(source).toContain("#selector(UIPasteConfigurationSupporting.paste(itemProviders:))");
    expect(source).toContain("#selector(UIView.quock_containerCanPerformAction(_:withSender:))");
    expect(source).toMatch(/func quock_containerPasteItemProviders\([^{]*\{\s*PasteInterceptor\.shared\.take\(itemProviders\)/);
    const container = readFileSync(
      "node_modules/react-native/React/Fabric/Mounting/ComponentViews/TextInput/RCTTextInputComponentView.mm",
      "utf8",
    );
    expect(container).toContain("@implementation RCTTextInputComponentView");
  });
});
