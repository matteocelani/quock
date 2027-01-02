import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ComposerView } from "@/components/chat/ComposerView";
import { useComposerLift } from "@/components/chat/useComposerLift";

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
jest.mock("lucide-react-native/icons/arrow-up", () => (): null => null);
jest.mock("lucide-react-native/icons/brain", () => (): null => null);
jest.mock("lucide-react-native/icons/circle-dashed", () => (): null => null);
jest.mock("lucide-react-native/icons/globe", () => (): null => null);
jest.mock("lucide-react-native/icons/image-plus", () => (): null => null);
jest.mock("lucide-react-native/icons/pencil", () => (): null => null);
jest.mock("lucide-react-native/icons/plus", () => (): null => null);
jest.mock("lucide-react-native/icons/x", () => (): null => null);
jest.mock("@/components/chat/ComposerFloatingStack", () => ({ ComposerFloatingStack: (): null => null }));
jest.mock("@/components/layout/ScrollEdgeBlur", () => ({ ScrollEdgeBlur: (): null => null }));
jest.mock("@/components/patterns/OrbButton", () => ({ OrbButton: (): null => null }));
jest.mock("@/components/layout/ReadingColumn", () => ({
  ReadingColumn: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
}));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): { insets: { bottom: number } } => ({ insets: { bottom: 34 } }),
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> => new Proxy({}, { get: (): string => "#000000" }),
}));
jest.mock("@/lib/hooks/useHaptics", () => ({ useHaptics: (): Record<string, () => void> => ({ light: jest.fn() }) }));
jest.mock("@/components/ui/useSwap", () => ({ useSwap: (): object => ({ first: {}, second: {} }) }));
jest.mock("@/components/chat/useComposerLift", () => ({ useComposerLift: jest.fn(() => ({})) }));

const { handlers } = jest.requireMock<{ handlers: Record<string, Handler> }>("react-native-keyboard-controller");
const emit = (name: string, height: number): void => act(() => handlers[name]?.({ height, duration: 0 }));
const isLifting = (): boolean | undefined => jest.mocked(useComposerLift).mock.lastCall?.[0];
const noop = (): void => undefined;

function Composer({ isDropTarget }: { isDropTarget: boolean }): React.ReactElement {
  return (
    <ComposerView
      text=""
      onChangeText={noop}
      isEditing={false}
      onStopEdit={noop}
      attachments={[]}
      isTotalTooLarge={false}
      onRemoveAttachment={noop}
      isAttachOpen={false}
      onToggleAttach={noop}
      panel={(): null => null}
      hasWebSearch={false}
      isSearchOn={false}
      onToggleSearch={noop}
      hasThinking={false}
      isThinkingOn={false}
      onToggleThinking={noop}
      isStopMode={false}
      isSendEnabled={false}
      onSend={noop}
      onSubmit={noop}
      isModelMissing={false}
      onPickModel={noop}
      shouldShowDisclaimer={false}
      isDropTarget={isDropTarget}
    />
  );
}

describe("ComposerView", () => {
  it("stays put for another field's keyboard after an image drag took its focused field away", () => {
    render(<Composer isDropTarget={false} />);
    fireEvent(screen.getByTestId("composer-input"), "focus");
    emit("keyboardDidShow", HEIGHT);
    expect(isLifting()).toBe(true);
    screen.rerender(<Composer isDropTarget />);
    expect(isLifting()).toBe(true);
    emit("keyboardDidHide", 0);
    screen.rerender(<Composer isDropTarget={false} />);
    emit("keyboardDidShow", HEIGHT);
    expect(isLifting()).toBe(false);
  });
});
