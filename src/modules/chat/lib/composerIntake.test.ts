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

  // UIKit stops the app at a tap on a sticker when the view that lists an image cannot take one.
  it("takes the images it lists", () => {
    const source = readFileSync(MODULE, "utf8");
    const container = source.slice(source.indexOf('NSClassFromString("RCTTextInputComponentView")'));
    expect(container).toContain("#selector(getter: UIView.quock_containerPasteConfiguration)");
    expect(container).toContain("#selector(UIPasteConfigurationSupporting.paste(itemProviders:))");
  });
});
