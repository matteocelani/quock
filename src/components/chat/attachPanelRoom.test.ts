import { renderHook } from "@testing-library/react-native";
import { Keyboard } from "react-native";
import { attachPanelRoom, useKeyboardGivesWay, type AttachPanelSpace } from "@/components/chat/attachPanelRoom";

// A 667pt phone, the header's controls ending at 64.
const PHONE: AttachPanelSpace = { windowHeight: 667, headerBottom: 64, stack: 100, resting: 20, keyboard: 260 };

describe("attachPanelRoom", () => {
  it("is what is left between the header and the composer, over the keyboard", () => {
    expect(attachPanelRoom(PHONE)).toEqual({ height: 243, isKeyboardInTheWay: false });
    expect(attachPanelRoom({ ...PHONE, keyboard: 0 })).toEqual({ height: 483, isKeyboardInTheWay: false });
  });

  it("counts on the keyboard's place when what is left over it cannot show a row of tiles", () => {
    expect(attachPanelRoom({ ...PHONE, stack: 300 })).toEqual({ height: 283, isKeyboardInTheWay: true });
  });

  it("is never negative", () => {
    expect(attachPanelRoom({ ...PHONE, stack: 700 }).height).toBe(0);
    expect(attachPanelRoom({ ...PHONE, stack: 700, keyboard: 0 })).toEqual({ height: 0, isKeyboardInTheWay: false });
  });
});

describe("useKeyboardGivesWay", () => {
  const onClose = jest.fn();
  const dismiss = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => undefined);
  const CLOSED = { isOpen: false, isInTheWay: true, isKeyboardUp: true, onClose };
  beforeEach(() => jest.clearAllMocks());

  it("puts the keyboard away as the panel opens, once, and only when it is in the way", () => {
    const { rerender } = renderHook(useKeyboardGivesWay, { initialProps: { ...CLOSED, isInTheWay: false } });
    rerender({ ...CLOSED, isInTheWay: false, isOpen: true });
    expect(dismiss).not.toHaveBeenCalled();
    rerender(CLOSED);
    expect(dismiss).not.toHaveBeenCalled();
    rerender({ ...CLOSED, isOpen: true });
    rerender({ ...CLOSED, isOpen: true, onClose: jest.fn() });
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes the panel when the field takes the keyboard back", () => {
    const { rerender } = renderHook(useKeyboardGivesWay, { initialProps: CLOSED });
    rerender({ ...CLOSED, isOpen: true });
    rerender({ ...CLOSED, isOpen: true, isInTheWay: false, isKeyboardUp: false });
    expect(onClose).not.toHaveBeenCalled();
    rerender({ ...CLOSED, isOpen: true });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});
