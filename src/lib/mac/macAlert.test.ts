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
