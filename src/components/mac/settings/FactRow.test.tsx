import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { FactField } from "@/components/mac/settings/FactRow";

jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): object => ({}),
}));

it("saves what the field holds at Return, even a letter the state has not seen", () => {
  const onSave = jest.fn(() => Promise.resolve(true));
  render(<FactField initialText="Likes te" label="Edit Memory" onSave={onSave} onClose={jest.fn()} />);
  fireEvent(screen.getByTestId("settings-fact-field"), "submitEditing", { nativeEvent: { text: "Likes tea" } });
  expect(onSave.mock.calls).toEqual([["Likes tea"]]);
});
