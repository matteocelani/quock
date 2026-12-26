import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { SizeChip } from "@/components/models/FamilyCard";

// Lucide ships its icon files as ESM, which Jest does not transform here; a glyph draws nothing under test.
jest.mock("lucide-react-native/icons/check", () => (): null => null);
jest.mock("@/components/models/ProviderLogo", () => ({ ProviderLogo: (): null => null }));
jest.mock("@/components/models/ChipMenu", () => ({ useAnchorRef: (): { current: null } => ({ current: null }) }));
jest.mock("@/components/patterns/Section", () => ({ Section: (): null => null }));
jest.mock("@/components/patterns/InlineNote", () => ({ InlineNote: (): null => null }));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> => new Proxy({}, { get: (): string => "#000000" }),
}));
jest.mock("@/lib/hooks/useHaptics", () => ({
  useHaptics: (): Record<string, () => void> => ({ light: jest.fn(), medium: jest.fn() }),
}));

describe("SizeChip for a build the engine refused", () => {
  it("says why and draws no progress, as plain information", () => {
    render(<SizeChip label="e2b" state="unsupported" percent={42} testID="chip" />);
    const chip = screen.getByTestId("chip");
    expect(chip.props.accessibilityLabel).toBe("e2b, can't run on this device");
    expect(chip.props.accessibilityRole).toBeUndefined();
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it("keeps its menu without posing as a button", () => {
    const cancel = jest.fn();
    render(
      <SizeChip
        label="e2b"
        state="unsupported"
        onLongPress={jest.fn()}
        actions={[{ label: "Cancel Download…", icon: (): null => null, onPress: cancel } as never]}
      />,
    );
    const chip = screen.getByRole("text", { name: "e2b, can't run on this device" });
    expect(chip.props.accessibilityActions).toEqual([{ name: "menu-0", label: "Cancel Download…" }]);
    fireEvent(chip, "accessibilityAction", { nativeEvent: { actionName: "menu-0" } });
    expect(cancel).toHaveBeenCalled();
  });
});
