import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import type { DbMessage } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { asChatId } from "@/lib/types/ids";
import { useChatFacts } from "@/modules/chat/hooks/useChatFacts";

const CHAT = asChatId("chat-1");

function message(content: string): DbMessage {
  return { role: "assistant", status: "streaming", content, versionIndex: 0, versionCount: 1 } as DbMessage;
}

describe("useChatFacts", () => {
  it("leaves the chat's own refetch alone and keeps its answer while no fact changes", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const load = jest.fn(async () => ({ messages: [message("one")] }));
    const { result } = renderHook(
      () => {
        const chat = useQuery({ queryKey: queryKeys.chat(CHAT), queryFn: load });
        return { chat, facts: useChatFacts(CHAT) };
      },
      { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> },
    );
    await waitFor(() => expect(result.current.facts.hasReply).toBe(true));
    await act(async () => client.resetQueries({ queryKey: queryKeys.chat(CHAT) }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    expect(client.getQueryState(queryKeys.chat(CHAT))?.status).toBe("success");
    const facts = result.current.facts;
    act(() => {
      client.setQueryData(queryKeys.chat(CHAT), { messages: [message("one two")] });
    });
    expect(result.current.facts).toBe(facts);
    client.clear();
  });
});
