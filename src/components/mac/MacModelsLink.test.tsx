// Links to what is a window on the Mac: each opens it and leaves the chats where the page was.

import { render } from "@testing-library/react-native";
import React from "react";
import { MacModelsLink } from "@/components/mac/MacModelsLink";
import { MacSettingsLink } from "@/components/mac/MacSettingsLink";

const mockOpenModels = jest.fn();
const mockOpenSettings = jest.fn();
const mockBack = jest.fn();
jest.mock("@/lib/mac/macShell", () => ({
  macShell: { openModels: (): void => mockOpenModels(), openSettings: (): void => mockOpenSettings() },
}));
jest.mock("@/components/mac/MacBackToChats", () => ({
  MacBackToChats: (): null => {
    mockBack();
    return null;
  },
}));

describe("MacModelsLink", () => {
  it("opens the Models window once and shows a new chat in its place", () => {
    const screen = render(<MacModelsLink />);
    screen.rerender(<MacModelsLink />);
    expect(mockOpenModels).toHaveBeenCalledTimes(1);
    expect(mockBack).toHaveBeenCalled();
  });
});

describe("MacSettingsLink", () => {
  it("opens the Settings window once", () => {
    const screen = render(<MacSettingsLink />);
    screen.rerender(<MacSettingsLink />);
    expect(mockOpenSettings).toHaveBeenCalledTimes(1);
  });
});
