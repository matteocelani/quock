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

it("holds nothing once the window it came up in has closed, or with no window to show it", () => {
  const shown = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  shown.mockClear();
  useMacWindowStore.setState({ frontWindow: "settings", openWindows: ["main", "settings"] });
  macAlert("Couldn't forget this.");
  useMacWindowStore.getState().setFrontWindow("main");
  expect(useMacWindowStore.getState().openSheets).toBe(1);
  useMacWindowStore.getState().setOpenWindows(["main"]);
  expect(useMacWindowStore.getState().openSheets).toBe(0);
  // An answer that still arrives does not let go of somebody else's hold.
  shown.mock.calls[0]?.[2]?.[0]?.onPress?.();
  expect(useMacWindowStore.getState().openSheets).toBe(0);
  useMacWindowStore.setState({ frontWindow: "none", openWindows: [] });
  macAlert("Sign In");
  expect(useMacWindowStore.getState().openSheets).toBe(0);
});
