import { composerKeyboardLift } from "@/lib/device/keyboardLift";
import { homeHeroRoom } from "@/modules/chat/lib/homeHeroRoom";

describe("homeHeroRoom", () => {
  it("ends at the top of the resting composer stack", () => {
    expect(homeHeroRoom({ top: 106, composerHeight: 162, fieldGrowth: 0, keyboardHeight: 0, safeBottom: 34 })).toEqual({
      top: 106,
      bottom: 162,
      visibleBottom: 162,
      topShare: 0.5,
    });
  });

  it("leans toward the header with the panel open over a strip", () => {
    expect(homeHeroRoom({ top: 106, composerHeight: 471, fieldGrowth: 0, keyboardHeight: 0, safeBottom: 34, isCrowded: true }).topShare).toBe(0.25);
  });

  it("rides the keyboard with the card 8pt above it", () => {
    // Card 100 + resting pad 34 over a 336pt keyboard: the card's top sits 444 above the bottom edge.
    expect(homeHeroRoom({ top: 106, composerHeight: 134, fieldGrowth: 0, keyboardHeight: 336, safeBottom: 34 }).bottom).toBe(444);
  });

  it("holds the hero while the field grows, but reports where the stack really starts", () => {
    const room = homeHeroRoom({ top: 106, composerHeight: 178, fieldGrowth: 44, keyboardHeight: 336, safeBottom: 34 });
    expect(room.bottom).toBe(444);
    expect(room.visibleBottom).toBe(488);
  });
});

describe("composerKeyboardLift", () => {
  it("is nothing with the keyboard down", () => {
    expect(composerKeyboardLift(0, 34)).toBe(0);
  });

  it("gives back the resting pad above the minimum", () => {
    expect(composerKeyboardLift(336, 34)).toBe(310);
    expect(composerKeyboardLift(336, 0)).toBe(336);
  });
});
