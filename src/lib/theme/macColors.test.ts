import { darkColors, lightColors } from "@/lib/design/tokens";
import { macColors } from "@/lib/theme/macColors";

describe("macColors", () => {
  it("puts the shared components on the document page", () => {
    expect(macColors(lightColors, null).background).toBe(lightColors.macContent);
    expect(macColors(darkColors, null).background).toBe(darkColors.macContent);
  });

  it("wears the system accent, and the app's own until it is read", () => {
    const colors = macColors(lightColors, "#A550A7");
    expect([colors.primary, colors.ring, colors.toggleOn]).toEqual(["#A550A7", "#A550A7", "#A550A7"]);
    expect(macColors(lightColors, null).primary).toBe(lightColors.primary);
  });
});
