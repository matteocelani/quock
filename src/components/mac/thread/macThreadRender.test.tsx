import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { AssistantMessage } from "@/components/chat/AssistantMessage";
import { SelectionActionsProvider } from "@/components/chat/SelectionActionsContext";
import { ThreadRow, ThreadShell } from "@/components/chat/ThreadRow";
import { UserMessage } from "@/components/chat/UserMessage";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { DbMessage } from "@/lib/db/types";
import { useMacPrefsStore } from "@/lib/stores/macPrefs.store";
import { asChatId, asMessageId } from "@/lib/types/ids";

jest.mock("@/lib/device/macBuild", () => ({ IS_MAC_BUILD: true }));
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual<object>("react-native-reanimated/mock"),
  useReducedMotion: (): boolean => true,
}));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): (() => void) => () => undefined }));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: () => ({ foreground: "#000000", labelSecondary: "#888888", primary: "#0000FF", syntax: {} }),
}));
jest.mock("@/components/layout/ReadingColumn", () => ({ ReadingColumn: ({ children }: { children: React.ReactNode }) => children }));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useLayoutMetrics: () => ({ bubbleMax: 460 }),
  useDevice: () => ({ window: { width: 1100, height: 760 } }),
}));
jest.mock("@/components/mac/MacPopover", () => ({
  MacPopover: () => null,
  useMacPopover: () => ({ ref: { current: null }, rect: null, open: () => undefined, close: () => undefined }),
}));
jest.mock("@/lib/stores/overlay.store", () => ({
  useOverlayStore: (pick: (state: unknown) => unknown): unknown => pick({ excerpt: { key: "" } }),
}));
jest.mock("@/modules/chat/hooks/useOpenMemory", () => ({ useOpenMemory: () => jest.fn() }));
jest.mock("@/modules/chat/hooks/useUpdateMemoryChangeUndone", () => ({ useUpdateMemoryChangeUndone: () => ({ mutate: jest.fn() }) }));
jest.mock("@/modules/chat/hooks/useChats", () => ({ useChats: () => ({ data: [] }) }));
jest.mock("@/modules/chat/hooks/useOllamaWait", () => ({
  useOllamaWait: () => ({ kind: "loading", model: "qwen3:4b", isSlow: false }),
}));
jest.mock("@/modules/models/hooks/useSwitchToOnDevice", () => ({}));
jest.mock("@/modules/models/hooks/useOnDeviceSupport", () => ({}));
jest.mock("@/modules/models/hooks/useCreateOllamaModel", () => ({
  useListOllamaPulls: () => [],
  useCreateOllamaModel: () => ({ start: jest.fn() }),
}));
const mockUnload = jest.fn();
jest.mock("@/modules/models/hooks/useOllamaModels", () => ({
  useListOllamaModels: () => ({ data: [] }),
  useListLoadedModels: () => ({ data: [{ model: "qwen3:4b", memoryBytes: 1024 ** 3 }] }),
  useDeleteLoadedModel: () => ({ mutate: mockUnload, isPending: false }),
}));
jest.mock("@/lib/ollama/useOllamaConnection", () => ({
  useOllamaConnection: () => ({ status: "running", canOpen: true, version: "0.40.25" }),
}));
jest.mock("@/modules/auth/hooks/useSignInFromMac", () => ({ useSignInFromMac: () => jest.fn() }));
jest.mock("@/modules/auth/lib/ollamaAccount", () => ({}));

const CONTENT = "# Title\n\nSome `code` and **bold**.\n\n- one\n- two\n\n1. first\n\n> quoted\n\n```python\nprint(1)\n```\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n$$x^2$$";
const REPLY: DbMessage = {
  id: asMessageId(2), chatId: asChatId("chat"), role: "assistant", content: CONTENT, thinking: null, model: "gemma4:27b",
  createdAt: 0, updatedAt: 0, thinkingTimeStart: null, thinkingTimeEnd: null, status: "complete", errorCode: null,
  webSearchFailed: false, sentWithThink: false, sentWithWebSearch: false, hasReadWeb: false, versionIndex: 1, versionCount: 3,
};
const QUESTION: DbMessage = { ...REPLY, id: asMessageId(1), role: "user", content: "Kyoto hours", versionIndex: 0, versionCount: 1 };
const EXTRAS: MessageExtras = {
  sources: [{ title: "A", url: "https://a.test" }, { title: "B", url: "https://b.test" }],
  memoryChanges: [],
  errorResetAt: null,
  stepStarts: [],
};

function show(reply: DbMessage, props: Partial<React.ComponentProps<typeof AssistantMessage>> = {}): void {
  const messages = [QUESTION, reply];
  render(
    <SelectionActionsProvider value={null}>
      <ThreadShell macActions={undefined} keys={undefined}>
        <ThreadRow messages={messages} index={0}>
          <UserMessage message={QUESTION} onEdit={jest.fn()} />
        </ThreadRow>
        <ThreadRow messages={messages} index={1}>
          <AssistantMessage
            message={reply}
            isStreaming={false}
            anchorSpace={{ current: null }}
            onRetry={jest.fn()}
            onFork={jest.fn()}
            onSelectVersion={jest.fn()}
            {...props}
          />
        </ThreadRow>
      </ThreadShell>
    </SelectionActionsProvider>,
  );
}

describe("the thread in the Mac build", () => {
  afterEach(() => act(() => useMacPrefsStore.getState().setTextSize(14)));

  it.each([14, 21] as const)("draws every kind of block and one line of actions at %d points", (size) => {
    act(() => useMacPrefsStore.getState().setTextSize(size));
    show(REPLY, { extras: EXTRAS });
    expect(screen.getByText("2 sources")).toBeTruthy();
    expect(screen.getByText("2 of 3")).toBeTruthy();
    expect(screen.getByLabelText("Branch into a new chat")).toBeTruthy();
    expect(screen.getByLabelText("Copy code")).toBeTruthy();
    expect(screen.getByLabelText("Edit message")).toBeTruthy();
  });

  it("says what Ollama waits for before the first word", () => {
    show({ ...REPLY, status: "pending", content: "", versionCount: 1, versionIndex: 0 });
    expect(screen.getByText("Loading qwen3:4b…")).toBeTruthy();
  });

  it("names the reason only when Ollama cut the reply", () => {
    show({ ...REPLY, status: "interrupted", errorCode: "ollamaStopped" }, { onContinue: jest.fn() });
    expect(screen.getByText("Ollama stopped before the end.")).toBeTruthy();
    expect(screen.getByText("Continue")).toBeTruthy();
    expect(screen.queryByTestId("assistant-action-retry")).toBeNull();
    screen.unmount();
    show({ ...REPLY, status: "interrupted" }, { onContinue: jest.fn() });
    expect(screen.queryByText("Ollama stopped before the end.")).toBeNull();
  });

  it("lets go of the other model, then tries again", () => {
    const onRetry = jest.fn();
    show({ ...REPLY, status: "error", errorCode: "lowMemory", content: "" }, { onRetry });
    fireEvent.press(screen.getByTestId("reply-notice-unload"));
    expect(mockUnload).toHaveBeenCalledWith("qwen3:4b", expect.anything());
    const [, options] = mockUnload.mock.calls[0] as [string, { onSettled: () => void }];
    options.onSettled();
    expect(onRetry).toHaveBeenCalledWith(REPLY.id);
  });
});
