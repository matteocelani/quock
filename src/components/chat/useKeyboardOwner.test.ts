import { act, renderHook } from "@testing-library/react-native";
import { useKeyboardOwner } from "@/components/chat/useKeyboardOwner";

const HEIGHT = 336;
type Handler = (e: { height: number; duration: number }) => void;

jest.mock("react-native-keyboard-controller", () => {
  const handlers: Record<string, Handler> = {};
  return {
    handlers,
    KeyboardController: { isVisible: (): boolean => false },
    KeyboardEvents: {
      addListener: (name: string, handler: Handler): void => {
        handlers[name] = handler;
      },
    },
  };
});

const { handlers } = jest.requireMock<{ handlers: Record<string, Handler> }>("react-native-keyboard-controller");
const emit = (name: string, height: number): void => act(() => handlers[name]?.({ height, duration: 0 }));

interface Owner {
  isOwner: () => boolean;
  focus: (isFocused: boolean) => void;
  announce: (isVisible: boolean) => void;
  keyboard: (isVisible: boolean) => void;
}

function setup(): Owner {
  const { result } = renderHook(() => useKeyboardOwner(true));
  return {
    isOwner: () => result.current.isOwner,
    focus: (isFocused) => act(() => result.current.noteFocus(isFocused)),
    announce: (isVisible) => (isVisible ? emit("keyboardWillShow", HEIGHT) : emit("keyboardWillHide", 0)),
    keyboard: (isVisible) => (isVisible ? emit("keyboardDidShow", HEIGHT) : emit("keyboardDidHide", 0)),
  };
}

describe("useKeyboardOwner", () => {
  afterEach(() => emit("keyboardDidHide", 0));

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

  it("holds when the hide is announced before the blur, in the middle of the rise", () => {
    const owner = setup();
    owner.focus(true);
    owner.announce(true);
    owner.announce(false);
    owner.focus(false);
    expect(owner.isOwner()).toBe(true);
    owner.keyboard(false);
    expect(owner.isOwner()).toBe(false);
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

  it("holds through a blur while the keyboard is still rising, until it is down again", () => {
    const owner = setup();
    owner.focus(true);
    owner.announce(true);
    owner.focus(false);
    expect(owner.isOwner()).toBe(true);
    owner.announce(false);
    expect(owner.isOwner()).toBe(true);
    owner.keyboard(false);
    expect(owner.isOwner()).toBe(false);
  });
});
