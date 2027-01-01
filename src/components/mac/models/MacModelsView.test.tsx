import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { Alert } from "react-native";
import { MacModelsView } from "@/components/mac/models/MacModelsView";
import { pretendMac } from "@/lib/device/testMac";
import { useOllamaRunsStore } from "@/modules/chat/stores/ollamaRuns.store";
import { asChatId } from "@/lib/types/ids";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

// Lucide ships its icon files as ESM, which Jest does not transform here; a glyph draws nothing under test.
jest.mock("@/components/ui/Icon", () => ({ Icon: (): null => null }));
jest.mock("@/components/mac/models/MacMakerMark", () => ({ MacMakerMark: (): null => null }));
jest.mock("@/components/mac/models/MacModelsFilter", () => ({ MacModelsFilter: (): null => null }));
jest.mock("@/components/mac/models/MacModelDetails", () => ({ MacModelDetails: (): null => null }));
jest.mock("@/components/mac/models/MacCloudModels", () => ({ MacCloudModels: (): null => null }));
jest.mock("@/components/mac/models/MacDownloads", () => ({ MacDownloads: (): null => null }));
jest.mock("@/components/mac/models/MacTableHead", () => ({ MacTableHead: (): null => null }));
jest.mock("lucide-react-native/icons/cloud", () => (): null => null);
jest.mock("lucide-react-native/icons/cpu", () => (): null => null);
jest.mock("lucide-react-native/icons/eject", () => (): null => null);
jest.mock("lucide-react-native/icons/eye", () => (): null => null);
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> => new Proxy({}, { get: (): string => "#000000" }),
}));
jest.mock("@/lib/hooks/useHaptics", () => ({ useHaptics: (): Record<string, () => void> => ({ light: jest.fn() }) }));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): (() => void) => jest.fn() }));
jest.mock("@/modules/auth/hooks/useAuth", () => ({ useAuth: (): object => ({ isAuthenticated: false }) }));
jest.mock("@/modules/models/hooks/useCloudModels", () => ({ useCloudModels: (): object => ({ data: undefined }) }));
jest.mock("@/modules/models/hooks/useAppleIntelligence", () => ({
  useAppleIntelligence: (): string => "available",
}));
jest.mock("@/modules/models/hooks/useUpdateOllamaModel", () => ({ useUpdateOllamaModel: (): jest.Mock => jest.fn() }));
jest.mock("@/modules/models/hooks/useSelectedModel", () => ({
  useSelectedModel: (): object => ({ model: { name: "qwen3:4b" }, setModel: jest.fn() }),
}));

let mockStatus = "running";
const mockDelete = jest.fn(async () => undefined);
jest.mock("@/lib/ollama/useOllamaConnection", () => ({
  useOllamaConnection: (): object => ({ status: mockStatus, canOpen: true, version: "0.40.25", isCloudOff: false }),
}));
jest.mock("@/modules/models/hooks/useOllamaModels", () => {
  const model = (name: string): object => ({ model: name, bytes: 2_791_728_742, capabilities: ["completion"], modifiedAt: 0, digest: "" });
  const installed = [model("qwen3:4b"), model("gemma2:2b")];
  return {
    useListOllamaModels: (): object => ({ data: installed, isError: false, refetch: jest.fn() }),
    useListLoadedModels: (): object => ({ data: [], dataUpdatedAt: 0 }),
    useDeleteLoadedModel: (): object => ({ mutateAsync: jest.fn() }),
    useDeleteOllamaModel: (): object => ({ mutateAsync: mockDelete }),
  };
});

const onUse = jest.fn();
const onOpenOllama = jest.fn();
let restore: () => void;

function open(): void {
  render(
    <MacModelsView
      onUseInNewChat={onUse}
      onOpenOllama={onOpenOllama}
      onSignIn={jest.fn()}
      onReviewConsent={jest.fn()}
      onSwitchAccount={jest.fn()}
    />,
  );
  fireEvent(screen.getByTestId("mac-models"), "layout", { nativeEvent: { layout: { width: 900 } } });
}

function choose(testID: string, actionName: string): void {
  fireEvent(screen.getByTestId(testID), "accessibilityAction", { nativeEvent: { actionName } });
}

beforeEach(() => {
  restore = pretendMac();
  jest.clearAllMocks();
  mockStatus = "running";
  useMacModelsStore.setState({ segment: "local", rowCommand: null });
  useOllamaRunsStore.setState({ runs: [] });
});
afterEach(() => restore());

describe("MacModelsView", () => {
  it("lists the models by name with Apple Intelligence last, and uses one on a double click", () => {
    open();
    const labels = screen.getAllByTestId(/^mac-model-/).map((row) => row.props.accessibilityLabel as string);
    expect(labels).toEqual(["gemma2:2b, 2.8 GB", "qwen3:4b, Default, 2.8 GB", "Apple Intelligence, Built in"]);
    fireEvent.press(screen.getByTestId("mac-model-gemma2:2b"));
    expect(onUse).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId("mac-model-gemma2:2b"));
    expect(onUse).toHaveBeenCalledWith(expect.objectContaining({ name: "gemma2:2b", isOnDevice: true }));
  });

  it("deletes only after the alert, and never a model that is answering", () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    open();
    choose("mac-model-gemma2:2b", "delete");
    expect(alert.mock.calls[0]?.[0]).toBe("Delete gemma2:2b?");
    expect(mockDelete).not.toHaveBeenCalled();
    // A reply starts while the alert is up.
    act(() => void useOllamaRunsStore.getState().begin(asChatId("1"), "gemma2:2b"));
    act(() => alert.mock.calls[0]?.[2]?.[0]?.onPress?.());
    expect(mockDelete).not.toHaveBeenCalled();
    expect(alert.mock.calls[1]?.[0]).toBe("gemma2:2b is being used. Stop the reply first.");
    act(() => useOllamaRunsStore.setState({ runs: [] }));
    act(() => alert.mock.calls[0]?.[2]?.[0]?.onPress?.());
    expect(mockDelete).toHaveBeenCalledWith("gemma2:2b");
    alert.mockRestore();
  });

  it("gives ⌘⌫ of the menu bar to the selected row, once", () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    open();
    expect(useMacModelsStore.getState().canCommandRow).toBe(false);
    fireEvent.press(screen.getByTestId("mac-model-gemma2:2b"));
    expect(useMacModelsStore.getState().canCommandRow).toBe(true);
    act(() => useMacModelsStore.getState().setRowCommand("delete"));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(useMacModelsStore.getState().rowCommand).toBeNull();
    alert.mockRestore();
  });

  it("says why there is no list, with the way on, and tells the toast the list is not shown", () => {
    mockStatus = "notRunning";
    open();
    expect(screen.getByText("Ollama isn't running")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Open Ollama"));
    expect(onOpenOllama).toHaveBeenCalled();
    expect(useMacModelsStore.getState().isLocalListShown).toBe(false);
    act(() => useMacModelsStore.getState().setSegment("cloud"));
    expect(screen.queryByText("Ollama isn't running")).toBeNull();
    expect(screen.getByLabelText(/Review and Turn On…|Sign In…/)).toBeTruthy();
  });
});
