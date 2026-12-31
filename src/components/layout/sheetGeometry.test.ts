import { choosePresentation, type PresentationLayout } from "@/components/layout/presentation";
import {
  cardFrame,
  centredKeyboardLift,
  matchDetent,
  pickerSnapPoint,
  sheetGeometry,
  type CardFrame,
} from "@/components/layout/sheetGeometry";
import { componentLayout, sheetPrimitive } from "@/lib/design/tokens";
import { DEVICES } from "@/lib/device/devices";
import { resolveLayout } from "@/lib/device/resolveLayout";
import type { LayoutSpec } from "@/lib/device/types";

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

describe("cardFrame", () => {
  const MARGIN = sheetPrimitive.insetMargin;
  const CONTENT_HEIGHT = 200;
  const specOf = (name: string): LayoutSpec => {
    const found = DEVICES.find((device) => device.name === name);
    if (found === undefined) throw new Error(`No device frame ${name}`);
    return resolveLayout(found.input);
  };
  const frameOf = (spec: LayoutSpec, layout: PresentationLayout): CardFrame =>
    cardFrame({
      presentation: choosePresentation("sheet", layout, spec),
      window: spec.window,
      insets: spec.insets,
      side: MARGIN,
      foot: MARGIN,
      contentHeight: CONTENT_HEIGHT,
    });

  it.each(["iPhone 17 / 18 Pro", "iPhone Pro Max"])("keeps the plain insets on %s", (name) => {
    expect(frameOf(specOf(name), "detents")).toMatchObject({ left: MARGIN, right: MARGIN, bottom: MARGIN });
  });

  it("leaves the closed Duo's side bar free", () => {
    expect(frameOf(specOf("Duo, closed (outer)"), "detents")).toMatchObject({ left: 6, right: 90, bottom: 6 });
  });

  it("puts the action sheet on the top half of a table and the sheets on its base", () => {
    const spec = specOf("Duo, open portrait: tabletop");
    const foldTop = spec.regions.alert.height;
    const actions = frameOf(spec, "bare");
    expect((actions.top ?? 0) + CONTENT_HEIGHT).toBeLessThanOrEqual(foldTop);
    expect(frameOf(spec, "detents").top).toBeGreaterThanOrEqual(spec.regions.sheet.y);
    expect(frameOf(spec, "floating").top).toBeGreaterThanOrEqual(spec.regions.sheet.y);
  });

  it("puts everything on the trailing half of a book", () => {
    const spec = specOf("Duo, open landscape: book");
    const layouts: readonly PresentationLayout[] = ["detents", "floating", "bare"];
    layouts.forEach((layout) => {
      const { left, width = 0 } = frameOf(spec, layout);
      expect(left).toBeGreaterThanOrEqual(spec.regions.sheet.x);
      expect(left + width).toBeLessThanOrEqual(spec.regions.display.width);
    });
  });

  it("centres a small card on the form sheet", () => {
    const spec = specOf('iPad Pro 11" portrait');
    expect(frameOf(spec, "floating")).toMatchObject({ left: 147, width: 540, top: 505 });
  });
});

describe("centredKeyboardLift", () => {
  it("moves a centred card only by what the keyboard would cover, and keeps it under the status bar", () => {
    expect(centredKeyboardLift(0, 300, 200)).toBe(0);
    expect(centredKeyboardLift(280, 300, 200)).toBe(0);
    expect(centredKeyboardLift(400, 300, 200)).toBe(-100);
    expect(centredKeyboardLift(600, 300, 200)).toBe(-200);
  });
});

describe("matchDetent", () => {
  it("keeps the detent the card sits at when the window changes size", () => {
    expect(matchDetent(400, [400, 700], [300, 500])).toBe(300);
    expect(matchDetent(680, [400, 700], [300, 500])).toBe(500);
    expect(matchDetent(700, [400, 700], [620])).toBe(620);
    expect(matchDetent(620, [620], [300, 500])).toBe(300);
  });
});
