// What both windows have goes to the one it was asked in: the toolbar names it, the menu bar goes by the one in front.

import { act, renderHook } from "@testing-library/react-native";
import { useMacMenuBar, type UseMacMenuBarArgs } from "@/components/mac/useMacMenuBar";
import { useMacWindowStore, type AppWindow } from "@/lib/stores/macWindow.store";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

const mockListeners = new Set<(body: { id: string; window?: AppWindow }) => void>();
const mockShell = { setMenus: jest.fn(), openMain: jest.fn(), openModels: jest.fn() };
jest.mock("@/lib/mac/macShell", () => ({
  get macShell(): typeof mockShell {
    return mockShell;
  },
  onMacShell: (_event: string, listener: (body: { id: string }) => void): (() => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  },
}));
jest.mock("@/components/mac/useMacAppCommands", () => ({
  ...jest.requireActual<object>("@/components/mac/useMacAppCommands"),
  useMacAppCommands: (): (() => boolean) => () => false,
}));
jest.mock("@/components/mac/useMacModelMenu", () => ({
  useMacModelMenu: (): object => ({ items: [], onItemPress: jest.fn() }),
}));
jest.mock("@/components/mac/models/useLocalModelActions", () => ({ useLocalModelActions: (): object => ({ unload: jest.fn() }) }));
jest.mock("@/lib/ollama/useOllamaConnection", () => ({ useOllamaConnection: (): object => ({ status: "running" }) }));
jest.mock("@/modules/chat/hooks/useChatActions", () => ({ useChatActions: (): object => ({}) }));
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => ({ useChatComposerModes: (): object => ({}) }));
jest.mock("@/modules/chat/hooks/useChatFacts", () => ({ useChatFacts: (): object => ({}) }));
jest.mock("@/modules/chat/hooks/useChats", () => ({ useChats: (): object => ({ data: [] }) }));
jest.mock("@/modules/chat/hooks/useChatThinking", () => ({ useChatThinking: (): object => ({ options: [], level: null }) }));
jest.mock("@/modules/chat/hooks/useIsStreaming", () => ({ useIsStreaming: (): boolean => false }));
jest.mock("@/modules/chat/hooks/useOllamaWait", () => ({ useIsModelReplying: (): boolean => false }));
jest.mock("@/modules/chat/hooks/useSendBlock", () => ({ useWebSearchBlock: (): null => null }));
jest.mock("@/modules/models/hooks/useChatModel", () => ({ useChatModel: (): object => ({ model: null }) }));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({ useHasToolsCapability: (): boolean => false }));
jest.mock("@/modules/models/hooks/useOllamaModels", () => ({
  useListLoadedModels: (): object => ({ data: [] }),
  useRefreshLoadedAfterReply: (): void => undefined,
}));

const args: UseMacMenuBarArgs = {
  isCovered: false,
  chatId: null,
  account: { signIn: jest.fn(), askToSignOut: jest.fn() },
  newChat: jest.fn(),
  stepChat: jest.fn(),
  searchChats: jest.fn(),
  deleteChat: jest.fn(),
};

const ask = (id: string, window?: AppWindow): void =>
  act(() => mockListeners.forEach((listener) => listener({ id, ...(window === undefined ? {} : { window }) })));
const openSheets = (): boolean[] => {
  const { main, models } = useMacModelsStore.getState().downloads;
  return [main.isOpen, models.isOpen];
};

describe("the commands both windows have", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    for (const window of ["main", "models"] as const) useMacModelsStore.getState().closeDownload(window);
    useMacModelsStore.setState({ filterFocusSignal: 0 });
    renderHook(() => useMacMenuBar(args));
  });
  afterEach(() => useMacWindowStore.setState({ frontWindow: "main" }));

  it("asks for a download and searches in the main window, which may be closed", () => {
    ask("downloadModel");
    ask("searchChats");
    expect(openSheets()).toEqual([true, false]);
    expect(args.searchChats).toHaveBeenCalledTimes(1);
    expect(mockShell.openMain).toHaveBeenCalledTimes(2);
    expect(useMacModelsStore.getState().filterFocusSignal).toBe(0);
  });

  it("stays in Models while that is in front", () => {
    act(() => useMacWindowStore.setState({ frontWindow: "models" }));
    ask("downloadModel");
    ask("searchChats");
    expect(openSheets()).toEqual([false, true]);
    expect(useMacModelsStore.getState().filterFocusSignal).toBe(1);
    expect(args.searchChats).not.toHaveBeenCalled();
    expect(mockShell.openMain).not.toHaveBeenCalled();
  });

  it("takes the word of the toolbar that was pressed over the window in front", () => {
    ask("downloadModel", "models");
    expect(openSheets()).toEqual([false, true]);
    expect(mockShell.openMain).not.toHaveBeenCalled();
  });

  it("starts a chat in the main window from either", () => {
    act(() => useMacWindowStore.setState({ frontWindow: "models" }));
    ask("newChat");
    expect(mockShell.openMain).toHaveBeenCalledTimes(1);
    expect(args.newChat).toHaveBeenCalledTimes(1);
  });
});
