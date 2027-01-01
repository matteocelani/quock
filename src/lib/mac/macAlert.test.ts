import { Alert } from "react-native";
import { MAC_WINDOW_OPEN_TIMEOUT_MS } from "@/lib/constants/magic-numbers";
import { macAlert } from "@/lib/mac/macAlert";
import { macShell } from "@/lib/mac/macShell";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

it("keeps the window's commands waiting until it is answered", () => {
  const shown = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  const onDelete = jest.fn();
  macAlert("Delete?", undefined, [{ text: "Delete", onPress: onDelete }, { text: "Cancel", style: "cancel" }]);
  expect(useMacWindowStore.getState().openSheets.main).toBe(1);
  shown.mock.calls[0]?.[2]?.[0]?.onPress?.();
  expect(onDelete).toHaveBeenCalledTimes(1);
  expect(useMacWindowStore.getState().openSheets.main).toBe(0);
});

it("is unanswered once the window it came up in has closed, and waits for a window when there is none", () => {
  const shown = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  shown.mockClear();
  useMacWindowStore.setState({ frontWindow: "settings", openWindows: ["main", "settings"] });
  const onUnanswered = jest.fn();
  macAlert("Couldn't forget this.", undefined, undefined, onUnanswered);
  useMacWindowStore.getState().setFrontWindow("main");
  expect(useMacWindowStore.getState().openSheets.settings).toBe(1);
  expect(onUnanswered).not.toHaveBeenCalled();
  useMacWindowStore.getState().setOpenWindows(["main"]);
  expect(useMacWindowStore.getState().openSheets.settings).toBe(0);
  expect(onUnanswered).toHaveBeenCalledTimes(1);
  // An answer that still arrives does not let go of somebody else's hold.
  shown.mock.calls[0]?.[2]?.[0]?.onPress?.();
  expect(useMacWindowStore.getState().openSheets.settings).toBe(0);
  useMacWindowStore.setState({ frontWindow: "none", openWindows: [] });
  shown.mockClear();
  macAlert("Sign In");
  expect(shown).not.toHaveBeenCalled();
  expect(useMacWindowStore.getState().openSheets.main).toBe(0);
  useMacWindowStore.getState().setOpenWindows(["main"]);
  expect(shown).toHaveBeenCalledTimes(1);
  shown.mock.calls[0]?.[2]?.[0]?.onPress?.();
  useMacWindowStore.getState().setOpenWindows([]);
  useMacWindowStore.getState().setOpenWindows(["main"]);
  expect(shown).toHaveBeenCalledTimes(1);
  expect(onUnanswered).toHaveBeenCalledTimes(1);
});

describe("with two windows", () => {
  afterEach(() => useMacWindowStore.setState({ frontWindow: "main", openWindows: ["main"] }));

  it("goes to the one in front and holds only that one", async () => {
    let press: (index: number) => void = () => undefined;
    const alert = jest.spyOn(macShell, "alert").mockImplementation(() => new Promise((resolve) => (press = resolve)));
    const onDelete = jest.fn();
    useMacWindowStore.setState({ frontWindow: "models", openWindows: ["main", "models"] });
    macAlert("Delete?", "It frees 2 GB.", [{ text: "Cancel" }, { text: "Delete", onPress: onDelete }]);
    expect(alert.mock.calls[0]?.[1]).toBe("models");
    expect(useMacWindowStore.getState().openSheets).toEqual({ main: 0, models: 1, settings: 0 });
    press(1);
    await Promise.resolve();
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(useMacWindowStore.getState().openSheets.models).toBe(0);
    // Gone with its window: nobody chose anything.
    const onUnanswered = jest.fn();
    macAlert("Delete?", undefined, [{ text: "Delete", onPress: onDelete }], onUnanswered);
    press(-1);
    await Promise.resolve();
    expect(onUnanswered).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(useMacWindowStore.getState().openSheets.models).toBe(0);
  });

  it("goes to the window it belongs to while that is open, and to the one in front otherwise", () => {
    const alert = jest.spyOn(macShell, "alert").mockImplementation(() => new Promise(() => undefined));
    alert.mockClear();
    useMacWindowStore.setState({ frontWindow: "settings", openWindows: ["main", "settings"] });
    macAlert("Sign In", undefined, undefined, undefined, { window: "main" });
    expect(alert.mock.lastCall?.[1]).toBe("main");
    useMacWindowStore.setState({ frontWindow: "settings", openWindows: ["settings"] });
    macAlert("Sign In", undefined, undefined, undefined, { window: "main" });
    expect(alert).toHaveBeenCalledTimes(2);
    expect(alert.mock.lastCall?.[1]).toBe("settings");
  });

  it("waits for a window on its way, and is unanswered when that does not open", () => {
    jest.useFakeTimers();
    const alert = jest.spyOn(macShell, "alert").mockImplementation(() => new Promise(() => undefined));
    alert.mockClear();
    const onUnanswered = jest.fn();
    const ask = (): void => macAlert("Turn On?", undefined, undefined, onUnanswered, { window: "main", isOpening: true });
    useMacWindowStore.setState({ frontWindow: "settings", openWindows: ["settings"] });
    ask();
    expect(alert).not.toHaveBeenCalled();
    useMacWindowStore.getState().setOpenWindows(["main", "settings"]);
    expect(alert.mock.lastCall?.[1]).toBe("main");
    jest.advanceTimersByTime(MAC_WINDOW_OPEN_TIMEOUT_MS);
    expect(onUnanswered).not.toHaveBeenCalled();
    useMacWindowStore.setState({ frontWindow: "settings", openWindows: ["settings"] });
    onUnanswered.mockClear();
    ask();
    jest.advanceTimersByTime(MAC_WINDOW_OPEN_TIMEOUT_MS);
    expect(onUnanswered).toHaveBeenCalledTimes(1);
    // Opened later for something else, the window does not bring the old question.
    useMacWindowStore.getState().setOpenWindows(["main", "settings"]);
    expect(alert).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});
