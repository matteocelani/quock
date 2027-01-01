import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react-native";
import { createElement, type ReactElement, type ReactNode } from "react";
import { AccessibilityInfo } from "react-native";
import { useReplyAnnouncements } from "@/components/chat/useReplyAnnouncements";
import type { MessageExtras } from "@/lib/db/messageExtrasRepository";
import type { DbMessage } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { asChatId } from "@/lib/types/ids";

let mockIsMac = true;
jest.mock("@/lib/device/macBuild", () => ({
  get IS_MAC_BUILD(): boolean {
    return mockIsMac;
  },
}));
let mockIsStreaming = true;
jest.mock("@/modules/chat/hooks/useIsStreaming", () => ({ useIsStreaming: (): boolean => mockIsStreaming }));
jest.mock("@/modules/chat/hooks/useIsReasoning", () => ({ useIsReasoning: (): boolean => false }));

const GB = 1024 ** 3;
const FAILED = { role: "assistant", status: "error", errorCode: "lowMemory", model: "gemma4:27b" } as DbMessage;
const EXTRAS: MessageExtras = {
  sources: [],
  memoryChanges: [],
  errorResetAt: null,
  stepStarts: [],
  runDetail: { neededBytes: 20 * GB, availableBytes: 12 * GB },
};

function wordsOfFailure(): unknown[] {
  const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  say.mockClear();
  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.ollamaLoaded(), [{ model: "qwen3:4b", memoryBytes: 5 * GB }]);
  const wrapper = ({ children }: { children: ReactNode }): ReactElement =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  mockIsStreaming = true;
  const initialProps: { extras: MessageExtras | undefined } = { extras: undefined };
  const { rerender } = renderHook(
    ({ extras }: { extras: MessageExtras | undefined }) => useReplyAnnouncements(asChatId("a"), FAILED, extras),
    { wrapper, initialProps },
  );
  mockIsStreaming = false;
  rerender({ extras: undefined });
  rerender({ extras: EXTRAS });
  jest.runOnlyPendingTimers();
  queryClient.clear();
  return say.mock.calls.map(([words]) => words);
}

describe("a reply that fails in front of the person", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("is told on the Mac in the words of the Mac's card", () => {
    mockIsMac = true;
    const words = wordsOfFailure();
    expect(words).toHaveLength(1);
    expect(words[0]).toMatch(/^Not enough memory for gemma4:27b\. It needs 20\.0 GB and 12\.0 GB is available\. qwen3:4b is using/);
  });

  it("keeps the phone's words on a phone", () => {
    mockIsMac = false;
    expect(wordsOfFailure()[0]).not.toContain("It needs 20.0 GB");
  });
});
