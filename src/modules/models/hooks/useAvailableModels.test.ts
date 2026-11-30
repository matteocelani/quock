import { mergeAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import type { CloudModel } from "@/modules/models/api/models";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";

const CLOUD: CloudModel[] = [{ name: "glm-5.2" }, { name: "gemma4:31b" }];
const INSTALLED = [
  { model: "qwen3.5:2b-mlx-bf16", bytes: 1 },
] as unknown as OnDeviceModelInfo[];

describe("mergeAvailableModels", () => {
  it("waits for a cloud list that is still loading, even with a local model installed", () => {
    const result = mergeAvailableModels(
      { data: undefined, isLoading: true, isError: false },
      INSTALLED,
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
