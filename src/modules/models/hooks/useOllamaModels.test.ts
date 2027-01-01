import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { LOADED_MODELS_POLL_MS } from "@/modules/models/constants";
import { msUntilUnload, useRefreshLoadedAfterReply, useRefreshModelsOnReturn } from "@/modules/models/hooks/useOllamaModels";

let mockReturn: (() => void) | null = null;
jest.mock("@/lib/device/appFront", () => ({
  onAppReturn: (listener: () => void): (() => void) => {
    mockReturn = listener;
    return () => {
      mockReturn = null;
    };
  },
}));

describe("useRefreshModelsOnReturn", () => {
  it("asks for the installed and the loaded models again when the person comes back", () => {
    const client = new QueryClient();
    const keys = [queryKeys.ollamaInstalled(), queryKeys.ollamaLoaded()];
    for (const key of keys) client.setQueryData(key, []);
    const isStale = (): boolean[] => keys.map((key) => client.getQueryState(key)?.isInvalidated === true);
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactElement =>
      React.createElement(QueryClientProvider, { client }, children);
    const { unmount } = renderHook(() => useRefreshModelsOnReturn(), { wrapper });
    expect(isStale()).toEqual([false, false]);
    act(() => mockReturn?.());
    expect(isStale()).toEqual([true, true]);
    unmount();
    expect(mockReturn).toBeNull();
    client.clear();
  });
});

describe("the models in memory", () => {
  const row = (expiresAt: number | null): Parameters<typeof msUntilUnload>[0] => [
    { model: "tiny:1b", memoryBytes: 1, gpuShare: 1, contextLength: null, expiresAt },
  ];

  it("are asked for again when the first of them leaves, never in a rush", () => {
    expect(msUntilUnload(undefined, 0)).toBe(false);
    expect(msUntilUnload(row(null), 0)).toBe(false);
    expect(msUntilUnload([...(row(300_000) ?? []), ...(row(90_000) ?? [])], 0)).toBe(90_000);
    expect(msUntilUnload(row(0), 1000)).toBe(LOADED_MODELS_POLL_MS);
  });

  it("are asked for again after a reply, not when one starts", () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.ollamaLoaded(), []);
    const isStale = (): boolean => client.getQueryState(queryKeys.ollamaLoaded())?.isInvalidated === true;
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactElement =>
      React.createElement(QueryClientProvider, { client }, children);
    const { rerender } = renderHook(({ count }: { count: number }) => useRefreshLoadedAfterReply(count), {
      wrapper,
      initialProps: { count: 0 },
    });
    rerender({ count: 1 });
    expect(isStale()).toBe(false);
    rerender({ count: 0 });
    expect(isStale()).toBe(true);
    client.clear();
  });
});
