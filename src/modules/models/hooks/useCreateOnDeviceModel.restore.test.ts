// A file of its own: the hook looks for unfinished downloads once per launch.

import { expect, it, jest } from "@jest/globals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { createElement, type ReactElement, type ReactNode } from "react";
import { AppState, type AppStateStatus } from "react-native";
import type { UnfinishedPull } from "@/lib/onDevice/onDeviceLLM";
import { useCreateOnDeviceModel } from "@/modules/models/hooks/useCreateOnDeviceModel";
import { useOnDeviceDownloadsStore } from "@/modules/models/stores/onDeviceDownloads.store";

const RUNNING = "qwen3.5:2b-mlx-bf16";
const PAUSED = "gemma4:e2b-mlx-bf16";
const TAPPED = "qwen3.5:0.8b-mlx-bf16";

const mockPull = jest.fn((_model: string) => new Promise<void>(() => undefined));
const mockList = jest.fn<() => Promise<UnfinishedPull[]>>();

jest.mock("@/lib/onDevice/onDeviceLLM", () => ({
  pullOnDeviceModel: (model: string): Promise<void> => mockPull(model),
  listUnfinishedOnDevicePulls: (): Promise<UnfinishedPull[]> => mockList(),
}));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: () => jest.fn() }));

it("shows what an earlier launch left, and carries on only with what the user had not paused", async () => {
  mockList.mockResolvedValue([
    { model: RUNNING, completed: 72, total: 100, isActive: true },
    { model: PAUSED, completed: 10, total: 90, isActive: false },
    { model: TAPPED, completed: 5, total: 50, isActive: true },
  ]);
  let onChange: (state: AppStateStatus) => void = () => undefined;
  Object.defineProperty(AppState, "currentState", { value: "background" });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    onChange = listener as (state: AppStateStatus) => void;
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement =>
    createElement(QueryClientProvider, { client }, children);
  const settle = (): Promise<void> => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  const rows = useOnDeviceDownloadsStore.getState;

  const { result, unmount } = renderHook(() => useCreateOnDeviceModel(), { wrapper });
  await settle();
  // Launched by the system to hand over files: installing needs the GPU, which a hidden app may not use.
  expect(mockList).not.toHaveBeenCalled();

  act(() => onChange("active"));
  act(() => result.current.pull(TAPPED));
  await settle();
  expect(rows().downloads.get(RUNNING)).toMatchObject({ completed: 72, total: 100, isPaused: false, hasFailed: false });
  expect(rows().downloads.get(PAUSED)).toMatchObject({ completed: 10, total: 90, isPaused: true, hasFailed: false });
  expect(mockPull.mock.calls.map(([model]) => model).sort()).toEqual([TAPPED, RUNNING].sort());

  unmount();
  renderHook(() => useCreateOnDeviceModel(), { wrapper });
  act(() => onChange("active"));
  await settle();
  expect(mockList).toHaveBeenCalledTimes(1);
  client.clear();
});
