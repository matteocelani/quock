import { choosePresentation, type Presentation, type PresentationLayout } from "@/components/layout/presentation";
import { DEVICES } from "@/lib/device/devices";
import { resolveLayout } from "@/lib/device/resolveLayout";

function spec(name: string): ReturnType<typeof resolveLayout> {
  const found = DEVICES.find((device) => device.name === name);
  if (found === undefined) throw new Error(`No device frame ${name}`);
  return resolveLayout(found.input);
}

const LAYOUTS: readonly PresentationLayout[] = ["detents", "floating", "bare"];
const COMPACT = ["iPhone 17 / 18 Pro", "iPhone Pro Max", "Duo, closed (outer)"] as const;
const REGULAR = DEVICES.map((device) => device.name).filter((name) => !COMPACT.some((compact) => compact === name));

describe("choosePresentation", () => {
  it.each(COMPACT)("presents every sheet at the foot of its region on %s", (name) => {
    const layout = spec(name);
    const atFoot: Presentation = { style: "sheet", area: layout.regions.sheet };
    expect(choosePresentation("picker", "detents", layout)).toEqual(atFoot);
    LAYOUTS.forEach((each) => expect(choosePresentation("sheet", each, layout)).toEqual(atFoot));
  });

  it("keeps the closed Duo's sheets off its side bar", () => {
    expect(choosePresentation("sheet", "detents", spec("Duo, closed (outer)"))).toEqual({
      style: "sheet",
      area: { x: 0, y: 0, width: 382, height: 678 },
    });
  });

  it.each([
    ['iPad Pro 13" landscape', { x: 378, y: 126, width: 620, height: 780 }, 34],
    ['iPad Pro 11" landscape', { x: 305, y: 56, width: 600, height: 722 }, 34],
    ["iPad mini portrait", { x: 72, y: 187, width: 600, height: 760 }, 34],
    ["Duo, open landscape", { x: 154, y: 48, width: 560, height: 573 }, 34],
    ["Mac window", { x: 400, y: 120, width: 480, height: 560 }, 12],
  ] as const)("centres the picker as the model modal on %s", (name, rect, radius) => {
    expect(choosePresentation("picker", "detents", spec(name))).toEqual({ style: "modal", rect, radius });
  });

  it.each(REGULAR)("centres sheets on the form sheet and action sheets on the alert region on %s", (name) => {
    const layout = spec(name);
    const { formSheet, regions } = layout;
    expect(choosePresentation("sheet", "detents", layout)).toMatchObject({ style: "modal", rect: formSheet });
    expect(choosePresentation("sheet", "floating", layout)).toMatchObject({
      style: "centred",
      area: formSheet,
      width: formSheet?.width,
    });
    const actions = choosePresentation("sheet", "bare", layout);
    expect(actions).toMatchObject({ style: "centred", area: regions.alert });
  });

  it("keeps the iPhone's 370pt action sheet, less its side insets in half a folded Duo", () => {
    expect(choosePresentation("sheet", "bare", spec("iPad mini portrait"))).toMatchObject({ width: 370 });
    expect(choosePresentation("sheet", "bare", spec("Duo, open landscape: book"))).toMatchObject({ width: 355.5 });
  });
});
