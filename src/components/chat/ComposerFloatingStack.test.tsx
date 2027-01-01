import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { ComposerFloatingStack, type ComposerFloatingStackProps } from "@/components/chat/ComposerFloatingStack";

let mockKeyboardHeight = 0;

jest.mock("lucide-react-native/icons/arrow-down", () => "ArrowDown");
jest.mock("lucide-react-native/icons/circle-dashed", () => "CircleDashed");
jest.mock("@/components/chat/AttachmentStrip", () => ({ AttachmentStrip: "AttachmentStrip" }));
jest.mock("@/components/layout/FloatingHeader", () => ({ headerCapsuleAnchor: (): object => ({ bottom: 64 }) }));
jest.mock("@/components/layout/ReadingColumn", () => ({ ReadingColumn: "ReadingColumn" }));
jest.mock("@/components/layout/Unfold", () => ({ Unfold: "Unfold" }));
jest.mock("@/components/patterns/OrbButton", () => ({ OrbButton: "OrbButton" }));
jest.mock("@/components/ui/IconButton", () => ({ useIconCircleSize: (): number => 36 }));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): object => ({ window: { height: 667 }, insets: { top: 20 } }),
  useLayoutMetrics: (): object => ({ attachPanelMax: 400 }),
}));
jest.mock("@/lib/device/settledKeyboard", () => ({
  useSettledKeyboard: <T,>(select: (k: { height: number }) => T): T => select({ height: mockKeyboardHeight }),
}));

const panel = jest.fn<null, [number]>(() => null);

function stack(props: Partial<ComposerFloatingStackProps> = {}): React.ReactElement {
  return (
    <ComposerFloatingStack
      panel={panel}
      isPanelOpen={false}
      onClosePanel={jest.fn()}
      attachments={[]}
      isTotalTooLarge={false}
      onRemoveAttachment={jest.fn()}
      card={{ height: 100, barTop: 50, bottomPad: 20, disclaimer: 0 }}
      {...props}
    />
  );
}

const room = (): number | undefined => panel.mock.lastCall?.[0];

describe("the room for the + panel", () => {
  beforeEach(() => {
    mockKeyboardHeight = 0;
  });

  it("leaves out the no-model hint over the panel, with its gap", () => {
    const { rerender } = render(stack());
    const free = room() ?? 0;
    rerender(stack({ onPickModel: jest.fn() }));
    const gap = free - (room() ?? 0);
    expect(gap).toBeGreaterThan(0);
    const hint = screen.UNSAFE_getByProps({ label: "Choose a model to start" }).parent;
    if (hint === null) throw new Error("no hint");
    fireEvent(hint, "layout", { nativeEvent: { layout: { height: 44 } } });
    expect(room()).toBe(free - gap - 44);
  });

  it("leaves out Home's disclaimer, until the keyboard covers it", () => {
    const card = { height: 100, barTop: 50, bottomPad: 20, disclaimer: 30 };
    const { rerender } = render(stack());
    const free = room() ?? 0;
    rerender(stack({ card }));
    expect(room()).toBe(free - 30);
    mockKeyboardHeight = 200;
    rerender(stack());
    const overKeyboard = room();
    rerender(stack({ card }));
    expect(room()).toBe(overKeyboard);
  });
});
