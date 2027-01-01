import { Alert } from "react-native";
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

it("holds nothing once the window it came up in has closed, or with no window to show it", () => {
  const shown = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  shown.mockClear();
  useMacWindowStore.setState({ frontWindow: "settings", openWindows: ["main", "settings"] });
  macAlert("Couldn't forget this.");
  useMacWindowStore.getState().setFrontWindow("main");
  expect(useMacWindowStore.getState().openSheets.settings).toBe(1);
  useMacWindowStore.getState().setOpenWindows(["main"]);
  expect(useMacWindowStore.getState().openSheets.settings).toBe(0);
  // An answer that still arrives does not let go of somebody else's hold.
  shown.mock.calls[0]?.[2]?.[0]?.onPress?.();
  expect(useMacWindowStore.getState().openSheets.settings).toBe(0);
  useMacWindowStore.setState({ frontWindow: "none", openWindows: [] });
  macAlert("Sign In");
  expect(useMacWindowStore.getState().openSheets.main).toBe(0);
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
    macAlert("Delete?", undefined, [{ text: "Delete", onPress: onDelete }]);
    press(-1);
    await Promise.resolve();
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(useMacWindowStore.getState().openSheets.models).toBe(0);
  });
});
