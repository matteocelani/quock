import { readFileSync } from "fs";

const RN = "node_modules/react-native/React/Base";

describe("Light and Dark changed behind a locked screen", () => {
  const shell = readFileSync("modules/mac-shell/ios/MacShell.swift", "utf8");

  // No gate compiles Swift, and nothing else would notice: the page turned Dark with the texts of Light.
  it("says the theme again as the app leaves the background, in React Native's own words", () => {
    expect(shell).toContain("selector: #selector(sayStyle(_:)), name: UIScene.willEnterForegroundNotification");
    const constants = readFileSync(`${RN}/RCTConstants.m`, "utf8");
    const valueOf = (name: string): string | undefined => new RegExp(`const ${name} = @"([^"]+)"`).exec(constants)?.[1];
    expect(shell).toContain(`Notification.Name("${valueOf("RCTUserInterfaceStyleDidChangeNotification")}")`);
    expect(shell).toContain(`["${valueOf("RCTUserInterfaceStyleDidChangeNotificationTraitCollectionKey")}": window.traitCollection]`);
  });

  it("is still needed: React Native drops the change in the background", () => {
    const surface = readFileSync(`${RN}/Surface/SurfaceHostingView/RCTSurfaceHostingView.mm`, "utf8");
    expect(/traitCollectionDidChange[\s\S]*?UIApplicationStateBackground\) \{\s*return;/.test(surface)).toBe(true);
  });
});
