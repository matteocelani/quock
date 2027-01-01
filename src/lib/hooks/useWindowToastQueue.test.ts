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
});
