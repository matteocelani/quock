import { heroCompactness, homeHeroRoom } from "@/modules/chat/lib/homeHeroRoom";

describe("homeHeroRoom", () => {
  it("ends at the top of the resting composer stack", () => {
    expect(
      homeHeroRoom({
        top: 106,
        composerHeight: 162,
        fieldGrowth: 0,
        disclaimerHeight: 28,
        keyboardHeight: 0,
        keyboardProgress: 0,
        safeBottom: 34,
      }),
    ).toEqual({
      top: 106,
      bottom: 162,
      visibleBottom: 162,
      topShare: 0.5,
    });
  });

  it("ends at the fold on a table, until the keyboard lifts the composer over it", () => {
    const table = { top: 126, composerHeight: 162, fieldGrowth: 0, disclaimerHeight: 28, safeBottom: 34, foldBottom: 495.5 };
    expect(homeHeroRoom({ ...table, keyboardHeight: 0, keyboardProgress: 0 })).toEqual({
      top: 126,
      bottom: 0,
      visibleBottom: 495.5,
      topShare: 0.5,
    });
    // The Duo's keyboard reaches the fold: 162 + 495.5 - 26 - 28 is where the composer stack starts.
    const typing = homeHeroRoom({ ...table, keyboardHeight: 495.5, keyboardProgress: 1 });
    expect(typing.visibleBottom).toBe(603.5);
    expect(typing.bottom).toBe(108);
  });

  it("leans toward the header with the panel open over a strip", () => {
    expect(
      homeHeroRoom({
        top: 106,
        composerHeight: 471,
        fieldGrowth: 0,
        disclaimerHeight: 0,
        keyboardHeight: 0,
        keyboardProgress: 0,
        safeBottom: 34,
        isCrowded: true,
      }).topShare,
    ).toBe(0.25);
  });

  it("rides the keyboard with the card 8pt above it", () => {
    // Card 100 + resting pad 34 over a 336pt keyboard: the card's top sits 444 above the bottom edge.
    expect(
      homeHeroRoom({
        top: 106,
        composerHeight: 134,
        fieldGrowth: 0,
        disclaimerHeight: 0,
        keyboardHeight: 336,
        keyboardProgress: 1,
        safeBottom: 34,
      }).bottom,
    ).toBe(444);
  });

  it("holds the hero while the field grows, but reports where the stack really starts", () => {
    const room = homeHeroRoom({
      top: 106,
      composerHeight: 178,
      fieldGrowth: 44,
      disclaimerHeight: 0,
      keyboardHeight: 336,
      keyboardProgress: 1,
      safeBottom: 34,
    });
    expect(room.bottom).toBe(444);
    expect(room.visibleBottom).toBe(488);
  });

  it("moves in step with the composer on the way, and sinks the disclaimer under the keyboard", () => {
    const at = (keyboardProgress: number): number =>
      homeHeroRoom({
        top: 106,
        composerHeight: 162,
        fieldGrowth: 0,
        disclaimerHeight: 28,
        keyboardHeight: 336,
        keyboardProgress,
        safeBottom: 34,
      }).bottom;
    expect(at(0)).toBe(162);
    expect(at(1)).toBe(444);
    expect(at(0.5)).toBe((162 + 444) / 2);
  });
});

describe("heroCompactness", () => {
  it("follows the keyboard but never leaves the hero's two sizes", () => {
    expect(heroCompactness(0.4, false)).toBe(0.4);
    expect(heroCompactness(1.3, false)).toBe(1);
    expect(heroCompactness(-0.1, false)).toBe(0);
  });

  it("stays compact under the attach panel with the keyboard down", () => {
    expect(heroCompactness(0, true)).toBe(1);
  });
});
