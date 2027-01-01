import { Alert } from "react-native";
import { macAlert } from "@/lib/mac/macAlert";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

it("keeps the window's commands waiting until it is answered", () => {
  const shown = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  const onDelete = jest.fn();
  macAlert("Delete?", undefined, [{ text: "Delete", onPress: onDelete }, { text: "Cancel", style: "cancel" }]);
  expect(useMacWindowStore.getState().openSheets).toBe(1);
  shown.mock.calls[0]?.[2]?.[0]?.onPress?.();
  expect(onDelete).toHaveBeenCalledTimes(1);
  expect(useMacWindowStore.getState().openSheets).toBe(0);
});

it("is unanswered once the window it came up in has closed, and waits for a window when there is none", () => {
  const shown = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  shown.mockClear();
  useMacWindowStore.setState({ frontWindow: "settings", openWindows: ["main", "settings"] });
  const onUnanswered = jest.fn();
  macAlert("Couldn't forget this.", undefined, undefined, onUnanswered);
  useMacWindowStore.getState().setFrontWindow("main");
  expect(useMacWindowStore.getState().openSheets).toBe(1);
  expect(onUnanswered).not.toHaveBeenCalled();
  useMacWindowStore.getState().setOpenWindows(["main"]);
  expect(useMacWindowStore.getState().openSheets).toBe(0);
  expect(onUnanswered).toHaveBeenCalledTimes(1);
  // An answer that still arrives does not let go of somebody else's hold.
  shown.mock.calls[0]?.[2]?.[0]?.onPress?.();
  expect(useMacWindowStore.getState().openSheets).toBe(0);
  useMacWindowStore.setState({ frontWindow: "none", openWindows: [] });
  shown.mockClear();
  macAlert("Sign In");
  expect(shown).not.toHaveBeenCalled();
  expect(useMacWindowStore.getState().openSheets).toBe(0);
  useMacWindowStore.getState().setOpenWindows(["main"]);
  expect(shown).toHaveBeenCalledTimes(1);
  shown.mock.calls[0]?.[2]?.[0]?.onPress?.();
  useMacWindowStore.getState().setOpenWindows([]);
  useMacWindowStore.getState().setOpenWindows(["main"]);
  expect(shown).toHaveBeenCalledTimes(1);
  expect(onUnanswered).toHaveBeenCalledTimes(1);
});
