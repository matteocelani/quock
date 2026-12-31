import { render } from "@testing-library/react-native";
import React from "react";
import { MenuLayer } from "@/components/layout/MenuLayer";
import { DEVICES } from "@/lib/device/devices";
import { SimulatedDeviceProvider } from "@/lib/device/DeviceProvider";
import type { LayoutInput } from "@/lib/device/types";
import { dismissNewest } from "@/lib/hooks/useDismissable";

jest.mock("@/components/layout/Presenter", () => ({}));
jest.mock("@/components/patterns/Menu", () => ({
  Menu: (): null => null,
  estimateMenuHeight: (): number => 100,
  useMenuWidth: (): number => 200,
}));
jest.mock("expo-blur", () => ({ BlurView: (): null => null }));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): object => ({}),
}));

const ANCHOR = { left: 0, top: 100, width: 300, bottom: 144 };

function device(name: string): LayoutInput {
  const frame = DEVICES.find((candidate) => candidate.name === name);
  if (frame === undefined) throw new Error(`no device named ${name}`);
  return frame.input;
}

function tree(input: LayoutInput, onClose: () => void): React.ReactElement {
  return (
    <SimulatedDeviceProvider input={input}>
      <MenuLayer isOpen anchor={ANCHOR} edge={{ left: 0 }} sections={[]} onClose={onClose} />
    </SimulatedDeviceProvider>
  );
}

const OPEN = device("Duo, open landscape");

describe("MenuLayer", () => {
  it("closes when the window it was anchored in turns or folds", () => {
    const onClose = jest.fn();
    const view = render(tree(OPEN, onClose));
    view.rerender(tree({ ...OPEN }, onClose));
    expect(onClose).not.toHaveBeenCalled();
    view.rerender(tree(device("Duo, closed (outer)"), onClose));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes when the window bends in its size", () => {
    const onClose = jest.fn();
    const book = device("Duo, open landscape: book");
    const view = render(tree(OPEN, onClose));
    expect(book.window).toEqual(OPEN.window);
    view.rerender(tree(book, onClose));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes before what is under it", () => {
    const onClose = jest.fn();
    render(tree(OPEN, onClose));
    expect(dismissNewest()).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
