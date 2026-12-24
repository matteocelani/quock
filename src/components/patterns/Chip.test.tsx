import { render, screen } from "@testing-library/react-native";
import Globe from "lucide-react-native/icons/globe";
import React from "react";
import { Chip } from "@/components/patterns/Chip";

// Lucide ships its icon files as ESM, which Jest does not transform here; a glyph draws nothing under test.
jest.mock("lucide-react-native/icons/check", () => (): null => null);
jest.mock("lucide-react-native/icons/chevron-down", () => (): null => null);
jest.mock("lucide-react-native/icons/chevron-right", () => (): null => null);
jest.mock("lucide-react-native/icons/globe", () => (): null => null);
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> =>
    new Proxy({}, { get: (): string => "#000000" }),
}));
jest.mock("@/lib/hooks/useHaptics", () => ({
  useHaptics: (): Record<string, () => void> => ({
    light: jest.fn(),
    medium: jest.fn(),
  }),
}));

describe("Chip roles", () => {
  it("announces a pressable filter as a switch with its state", () => {
    render(<Chip label="Vision" isOn onPress={jest.fn()} testID="chip" />);
    const chip = screen.getByTestId("chip");
    expect(chip.props.accessibilityRole).toBe("switch");
    expect(chip.props.accessibilityState).toMatchObject({ checked: true });
  });

  it("announces a pressable segment as a switch with its state", () => {
    render(<Chip variant="segment" label="Vision" onPress={jest.fn()} testID="chip" />);
    const chip = screen.getByTestId("chip");
    expect(chip.props.accessibilityRole).toBe("switch");
    expect(chip.props.accessibilityState).toMatchObject({ checked: false });
  });

  it("announces a pressable source as a button, never a switch", () => {
    render(
      <Chip
        variant="source"
        icon={Globe}
        label="example.com"
        onPress={jest.fn()}
        testID="chip"
      />,
    );
    const chip = screen.getByTestId("chip");
    expect(chip.props.accessibilityRole).toBe("button");
    expect(chip.props.accessibilityState?.checked).toBeUndefined();
    expect(chip.props.accessibilityLabel).toBe("example.com");
  });
});
