import { act, render, screen } from "@testing-library/react-native";
import React from "react";
import { View } from "react-native";
import { MacTabStop } from "@/components/mac/MacTabStop";
import { moveTab } from "@/components/mac/tabOrder";
import type { MacKeysProps } from "@/lib/mac/MacKeys";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

let mockKeys: MacKeysProps;
const mockFocus = jest.fn();
jest.mock("@/lib/mac/macShell", () => ({ macShell: { isKeyboardNavigationOn: (): boolean => true } }));
jest.mock("@/lib/mac/MacKeys", () => ({
  MacKeys: (props: MacKeysProps) => {
    mockKeys = props;
    (props.ref as React.RefObject<object>).current = { focus: mockFocus };
    return props.children;
  },
}));

describe("a button of the composer for the keyboard", () => {
  const onPress = jest.fn();
  const view = (isDisabled: boolean): React.ReactElement => (
    <MacTabStop stop="send" onPress={onPress} radius={14} isDisabled={isDisabled}>
      <View />
    </MacTabStop>
  );
  const composerFocus = (): number => useMacWindowStore.getState().composerFocus;
  beforeEach(() => jest.clearAllMocks());

  it("takes the keyboard, shows the ring and is pressed with Space", () => {
    render(view(false));
    moveTab("model", false);
    expect(mockFocus).toHaveBeenCalledTimes(1);
    act(() => mockKeys.onFocusChange?.(true));
    expect(screen.getByTestId("tab-ring-send")).toBeTruthy();
    act(() => mockKeys.onKey("space"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("gives the keyboard back to the text with Escape, and when it dims", () => {
    const { rerender } = render(view(false));
    const before = composerFocus();
    act(() => mockKeys.onFocusChange?.(true));
    act(() => mockKeys.onKey("escape"));
    expect(composerFocus()).toBe(before + 1);
    rerender(view(true));
    expect(composerFocus()).toBe(before + 2);
    moveTab("model", false);
    expect(mockFocus).not.toHaveBeenCalled();
  });

  it("gives the keyboard back to the text when it goes away with it, as Search does for a model without it", () => {
    const before = composerFocus();
    render(view(false)).unmount();
    expect(composerFocus()).toBe(before);
    const { unmount } = render(view(false));
    act(() => mockKeys.onFocusChange?.(true));
    unmount();
    expect(composerFocus()).toBe(before + 1);
  });
});
