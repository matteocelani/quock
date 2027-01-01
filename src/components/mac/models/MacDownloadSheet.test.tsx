import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { MacDownloadSheet } from "@/components/mac/models/MacDownloadSheet";
import { pretendMac } from "@/lib/device/testMac";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

const mockStart = jest.fn();
let mockConfirm: (() => void) | undefined;
jest.mock("@/components/mac/MacSheet", () => ({
  MacSheet: ({ children, onConfirm }: { children: React.ReactNode; onConfirm?: () => void }): React.ReactNode => {
    mockConfirm = onConfirm;
    return children;
  },
}));
jest.mock("@/components/mac/useOpenLink", () => ({ useOpenLink: (): jest.Mock => jest.fn() }));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): object => ({}),
}));
jest.mock("@/modules/models/hooks/useCreateOllamaModel", () => ({
  useCreateOllamaModel: (): object => ({ start: mockStart, cancel: jest.fn() }),
}));
jest.mock("@/modules/models/hooks/useOllamaModels", () => ({
  useListOllamaModels: (): object => ({ data: [] }),
  useListOllamaSuggestions: (): object => ({ data: undefined }),
}));

describe("the download sheet", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = pretendMac();
    jest.clearAllMocks();
    act(() => useMacModelsStore.getState().openDownload("main"));
  });
  afterEach(() => restore());

  it.each(["", "  ", "https://ollama.com/", "ollama pull --insecure"])("has nothing to download in %p", (text) => {
    render(<MacDownloadSheet />);
    fireEvent.changeText(screen.getByTestId("mac-download-name"), text);
    expect(screen.getByRole("button", { name: "Download" })).toBeDisabled();
    expect(mockConfirm).toBeUndefined();
    fireEvent(screen.getByTestId("mac-download-name"), "submitEditing", { nativeEvent: { text } });
    expect(mockStart).not.toHaveBeenCalled();
    expect(useMacModelsStore.getState().downloads.main.isOpen).toBe(true);
  });

  it("downloads the model a pasted command names", () => {
    render(<MacDownloadSheet />);
    fireEvent.changeText(screen.getByTestId("mac-download-name"), "ollama pull --insecure gemma4:12b");
    expect(screen.getByRole("button", { name: "Download" })).toBeEnabled();
    act(() => mockConfirm?.());
    expect(mockStart).toHaveBeenCalledWith("gemma4:12b");
  });
});
