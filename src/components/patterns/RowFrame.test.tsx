import { render, screen } from "@testing-library/react-native";
import React from "react";
import { StyleSheet, View } from "react-native";
import { RowFrame } from "@/components/patterns/RowFrame";
import { Text } from "@/components/ui/Text";
import { HAIRLINE_ROOM } from "@/lib/design/sheetMetrics";
import { modelSheetMetrics } from "@/lib/design/tokens";

let mockIsLarge = false;

type TestInstance = ReturnType<typeof screen.getByTestId>;

function hostParent(instance: TestInstance): TestInstance {
  let parent = instance.parent;
  while (parent !== null && typeof parent.type !== "string")
    parent = parent.parent;
  if (parent === null) throw new Error("Expected a host parent");
  return parent;
}

jest.mock("react-native-worklets", () =>
  jest.requireActual("react-native-worklets/src/mock"),
);
jest.mock("react-native-reanimated", () =>
  jest.requireActual("react-native-reanimated/mock"),
);
jest.mock("@/lib/device/textScale", () => ({
  useTextScale: (): { isLarge: boolean } => ({ isLarge: mockIsLarge }),
}));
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

describe("RowFrame", () => {
  beforeEach(() => {
    mockIsLarge = false;
  });

  it("merges selection with the rest of the accessibility state", () => {
    render(
      <RowFrame
        preset="model"
        body={<Text>Model</Text>}
        onPress={jest.fn()}
        isSelected
        accessibilityState={{ expanded: true }}
        accessibilityLabel="Model"
        testID="row"
      />,
    );
    expect(screen.getByTestId("row").props.accessibilityState).toMatchObject({
      selected: true,
      expanded: true,
    });
  });

  it("leaves a noninteractive row's own controls independently focusable", () => {
    render(
      <RowFrame
        body={<Text>Setting</Text>}
        trailing={<View testID="control" />}
        accessibilityLabel="Setting"
        testID="row"
      />,
    );
    const row = screen.getByTestId("row");
    expect(row.props.accessible).toBeUndefined();
    expect(row.props.accessibilityLabel).toBeUndefined();
    expect(screen.getByTestId("control")).toBeTruthy();
  });

  it("moves only the value into the body at accessibility text sizes", () => {
    const makeRow = (): React.ReactElement => (
      <RowFrame
        body={
          <View testID="body">
            <Text>Theme</Text>
          </View>
        }
        value={<Text>System</Text>}
        trailing={<View testID="trailing" />}
      />
    );
    const regular = render(makeRow());
    expect(
      hostParent(screen.getByText("System")) ===
        hostParent(screen.getByTestId("body")),
    ).toBe(false);
    expect(
      hostParent(screen.getByText("System")) ===
        hostParent(screen.getByTestId("trailing")),
    ).toBe(true);

    mockIsLarge = true;
    regular.update(makeRow());
    expect(
      hostParent(screen.getByText("System")) ===
        hostParent(screen.getByTestId("body")),
    ).toBe(true);
    expect(
      hostParent(screen.getByText("System")) ===
        hostParent(screen.getByTestId("trailing")),
    ).toBe(false);
  });

  it("keeps the model hairline on the text column with its drawn padding", () => {
    render(
      <RowFrame
        preset="model"
        separator="inset-to-text"
        leading={<View />}
        body={<View testID="model-body" />}
        onPress={jest.fn()}
      />,
    );
    const frame = hostParent(screen.getByTestId("model-body"));
    expect(frame.props.style).toMatchObject({
      paddingTop: modelSheetMetrics.rowPadTop + HAIRLINE_ROOM,
      borderTopWidth: StyleSheet.hairlineWidth,
    });
  });
});
