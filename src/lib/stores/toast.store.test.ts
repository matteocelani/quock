import { useToastStore } from "@/lib/stores/toast.store";

beforeEach(() => {
  jest.useFakeTimers();
  useToastStore.setState({ items: [] });
});
afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

const shown = (): { duration: number; tone: string } | undefined =>
  useToastStore.getState().items[0];

describe("toast duration", () => {
  // A failure names a file and often asks for a decision; three seconds is not enough to finish reading one.
  it("keeps an error on screen longer than a confirmation", () => {
    useToastStore.getState().show({ title: "ok" });
    const info = shown()?.duration ?? 0;
    useToastStore.getState().show({ title: "boom", tone: "error" });
    const error = shown()?.duration ?? 0;
    expect(error).toBeGreaterThan(info);
  });

  it("gives a warning the same room as an error", () => {
    useToastStore.getState().show({ title: "careful", tone: "warning" });
    const warning = shown()?.duration ?? 0;
    useToastStore.getState().show({ title: "boom", tone: "error" });
    expect(shown()?.duration).toBe(warning);
  });

  it("follows the catalog: 3 s success, 4 s info, 6 s with Undo", () => {
    useToastStore.getState().show({ title: "a", tone: "success" });
    expect(shown()?.duration).toBe(3000);
    useToastStore.getState().show({ title: "b" });
    expect(shown()?.duration).toBe(4000);
    useToastStore.getState().show({
      title: "c",
      tone: "success",
      action: { label: "Undo", onPress: () => undefined },
    });
    expect(shown()?.duration).toBe(6000);
  });

  it("still lets a caller ask for its own duration", () => {
    useToastStore.getState().show({ title: "x", tone: "error", duration: 500 });
    expect(shown()?.duration).toBe(500);
  });
});

describe("toast haptic and hold", () => {
  it("plays Error for an error, Warning for a partial loss, nothing for info", () => {
    useToastStore.getState().show({ title: "boom", tone: "error" });
    expect(useToastStore.getState().items[0]?.haptic).toBe("error");
    useToastStore.getState().show({ title: "trimmed", tone: "warning" });
    expect(useToastStore.getState().items[0]?.haptic).toBe("warning");
    useToastStore.getState().show({ title: "heads-up" });
    expect(useToastStore.getState().items[0]?.haptic).toBeUndefined();
    useToastStore.getState().show({ title: "full", haptic: "warning" });
    expect(useToastStore.getState().items[0]?.haptic).toBe("warning");
  });

  it("keeps a held toast past its duration", () => {
    useToastStore.getState().show({ title: "Couldn't send.", tone: "error" });
    const id = useToastStore.getState().items[0]?.id ?? 0;
    useToastStore.getState().hold(id);
    jest.advanceTimersByTime(60_000);
    expect(useToastStore.getState().items).toHaveLength(1);
  });
});
