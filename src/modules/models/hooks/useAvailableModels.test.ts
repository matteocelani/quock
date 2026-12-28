import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react-native";
import React from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import {
  isCloudChoiceUnavailable,
  mergeAvailableModels,
  useAvailableModels,
} from "@/modules/models/hooks/useAvailableModels";
import { useLocalModelNamesStore } from "@/lib/stores/localModelNames.store";
import type { CloudModel } from "@/modules/models/api/models";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";

jest.mock("@/lib/contexts/ApiContext", () => ({
  useApi: (): object => ({ client: {} }),
}));
jest.mock("@/modules/auth/hooks/useAuth", () => ({
  useAuth: (): object => ({ isAuthenticated: true }),
}));

const CLOUD: CloudModel[] = [{ name: "glm-5.2" }, { name: "gemma4:31b" }];
const INSTALLED = [
  { model: "qwen3.5:2b-mlx-bf16", bytes: 1 },
] as unknown as OnDeviceModelInfo[];

describe("mergeAvailableModels", () => {
  it("lists an installed local model while the cloud list is still loading", () => {
    const result = mergeAvailableModels(
      { data: undefined, isLoading: true, isError: false },
      INSTALLED,
    );
    expect(result.data?.map((m) => m.name)).toEqual(["qwen3.5:2b-mlx-bf16"]);
    expect(result.isLoading).toBe(false);
  });

  it("stays loading while nothing is known at all", () => {
    const result = mergeAvailableModels(
      { data: undefined, isLoading: true, isError: false },
      undefined,
    );
    expect(result.data).toBeUndefined();
    expect(result.isLoading).toBe(true);
  });

  it("lists cloud models first so a default never lands on a local one", () => {
    const result = mergeAvailableModels(
      { data: CLOUD, isLoading: false, isError: false },
      INSTALLED,
    );
    expect(result.data?.map((m) => m.name)).toEqual([
      "glm-5.2",
      "gemma4:31b",
      "qwen3.5:2b-mlx-bf16",
    ]);
    expect(result.data?.[2]?.isOnDevice).toBe(true);
  });

  it("gives the cloud's twin of a downloaded model the cloud's own spelling", () => {
    useLocalModelNamesStore.setState({ names: ["gemma4:31b"] });
    const result = mergeAvailableModels(
      { data: CLOUD, isLoading: false, isError: false },
      [{ model: "gemma4:31b", bytes: 1, capabilities: [] }],
    );
    useLocalModelNamesStore.setState({ names: [] });
    expect(result.data).toEqual([
      { name: "glm-5.2" },
      { name: "gemma4:31b-cloud" },
      { name: "gemma4:31b", isOnDevice: true, bytes: 1 },
    ]);
  });

  it("still offers the local models when the cloud list cannot load", () => {
    const result = mergeAvailableModels(
      { data: undefined, isLoading: false, isError: true },
      INSTALLED,
    );
    expect(result.data?.map((m) => m.name)).toEqual(["qwen3.5:2b-mlx-bf16"]);
    expect(result.isLoading).toBe(false);
  });

  it("reports nothing when there is neither a cloud list nor a local model", () => {
    const result = mergeAvailableModels(
      { data: undefined, isLoading: false, isError: true },
      undefined,
    );
    expect(result.data).toBeUndefined();
    expect(result.isError).toBe(true);
  });
});

describe("isCloudChoiceUnavailable", () => {
  const localOnly = mergeAvailableModels(
    { data: undefined, isLoading: false, isError: false },
    INSTALLED,
  ).data ?? [];

  it("holds a cloud choice back while only local models are listed", () => {
    expect(isCloudChoiceUnavailable("glm-5.2", localOnly)).toBe(true);
  });

  it("lets a local choice resolve against a local-only list", () => {
    expect(
      isCloudChoiceUnavailable("qwen3.5:2b-mlx-bf16", localOnly),
    ).toBe(false);
  });

  it("does not interfere once the cloud list is present", () => {
    const merged =
      mergeAvailableModels(
        { data: CLOUD, isLoading: false, isError: false },
        INSTALLED,
      ).data ?? [];
    expect(isCloudChoiceUnavailable("retired-model", merged)).toBe(false);
  });
});

describe("Apple Intelligence in the model list", () => {
  it("joins the model list only while it can answer", () => {
    const cloud = { data: [{ name: "glm-5.2" }], isLoading: false, isError: false };
    const names = (apple: Parameters<typeof mergeAvailableModels>[2]): string[] | undefined =>
      mergeAvailableModels(cloud, [], apple).data?.map((m) => m.name);
    expect(names("available")).toEqual(["glm-5.2", "apple-intelligence"]);
    expect(names("off")).toEqual(["glm-5.2"]);
    expect(names("preparing")).toEqual(["glm-5.2"]);
    expect(names("notEligible")).toEqual(["glm-5.2"]);
  });
});

describe("useAvailableModels", () => {
  it("hands out the same list on every render while nothing changed", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity, staleTime: Infinity } },
    });
    client.setQueryData(queryKeys.cloudModels(), CLOUD);
    client.setQueryData(queryKeys.onDeviceInstalled(), INSTALLED);
    const wrapper = ({
      children,
    }: {
      children: React.ReactNode;
    }): React.ReactElement =>
      React.createElement(QueryClientProvider, { client }, children);
    const { result, rerender } = renderHook(() => useAvailableModels(), {
      wrapper,
    });
    const first = result.current.data;
    expect(first).toHaveLength(3);
    rerender({});
    expect(result.current.data).toBe(first);
  });
});
