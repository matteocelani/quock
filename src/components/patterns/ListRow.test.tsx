import { render, screen } from "@testing-library/react-native";
import React from "react";
import { View } from "react-native";
import { ListRow } from "@/components/patterns/ListRow";

let mockIsLarge = false;
let mockWidth = 402;

jest.mock("lucide-react-native/icons/arrow-up-right", () => (): null => null);
jest.mock("lucide-react-native/icons/chevron-right", () => (): null => null);
jest.mock("lucide-react-native/icons/chevrons-up-down", () => (): null => null);
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> => new Proxy({}, { get: (): string => "#000000" }),
}));
jest.mock("@/lib/device/textScale", () => ({
  useTextScale: (): { isLarge: boolean } => ({ isLarge: mockIsLarge }),
}));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): { window: { width: number } } => ({ window: { width: mockWidth } }),
}));
jest.mock("@/lib/hooks/useHaptics", () => ({
  useHaptics: (): Record<string, () => void> => ({ light: jest.fn(), medium: jest.fn() }),
}));

function renderRow(): void {
  render(<ListRow label="Haptics" renderGlyph={() => <View testID="glyph" />} trailing={<View testID="switch" />} />);
}

describe("a settings row's icon tile", () => {
  it.each([
    { name: "a phone page", isLarge: false, width: 402, hasGlyph: true },
    { name: "a phone page at accessibility sizes", isLarge: true, width: 402, hasGlyph: true },
    { name: "a narrow card", isLarge: false, width: 315, hasGlyph: true },
    { name: "a narrow card at accessibility sizes", isLarge: true, width: 315, hasGlyph: false },
  ])("on $name", ({ isLarge, width, hasGlyph }) => {
    mockIsLarge = isLarge;
    mockWidth = width;
    renderRow();
    expect(screen.queryByTestId("glyph") !== null).toBe(hasGlyph);
    expect(screen.getAllByTestId("switch")).toHaveLength(1);
  });
});
