import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "@testing-library/react-native";
import { router, Stack } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import React from "react";
import { useClearChats } from "@/modules/settings/hooks/useClearChats";

let mockDeviceBytes = 0;
const mockChats = {
  list: jest.fn(() => Promise.resolve([{ id: "chat", sizeBytes: mockDeviceBytes }])),
  getDeviceTotalSize: jest.fn(() => Promise.resolve(mockDeviceBytes)),
};
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => ({ chats: mockChats }) }));

const LONG_AFTER_MS = 60_000;

let sizes: number[] = [];

function Page(): null {
  const { totalChatBytes, deviceBytes } = useClearChats();
  sizes = [totalChatBytes, deviceBytes];
  return null;
}

describe("useClearChats", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("reads the sizes when a page drawn ahead comes on screen, and again when it is back there later", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, staleTime: LONG_AFTER_MS / 2 } } });
    mockDeviceBytes = 10;
    renderRouter(
      {
        _layout: () => (
          <QueryClientProvider client={queryClient}>
            <Stack />
          </QueryClientProvider>
        ),
        index: () => null,
        settings: Page,
        deeper: () => null,
      },
      { initialUrl: "/" },
    );
    act(() => router.prefetch("/settings"));
    await act(() => jest.advanceTimersByTimeAsync(LONG_AFTER_MS));
    expect(mockChats.getDeviceTotalSize).not.toHaveBeenCalled();
    mockDeviceBytes = 25;
    act(() => router.push("/settings"));
    await act(() => jest.advanceTimersByTimeAsync(1));
    expect(sizes).toEqual([25, 25]);
    act(() => router.push("/deeper"));
    await act(() => jest.advanceTimersByTimeAsync(LONG_AFTER_MS));
    expect(mockChats.getDeviceTotalSize).toHaveBeenCalledTimes(1);
    mockDeviceBytes = 40;
    act(() => router.back());
    await act(() => jest.advanceTimersByTimeAsync(1));
    expect(sizes).toEqual([40, 40]);
  });
});
