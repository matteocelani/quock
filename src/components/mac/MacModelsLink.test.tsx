// A link to the Models view of older builds: it opens the window and leaves the chats where the page was.

import { render } from "@testing-library/react-native";
import React from "react";
import { MacModelsLink } from "@/components/mac/MacModelsLink";

const mockOpenModels = jest.fn();
const mockBack = jest.fn();
jest.mock("@/lib/mac/macShell", () => ({ macShell: { openModels: (): void => mockOpenModels() } }));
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
