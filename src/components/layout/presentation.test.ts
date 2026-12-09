import { choosePresentation } from "@/components/layout/presentation";
import { DEVICES } from "@/lib/device/devices";
import { resolveLayout } from "@/lib/device/resolveLayout";

function spec(name: string): ReturnType<typeof resolveLayout> {
  const found = DEVICES.find((device) => device.name === name);
  if (found === undefined) throw new Error(`No device frame ${name}`);
  return resolveLayout(found.input);
}

describe("choosePresentation", () => {
  it.each(["iPhone 17 / 18 Pro", "iPhone Pro Max", "Duo, closed (outer)"])(
    "presents the picker as a bottom sheet over the whole window on %s",
    (name) => {
      const layout = spec(name);
      expect(choosePresentation("picker", layout)).toEqual({ style: "sheet", area: layout.regions.sheet });
      expect(layout.regions.sheet).toEqual({ x: 0, y: 0, width: layout.window.width, height: layout.window.height });
    },
  );

  it.each([
    ['iPad Pro 13" landscape', { x: 378, y: 126, width: 620, height: 780 }, 34],
    ['iPad Pro 11" landscape', { x: 305, y: 56, width: 600, height: 722 }, 34],
    ["iPad mini portrait", { x: 72, y: 187, width: 600, height: 760 }, 34],
    ["Duo, open landscape", { x: 164, y: 48, width: 560, height: 573 }, 34],
    ["Mac window", { x: 400, y: 120, width: 480, height: 560 }, 12],
  ] as const)("centres the picker as the model modal on %s", (name, rect, radius) => {
    expect(choosePresentation("picker", spec(name))).toEqual({ style: "modal", rect, radius });
  });

  it.each(['iPad Pro 13" landscape', "Mac window", "iPhone 17 / 18 Pro"])(
    "keeps sheets and action sheets at the bottom on %s",
    (name) => {
      const layout = spec(name);
      expect(choosePresentation("sheet", layout).style).toBe("sheet");
      expect(choosePresentation("actions", layout).style).toBe("sheet");
    },
  );

  it("centres alerts in the whole display on iPhone, iPad and Mac", () => {
    for (const name of ["iPhone 17 / 18 Pro", 'iPad Pro 11" portrait', "Mac window"]) {
      const layout = spec(name);
      expect(choosePresentation("alert", layout)).toEqual({
        style: "alert",
        area: { x: 0, y: 0, width: layout.window.width, height: layout.window.height },
      });
    }
  });

  it("keeps alerts off the fold: the trailing half of a book, the top of a table", () => {
    expect(choosePresentation("alert", spec("Duo, open landscape: book"))).toEqual({
      style: "alert",
      area: { x: 496, y: 0, width: 391, height: 669 },
    });
    expect(choosePresentation("alert", spec("Duo, open portrait: tabletop"))).toEqual({
      style: "alert",
      area: { x: 0, y: 0, width: 669, height: 455 },
    });
  });
});
