import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { createElement, type ReactElement, type ReactNode } from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useCreateOllamaModel } from "@/modules/models/hooks/useCreateOllamaModel";
import { useOllamaPullsStore } from "@/modules/models/stores/ollamaPulls.store";

jest.mock("@/modules/models/lib/ollamaPulls", () => ({
  startOllamaPull: async (_name: string, onInstalled: () => Promise<void>): Promise<boolean> => {
    await onInstalled();
    return true;
  },
}));

// The list as it was before the download, and what reading it again gives.
async function canChatAfter(readAgain: () => Promise<object[]>): Promise<boolean | undefined> {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  const read = jest.fn<Promise<object[]>, []>().mockResolvedValueOnce([]).mockImplementation(readAgain);
  const { result } = renderHook(
    () => {
      const { isSuccess } = useQuery({ queryKey: queryKeys.ollamaInstalled(), queryFn: () => read() });
      return { isSuccess, ...useCreateOllamaModel() };
    },
    { wrapper },
  );
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  await act(async () => void (await result.current.start("gemma4")));
  const ready = useOllamaPullsStore.getState().ready;
  useOllamaPullsStore.getState().clearReady();
  return ready?.canChat;
}

describe("a model that has just been downloaded", () => {
  it("can chat when it is in the list", async () => {
    await expect(canChatAfter(() => Promise.resolve([{ model: "gemma4:latest" }]))).resolves.toBe(true);
  });

  it("cannot when the list was read again without it", async () => {
    await expect(canChatAfter(() => Promise.resolve([]))).resolves.toBe(false);
  });

  it("is not said to be unable when the list could not be read again", async () => {
    await expect(canChatAfter(() => Promise.reject(new Error("stopped")))).resolves.toBe(true);
  });
});
