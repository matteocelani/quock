import { pickerSnapPoint, sheetGeometry } from "@/components/layout/sheetGeometry";
import { componentLayout, sheetPrimitive } from "@/lib/design/tokens";
import { DEVICES } from "@/lib/device/devices";
import { resolveLayout } from "@/lib/device/resolveLayout";

// The model picker's and the sources sheet's tallest detent.
const TALLEST_SNAP = "86.5%";

describe("sheetGeometry", () => {
  it("sizes detents as shares of the sheet region", () => {
    const region = { x: 0, y: 0, width: 402, height: 874 };
    expect(sheetGeometry(region, ["50%", 25]).detents).toEqual([437, 218.5]);
    expect(sheetGeometry(region, []).detents).toEqual([524.4]);
  });

  it("keeps the iPhone 17 Pro numbers", () => {
    const { regions } = resolveLayout(DEVICES[0].input);
    const { detents, offscreen } = sheetGeometry(regions.sheet, [TALLEST_SNAP]);
    expect(detents[0]).toBeCloseTo(756.01);
    expect(offscreen).toBe(874);
  });

  it("tops the picker out its gap below the region's top", () => {
    const { regions } = resolveLayout(DEVICES[0].input);
    const { detents } = sheetGeometry(regions.sheet, [pickerSnapPoint(regions.sheet)]);
    const gap = componentLayout.modelPicker.sheetTopGap + sheetPrimitive.insetMargin;
    expect(detents[0]).toBeCloseTo(regions.sheet.height - gap);
  });

  it.each(DEVICES.map((device) => [device.name, device.input] as const))(
    "%s: the tallest card starts and ends below the display",
    (_name, input) => {
      const { regions } = resolveLayout(input);
      const { detents, offscreen } = sheetGeometry(regions.sheet, [TALLEST_SNAP]);
      const regionBottom = regions.sheet.y + regions.sheet.height;
      const restingTop = regionBottom - sheetPrimitive.insetMargin - detents[0];
      expect(restingTop + offscreen).toBeGreaterThanOrEqual(regionBottom);
    },
  );

  it("fixes the Pro Max strip the fixed 800pt slide left", () => {
    const proMax = DEVICES.find((device) => device.name === "iPhone Pro Max");
    if (proMax === undefined) throw new Error("iPhone Pro Max row missing");
    const { window, regions } = resolveLayout(proMax.input);
    const { detents, offscreen } = sheetGeometry(regions.sheet, [TALLEST_SNAP]);
    const restingTop = window.height - sheetPrimitive.insetMargin - detents[0];
    expect(restingTop + 800).toBeLessThan(window.height);
    expect(restingTop + offscreen).toBeGreaterThanOrEqual(window.height);
  });
});
