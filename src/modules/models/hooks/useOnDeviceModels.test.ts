import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import {
  useListOnDeviceCatalog,
  type OnDeviceCatalog,
} from "@/modules/models/hooks/useOnDeviceModels";

const mockFetch = jest.fn<Promise<OnDeviceModelInfo[]>, []>();
let mockIsAndroid = false;
jest.mock("@/lib/device/platform", () => ({
  isAndroid: (): boolean => mockIsAndroid,
  isIOS: (): boolean => !mockIsAndroid,
}));
jest.mock("@/lib/onDevice/onDeviceLLM", () => ({
  isOnDeviceSupported: (): boolean => true,
  onDeviceMemoryBudget: (): number => 3e9,
  fetchOnDeviceCatalog: (): Promise<OnDeviceModelInfo[]> => mockFetch(),
}));

function list(isEnabled: boolean): { current: OnDeviceCatalog } {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const wrapper = ({
    children,
  }: {
    children: React.ReactNode;
  }): React.ReactElement =>
    React.createElement(QueryClientProvider, { client }, children);
  return renderHook(() => useListOnDeviceCatalog(isEnabled), { wrapper })
    .result;
}

describe("useListOnDeviceCatalog", () => {
  beforeEach(() => mockFetch.mockReset());
  afterEach(() => {
    mockIsAndroid = false;
  });

  it("lists every model on the first render, asking nobody", () => {
    const result = list(true);
    expect(result.current).toMatchObject({ isLoading: false, isError: false });
    expect(result.current.data?.length).toBeGreaterThan(200);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("reads nothing until the library is open", () =>
    expect(list(false).current.data).toBeUndefined());

  it("on Android still reads the curated list live, and says when it fails", async () => {
    mockIsAndroid = true;
    mockFetch.mockRejectedValue(new Error("offline"));
    const result = list(true);
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
