import { sheetPrimitive } from "@/lib/design/tokens/components/surfaces";
import { resolveCard } from "@/lib/device/DeviceProvider";
import { DEVICES } from "@/lib/device/devices";
import { resolveLayout } from "@/lib/device/resolveLayout";

const REGULAR = DEVICES.map(({ name, input }) => ({ name, spec: resolveLayout(input) })).filter(({ spec }) => spec.formSheet !== null);

describe("resolveCard", () => {
  it("has regular devices to check", () => {
    expect(REGULAR.length).toBeGreaterThan(0);
  });

  it.each(REGULAR)("$name: the page inside sees only the card", ({ spec }) => {
    const card = spec.formSheet;
    if (card === null) throw new Error("no form sheet");
    const inside = resolveCard(spec, card);
    const whole = { x: 0, y: 0, width: card.width, height: card.height };
    expect(inside.window).toEqual({ width: card.width, height: card.height });
    expect(inside.insets).toEqual({ top: sheetPrimitive.headTop, right: 0, bottom: 0, left: 0 });
    expect(inside.regions.display).toEqual(whole);
    expect(inside.regions.alert).toEqual(whole);
    expect(inside.bar.placement).toBe("floating");
    expect(inside.bar.railWidth).toBe(0);
    expect(inside.pose).toBe("flat");
    expect(inside.formSheet).toBeNull();
    expect(inside.margin).toBe(spec.margin);
  });
});
