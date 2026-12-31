import "react-native-gesture-handler/jestSetup";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { FormSheet, useFormSheet, useWindowLayer } from "@/components/layout/FormSheet";
import { OverlayHost } from "@/components/layout/OverlayHost";
import type { WindowToasts } from "@/components/layout/ToastViewport";
import { Text } from "@/components/ui/Text";
import { DEVICES } from "@/lib/device/devices";
import { SimulatedDeviceProvider, useDevice } from "@/lib/device/DeviceProvider";
import type { LayoutInput } from "@/lib/device/types";
import { useDismissable } from "@/lib/hooks/useDismissable";

let mockToastPlaces: string[] = [];

jest.mock("@/components/layout/ToastViewport", () => ({
  ToastViewport: ({ isInSheet = false, isSheetOpen = false }: { isInSheet?: boolean; isSheetOpen?: boolean }): null => {
    if (isInSheet) mockToastPlaces.push("page");
    else if (!isSheetOpen) mockToastPlaces.push("window");
    return null;
  },
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): object => ({ background: "white", card: "white", surfaceRaised: "white", surfaceRaisedCard: "white" }),
}));

const TOASTS: WindowToasts = { current: undefined, onDismiss: jest.fn(), onHold: jest.fn() };
let mounts = 0;
let alertMounts = 0;

function device(name: string): LayoutInput {
  const frame = DEVICES.find((candidate) => candidate.name === name);
  if (frame === undefined) throw new Error(`no device named ${name}`);
  return frame.input;
}

const REGULAR = device("Duo, open landscape");
const COMPACT = device("Duo, closed (outer)");

function Width({ name }: { name: string }): React.ReactElement {
  const isInCard = useFormSheet() !== null;
  return <Text testID={name}>{`${useDevice().window.width}${isInCard ? " in card" : ""}`}</Text>;
}

function Alert(): React.ReactElement {
  React.useEffect(() => {
    alertMounts += 1;
  }, []);
  return <Width name="alert" />;
}

function Page(): React.ReactElement {
  React.useEffect(() => {
    mounts += 1;
  }, []);
  const layers = useWindowLayer(<Alert />);
  return (
    <>
      <Width name="page" />
      {layers.overlays}
    </>
  );
}

function tree(input: LayoutInput, isPresented: boolean, onClose: () => void = jest.fn(), isActive = true): React.ReactElement {
  return (
    <SimulatedDeviceProvider input={input}>
      <OverlayHost toasts={TOASTS}>
        <FormSheet isPresented={isPresented} isActive={isActive} onClose={onClose}>
          <Page />
        </FormSheet>
      </OverlayHost>
    </SimulatedDeviceProvider>
  );
}

function textOf(testID: string): unknown {
  return screen.getByTestId(testID).props.children;
}

beforeEach(() => {
  mounts = 0;
  alertMounts = 0;
  mockToastPlaces = [];
});

describe("FormSheet", () => {
  it("gives a page the card and its alerts the window", () => {
    render(tree(REGULAR, true));
    expect(textOf("page")).toBe("540 in card");
    expect(textOf("alert")).toBe(String(REGULAR.window.width));
  });

  it("is a plain page on compact width", () => {
    render(tree(COMPACT, false));
    expect(textOf("page")).toBe(String(COMPACT.window.width));
    expect(textOf("alert")).toBe(String(COMPACT.window.width));
    expect(screen.queryByLabelText("Close")).toBeNull();
  });

  it("closes from the scrim, which only a presented card has", () => {
    const onClose = jest.fn();
    render(tree(REGULAR, true, onClose));
    fireEvent.press(screen.getByLabelText("Close"));
    expect(onClose).toHaveBeenCalledTimes(1);
    screen.rerender(tree(REGULAR, false, onClose));
    expect(screen.queryByLabelText("Close")).toBeNull();
  });

  it.each([true, false])("keeps the page and its alert mounted when the Duo folds and opens under it (presented: %s)", (isPresented) => {
    render(tree(REGULAR, isPresented));
    act(() => screen.rerender(tree(COMPACT, isPresented)));
    act(() => screen.rerender(tree(REGULAR, isPresented)));
    expect(mounts).toBe(1);
    expect(alertMounts).toBe(1);
  });

  it("says when a page's alert is up, so the route can hold its swipe back", () => {
    const onCoveredChange = jest.fn();
    function Dialog({ isOpen }: { isOpen: boolean }): null {
      useDismissable(isOpen, jest.fn());
      return null;
    }
    function DialogPage({ isOpen }: { isOpen: boolean }): null {
      useWindowLayer(<Dialog isOpen={isOpen} />);
      return null;
    }
    const page = (isOpen: boolean): React.ReactElement => (
      <SimulatedDeviceProvider input={COMPACT}>
        <FormSheet isPresented={false} isActive onClose={jest.fn()} onCoveredChange={onCoveredChange}>
          <DialogPage isOpen={isOpen} />
        </FormSheet>
      </SimulatedDeviceProvider>
    );
    render(page(false));
    expect(onCoveredChange).toHaveBeenLastCalledWith(false);
    screen.rerender(page(true));
    expect(onCoveredChange).toHaveBeenLastCalledWith(true);
    screen.rerender(page(false));
    expect(onCoveredChange).toHaveBeenLastCalledWith(false);
  });

  it("takes the window's toasts only while it is open", () => {
    render(tree(REGULAR, true, jest.fn(), false));
    mockToastPlaces = [];
    screen.rerender(tree(REGULAR, true, jest.fn(), false));
    expect(mockToastPlaces).toContain("window");
    screen.rerender(tree(REGULAR, true));
    mockToastPlaces = [];
    screen.rerender(tree(REGULAR, true));
    expect(mockToastPlaces).toContain("page");
    expect(mockToastPlaces).not.toContain("window");
  });
});
