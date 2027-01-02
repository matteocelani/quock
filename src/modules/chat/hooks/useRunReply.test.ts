import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react-native";
import React from "react";
import { isSaidOnReply, OllamaError } from "@/lib/api/errors";
import { asChatId, asMessageId } from "@/lib/types/ids";
import { useRunReply } from "@/modules/chat/hooks/useRunReply";

const mockUpdate = jest.fn(async () => undefined);
jest.mock("@/lib/contexts/ApiContext", () => ({ useApi: (): object => ({ client: {} }) }));
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => ({ messages: { update: mockUpdate }, memory: {}, extras: {} }) }));
jest.mock("@/modules/chat/hooks/useUpdateReplyUnread", () => ({ useUpdateReplyUnread: (): (() => void) => () => undefined }));
const mockRefusal = new OllamaError("cloudOff");
jest.mock("@/lib/ollama/resolveClient", () => ({
  useResolveClient: () => (): never => {
    throw mockRefusal;
  },
}));

const SEED = { content: "Half an answer", thinking: null, hasReadWeb: false, hasWebSearchFailed: false };

function Wrapper({ children }: React.PropsWithChildren): React.ReactElement {
  const [client] = React.useState(() => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } }));
  return React.createElement(QueryClientProvider, { client }, children);
}

// A half answer's row has no card, so there the caller says it. In this order: a mark, once set, stays.
it.each([
  ["a half answer", "interrupted", SEED, false],
  ["a new reply", "error", undefined, true],
])("leaves a send the Mac refuses for %s as %s, told in one place only", async (_name, status, seed, isSaid) => {
  const { result } = renderHook(
    () =>
      useRunReply({
        chatId: asChatId("chat"),
        thinkLevel: null,
        isMemoryEnabled: false,
        hasConfirmedTools: false,
        autoTitle: { writePlaceholder: jest.fn(), generate: jest.fn() },
      }),
    { wrapper: Wrapper },
  );
  const turn = { controller: new AbortController(), open: jest.fn(), handOver: jest.fn() };
  const history = { messages: [], isTruncated: false, trimmedAttachmentIds: [], hasUntrustedContext: false };
  await expect(result.current(turn, "gpt-oss:20b-cloud", asMessageId(1), history, undefined, false, seed)).rejects.toBe(mockRefusal);
  expect(mockUpdate).toHaveBeenLastCalledWith(asMessageId(1), { status, errorCode: "cloudOff" });
  expect(isSaidOnReply(mockRefusal)).toBe(isSaid);
});
