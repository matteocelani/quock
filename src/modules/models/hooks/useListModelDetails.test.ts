import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import { REQUEST_TURN_MS } from "@/modules/models/constants";
import { useListModelDetails } from "@/modules/models/hooks/useListModelDetails";

jest.mock("@/lib/contexts/ApiContext", () => ({
  useApi: (): object => ({ client: {} }),
}));
jest.mock("@/modules/auth/hooks/useAuth", () => ({
  useAuth: (): object => ({ user: { id: "me" } }),
}));
jest.mock("@/modules/models/api/models", () => ({
  fetchModelDetails: (_client: object, name: string): Promise<object> => {
    mockFetch(name);
    return Promise.resolve({ capabilities: ["vision"], contextLength: 1000 });
  },
}));

const mockFetch = jest.fn<void, [string]>();

describe("useListModelDetails", () => {
  beforeEach(() => mockFetch.mockClear());

  it("asks nothing more once the list that wanted the details has gone", async () => {
    const queryClient = new QueryClient();
    const wrapper = ({
      children,
    }: {
      children: React.ReactNode;
    }): React.ReactElement =>
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        children,
      );
    const names = Array.from({ length: 20 }, (_, index) => `model-${index}`);
    const { unmount } = renderHook(() => useListModelDetails(names), {
      wrapper,
    });
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    unmount();
    const asked = mockFetch.mock.calls.length;
    await new Promise((resolve) =>
      setTimeout(resolve, REQUEST_TURN_MS * names.length),
    );
    queryClient.clear();
    expect(asked).toBeLessThan(names.length);
    expect(mockFetch).toHaveBeenCalledTimes(asked);
  });

  it("hands back the same map until an answer changes, so the memoized rows hold", async () => {
    const queryClient = new QueryClient();
    const wrapper = ({
      children,
    }: {
      children: React.ReactNode;
    }): React.ReactElement =>
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        children,
      );
    const names = ["glm-5.3", "kimi-k3"];
    const { result, rerender, unmount } = renderHook(
      () => useListModelDetails(names),
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.get("kimi-k3")?.contextLength).toBe(1000),
    );
    const before = result.current;
    rerender({});
    expect(result.current).toBe(before);
    unmount();
    queryClient.clear();
  });
});
