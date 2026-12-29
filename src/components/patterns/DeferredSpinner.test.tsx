// The loading spinner stays out of a chat's opening: the drawer slides away over a clean page.

import { act, render, screen } from "@testing-library/react-native";
import React from "react";
import { DeferredSpinner } from "@/components/patterns/DeferredSpinner";
import { timingsNamed } from "@/lib/design/tokens";

jest.mock("@/components/ui/Spinner", () => {
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { Spinner: (): React.ReactElement => <View testID="spinner" /> };
});
jest.mock("@/lib/theme/ThemeContext", () => ({ useThemeColors: () => ({ labelSecondary: "#777777" }) }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("a wait that ends with the drawer's slide shows no spinner, a longer one does", () => {
  render(<DeferredSpinner />);
  act(() => jest.advanceTimersByTime(timingsNamed.drawerClose));
  expect(screen.queryByTestId("spinner")).toBeNull();
  act(() => jest.advanceTimersByTime(timingsNamed.routeSpinnerDefer));
  expect(screen.getByTestId("spinner")).toBeTruthy();
});
