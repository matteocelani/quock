import { placeMenuEdge } from "@/components/layout/MenuLayer";
import { DEVICES } from "@/lib/device/devices";
import { resolveLayout } from "@/lib/device/resolveLayout";

jest.mock("@/components/layout/Presenter", () => ({}));
jest.mock("@/components/patterns/Menu", () => ({}));

const WIDTH = 250;
const MARGIN = 8;

describe("placeMenuEdge", () => {
  it.each(DEVICES.map((device) => [device.name, device.input] as const))("%s: keeps every menu on the display", (_name, input) => {
    const { window, regions } = resolveLayout(input);
    const displayRight = regions.display.x + regions.display.width;
    [0, window.width / 2, window.width].forEach((inset) => {
      const trailing = placeMenuEdge({ right: inset }, WIDTH, window, regions.display);
      const right = window.width - ("right" in trailing ? trailing.right : 0);
      expect(right).toBeLessThanOrEqual(displayRight - MARGIN);
      expect(right - WIDTH).toBeGreaterThanOrEqual(regions.display.x + MARGIN);
      const leading = placeMenuEdge({ left: inset }, WIDTH, window, regions.display);
      expect(("left" in leading ? leading.left : 0) + WIDTH).toBeLessThanOrEqual(displayRight - MARGIN);
    });
  });

  it("leaves an edge that fits where its source is", () => {
    const { window, regions } = resolveLayout(DEVICES[0].input);
    expect(placeMenuEdge({ right: 16 }, WIDTH, window, regions.display)).toEqual({ right: 16 });
    expect(placeMenuEdge({ left: 20 }, WIDTH, window, regions.display)).toEqual({ left: 20 });
  });
});
