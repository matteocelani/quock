import { composerKeyboardLift } from "@/lib/device/keyboardLift";

describe("composerKeyboardLift", () => {
  it("is nothing with the keyboard down", () => {
    expect(composerKeyboardLift(0, 34)).toBe(0);
  });

  it("gives back the resting pad above the minimum", () => {
    expect(composerKeyboardLift(336, 34)).toBe(310);
    expect(composerKeyboardLift(336, 0)).toBe(336);
  });
});
