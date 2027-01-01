import { act, renderHook } from "@testing-library/react-native";
import { useWindowToastQueue } from "@/lib/hooks/useWindowToastQueue";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { useToastStore } from "@/lib/stores/toast.store";

describe("useWindowToastQueue", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    useMacWindowStore.getState().setFrontWindow("main");
    act(() => jest.runAllTimers());
    jest.useRealTimers();
  });

  it("shows a toast in the window it came from, and leaves it there", () => {
    const main = renderHook(() => useWindowToastQueue("main")).result;
    const settings = renderHook(() => useWindowToastQueue("settings")).result;
    act(() => useToastStore.getState().show({ title: "Saved" }));
    expect([main.current.current?.title, settings.current.current]).toEqual(["Saved", undefined]);
    useMacWindowStore.getState().setFrontWindow("settings");
    act(() => useToastStore.getState().show({ title: "Forgotten" }));
    useMacWindowStore.getState().setFrontWindow("main");
    act(() => undefined);
    expect([main.current.current, settings.current.current?.title]).toEqual([undefined, "Forgotten"]);
  });

  it("keeps a toast that is still up out of a window opened after it", () => {
    act(() => useToastStore.getState().show({ title: "Saved" }));
    act(() => useMacWindowStore.setState({ frontWindow: "models", openWindows: ["main", "models"] }));
    expect(renderHook(() => useWindowToastQueue("models")).result.current.current).toBeUndefined();
    expect(renderHook(() => useWindowToastQueue("main")).result.current.current?.title).toBe("Saved");
    act(() => useMacWindowStore.setState({ openWindows: ["main"] }));
  });

  it("shows a toast made for the main window there, while it is open", () => {
    const main = renderHook(() => useWindowToastQueue("main")).result;
    const models = renderHook(() => useWindowToastQueue("models")).result;
    act(() => useMacWindowStore.setState({ frontWindow: "models", openWindows: ["main", "models"] }));
    act(() => useToastStore.getState().show({ title: "Ready", window: "main" }));
    expect([main.current.current?.title, models.current.current]).toEqual(["Ready", undefined]);
    act(() => useMacWindowStore.setState({ openWindows: ["models"] }));
    act(() => useToastStore.getState().show({ title: "Failed", window: "main" }));
    expect([main.current.current, models.current.current?.title]).toEqual([undefined, "Failed"]);
    act(() => useMacWindowStore.setState({ openWindows: ["main"] }));
  });
});
