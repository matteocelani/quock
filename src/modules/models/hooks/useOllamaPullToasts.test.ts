import { act, renderHook } from "@testing-library/react-native";
import { macShell } from "@/lib/mac/macShell";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { useOllamaPullToasts } from "@/modules/models/hooks/useOllamaPullToasts";
import { EMPTY_TALLY } from "@/modules/models/lib/pullTally";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";
import { useOllamaPullsStore } from "@/modules/models/stores/ollamaPulls.store";

const mockToast = jest.fn<void, [ToastOptions]>();
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): typeof mockToast => mockToast }));
jest.mock("@/lib/ollama/useOllamaConnection", () => ({
  useOllamaConnection: (): object => ({ status: "running", canOpen: true, version: "0.40.25" }),
}));

it("brings the main window for the name that has to be corrected", () => {
  const openMain = jest.spyOn(macShell, "openMain");
  renderHook(() => useOllamaPullToasts({ onUse: jest.fn(), onShow: jest.fn() }));
  const pull = { model: "gema4:latest", status: "failed", tally: EMPTY_TALLY, failure: "notFound", neededVersion: null } as const;
  act(() => useOllamaPullsStore.getState().put(pull));
  const toast = mockToast.mock.calls[0]?.[0];
  expect(toast).toMatchObject({ window: "main", action: { label: "Edit Name" } });
  act(() => toast?.action?.onPress());
  expect(openMain).toHaveBeenCalledTimes(1);
  expect(useMacModelsStore.getState().downloads.main).toMatchObject({ isOpen: true, replacedPull: "gema4:latest" });
});
