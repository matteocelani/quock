import { afterEach, expect, it } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useIsMemoryOn } from "@/modules/chat/hooks/useIsMemoryOn";

const SMALLEST = "qwen3.5:0.8b-mlx-bf16";

afterEach(() => {
  useSettingsStore.setState({ isMemoryEnabled: true });
});

it("follows the setting, except for the model the facts only harm", () => {
  const isOn = (name: string | undefined): boolean =>
    renderHook(() => useIsMemoryOn(name)).result.current;
  expect(isOn("glm-5.2")).toBe(true);
  expect(isOn("qwen3.5:2b-mlx-bf16")).toBe(true);
  expect(isOn(undefined)).toBe(true);
  expect(isOn(SMALLEST)).toBe(false);
  act(() => useSettingsStore.setState({ isMemoryEnabled: false }));
  expect(isOn("glm-5.2")).toBe(false);
});
