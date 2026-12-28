import { act, renderHook } from "@testing-library/react-native";
import { useKeyboardOwner } from "@/components/chat/useKeyboardOwner";

function setup(): { isOwner: () => boolean; focus: (isFocused: boolean) => void; keyboard: (isVisible: boolean) => void } {
  const { result, rerender } = renderHook(({ isVisible }: { isVisible: boolean }) => useKeyboardOwner(isVisible), {
    initialProps: { isVisible: false },
  });
  return {
    isOwner: () => result.current.isOwner,
    focus: (isFocused) => act(() => result.current.noteFocus(isFocused)),
    keyboard: (isVisible) => rerender({ isVisible }),
  };
}

describe("useKeyboardOwner", () => {
  it("keeps the claim while a hardware keyboard hides the one on screen", () => {
    const owner = setup();
    owner.focus(true);
    owner.keyboard(true);
    owner.keyboard(false);
    expect(owner.isOwner()).toBe(true);
    owner.keyboard(true);
    expect(owner.isOwner()).toBe(true);
  });

  it("keeps the claim when the last hide lands after a new focus", () => {
    const owner = setup();
    owner.focus(true);
    owner.keyboard(true);
    owner.focus(false);
    owner.focus(true);
    owner.keyboard(false);
    owner.keyboard(true);
    expect(owner.isOwner()).toBe(true);
  });

  it("holds through the blur until the keyboard is down, then lets another field have it", () => {
    const owner = setup();
    owner.focus(true);
    owner.keyboard(true);
    owner.focus(false);
    expect(owner.isOwner()).toBe(true);
    owner.keyboard(false);
    expect(owner.isOwner()).toBe(false);
    owner.keyboard(true);
    expect(owner.isOwner()).toBe(false);
  });

  it("lets go on a blur with no keyboard on screen", () => {
    const owner = setup();
    owner.focus(true);
    owner.focus(false);
    owner.keyboard(true);
    expect(owner.isOwner()).toBe(false);
  });
});
