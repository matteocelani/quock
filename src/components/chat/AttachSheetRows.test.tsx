import { render, screen } from "@testing-library/react-native";
import React from "react";
import { PixelRatio, StyleSheet } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { AttachTile } from "@/components/chat/AttachSheetRows";
import { textScaleCap } from "@/lib/design/tokens/foundation";
import { typeRamp } from "@/lib/design/tokens/type";

jest.mock("@/components/patterns/Row", () => ({ Row: "Row" }));
jest.mock("@/components/ui/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/ui/Pressable", () => ({ Pressable: "Pressable" }));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): object => ({}),
}));

describe("AttachTile", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  // A box as tall as its line loses a hair to pixel snapping, and the word then shrinks to nothing.
  it.each([
    ["its usual size", 1, 1],
    ["the size its word stops growing at", 3, textScaleCap.control],
  ])(
    "gives the word more height than its line at %s",
    (_name, fontScale, drawnScale) => {
      jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(fontScale);
      render(
        <AttachTile
          icon={"Icon" as unknown as LucideIcon}
          label="Camera"
          onPress={jest.fn()}
        />,
      );
      const style = StyleSheet.flatten(screen.getByText("Camera").props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(
        typeRamp.subhead.lineHeight * drawnScale + 1,
      );
    },
  );
});
