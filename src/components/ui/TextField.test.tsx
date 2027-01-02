// A composer with words in it, when the size of its text changes.

import { render } from "@testing-library/react-native";
import React from "react";
import { StyleSheet, type TextStyle } from "react-native";
import { TextField } from "@/components/ui/TextField";

jest.mock("@/lib/theme/ThemeContext", () => ({ useThemeColors: (): object => ({}) }));
const mockDraw = jest.fn();
// Notes each style the native field is given, in order.
jest.mock("react-native/Libraries/Components/TextInput/TextInput", () => ({
  __esModule: true,
  default: ({ style }: { style: unknown }): null => {
    mockDraw(style);
    return null;
  },
}));

function Composer({ lineHeight }: { lineHeight: number }): React.ReactElement {
  return (
    <TextField value="a draft" onChangeText={jest.fn()} isMultiline lineHeight={lineHeight} paddingY={0} inputStyle={{ lineHeight }} />
  );
}

it("lays the field out once more after the layout that brings the new size", () => {
  const screen = render(<Composer lineHeight={20} />);
  mockDraw.mockClear();
  screen.rerender(<Composer lineHeight={30} />);
  const drawn = mockDraw.mock.calls.map(([style]) => StyleSheet.flatten(style as TextStyle));
  expect(drawn.map(({ lineHeight, minHeight }) => [lineHeight, minHeight])).toEqual([
    [30, 20],
    [30, 30],
  ]);
});
