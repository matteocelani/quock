import { renderHook } from "@testing-library/react-native";
import { useHeldFormSheetRoute } from "@/components/layout/formSheetRoute";
import type { Rect } from "@/lib/device/types";

const CARD: Rect = { x: 164, y: 25, width: 540, height: 620 };
let mockFormSheet: Rect | null = null;

jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): { formSheet: Rect | null } => ({ formSheet: mockFormSheet }),
}));

interface Props {
  isOpen: boolean;
}

function renderRoute(formSheet: Rect | null, isOpen: boolean): { current: () => boolean; update: (next: Rect | null, isOpen: boolean) => void } {
  mockFormSheet = formSheet;
  const { result, rerender } = renderHook(({ isOpen: open }: Props) => useHeldFormSheetRoute(open), { initialProps: { isOpen } });
  return {
    current: () => result.current,
    update: (next, open): void => {
      mockFormSheet = next;
      rerender({ isOpen: open });
    },
  };
}

describe("useHeldFormSheetRoute", () => {
  it("follows the window while the route is closed", () => {
    const route = renderRoute(null, false);
    expect(route.current()).toBe(false);
    route.update(CARD, false);
    expect(route.current()).toBe(true);
    route.update(null, false);
    expect(route.current()).toBe(false);
  });

  it("keeps a page pushed on compact pushed when the Duo opens, until it closes", () => {
    const route = renderRoute(null, false);
    route.update(null, true);
    route.update(CARD, true);
    expect(route.current()).toBe(false);
    route.update(CARD, false);
    expect(route.current()).toBe(true);
  });

  it("keeps a card presented when the Duo closes", () => {
    const route = renderRoute(CARD, false);
    route.update(CARD, true);
    route.update(null, true);
    expect(route.current()).toBe(true);
  });

  it("is a plain page when the window opens straight on it, with nothing under it", () => {
    expect(renderRoute(CARD, true).current()).toBe(false);
  });
});
