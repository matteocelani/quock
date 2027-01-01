import { renderHook } from "@testing-library/react-native";
import { useHoldMacMenus } from "@/components/mac/useMacAppCommands";
import type { MacMenuGroup } from "@/lib/mac/types";

const mockListeners = new Set<(body: { id: string }) => void>();
const mockSetMenus = jest.fn();
jest.mock("@/lib/mac/macShell", () => ({
  macShell: { setMenus: (groups: unknown): void => mockSetMenus(groups) },
  onMacShell: (_event: string, listener: (body: { id: string }) => void): (() => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  },
}));
jest.mock("@/modules/settings/hooks/useAbout", () => ({ useAbout: (): object => ({}) }));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): jest.Mock => jest.fn() }));

describe("the holder of the menu bar", () => {
  it("lets go under the first run, and puts its own menus back once uncovered", () => {
    const groups: MacMenuGroup[] = [];
    const run = jest.fn();
    const choose = (): void => mockListeners.forEach((listener) => listener({ id: "help" }));
    const { rerender } = renderHook(({ isHolding }: { isHolding: boolean }) => useHoldMacMenus(groups, run, isHolding), {
      initialProps: { isHolding: true },
    });
    choose();
    expect(run).toHaveBeenCalledTimes(1);
    rerender({ isHolding: false });
    choose();
    expect(run).toHaveBeenCalledTimes(1);
    expect(mockSetMenus).toHaveBeenCalledTimes(1);
    rerender({ isHolding: true });
    choose();
    expect(run).toHaveBeenCalledTimes(2);
    expect(mockSetMenus).toHaveBeenCalledTimes(2);
  });
});
