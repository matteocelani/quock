import { DEVICES } from "@/lib/device/devices";
import { resolveLayout } from "@/lib/device/resolveLayout";
import type { LayoutSpec, Rect } from "@/lib/device/types";

interface Expected {
  sizeClass: LayoutSpec["sizeClass"];
  sidebar: { mode: LayoutSpec["sidebar"]["mode"]; width: number };
  column: { x: number; width: number };
  margin: number;
  bar: LayoutSpec["bar"];
  toast: { x: number; width: number };
  modal: Rect | null;
  formSheet: Rect | null;
}

// Every number is the one the frame draws (design/SCREENS.md and `openpencil node` on design/quock.fig).
const EXPECTED: Record<string, Expected> = {
  "iPhone 17 / 18 Pro": {
    sizeClass: "compact",
    sidebar: { mode: "drawer", width: 302 },
    column: { x: 16, width: 370 },
    margin: 16,
    bar: { placement: "floating", leading: "chats" },
    toast: { x: 16, width: 370 },
    modal: null,
    formSheet: null,
  },
  "iPhone Pro Max": {
    sizeClass: "compact",
    sidebar: { mode: "drawer", width: 330 },
    column: { x: 16, width: 408 },
    margin: 16,
    bar: { placement: "floating", leading: "chats" },
    toast: { x: 16, width: 408 },
    modal: null,
    formSheet: null,
  },
  "Duo, closed (outer)": {
    sizeClass: "compact",
    sidebar: { mode: "drawer", width: 302 },
    column: { x: 16, width: 370 },
    margin: 16,
    bar: { placement: "rail", leading: "chats" },
    toast: { x: 16, width: 370 },
    modal: null,
    formSheet: null,
  },
  "Duo, open landscape": {
    sizeClass: "regular",
    sidebar: { mode: "tiled", width: 320 },
    column: { x: 340, width: 527 },
    margin: 20,
    bar: { placement: "rail", leading: "none" },
    toast: { x: 394, width: 420 },
    modal: { x: 164, y: 48, width: 560, height: 573 },
    formSheet: { x: 174, y: 25, width: 540, height: 620 },
  },
  "Duo, open landscape: book": {
    sizeClass: "regular",
    sidebar: { mode: "split", width: 455 },
    column: { x: 516, width: 351 },
    margin: 20,
    bar: { placement: "rail", leading: "none" },
    toast: { x: 516, width: 351 },
    modal: { x: 520, y: 24, width: 343, height: 621 },
    formSheet: { x: 520, y: 25, width: 343, height: 620 },
  },
  "Duo, open portrait": {
    sizeClass: "regular",
    sidebar: { mode: "overlay", width: 320 },
    column: { x: 20, width: 629 },
    margin: 20,
    bar: { placement: "toolbar", leading: "toggle" },
    toast: { x: 125, width: 420 },
    modal: { x: 55, y: 96, width: 560, height: 760 },
    formSheet: { x: 65, y: 166, width: 540, height: 620 },
  },
  "Duo, open portrait: tabletop": {
    sizeClass: "regular",
    sidebar: { mode: "overlay", width: 320 },
    column: { x: 20, width: 629 },
    margin: 20,
    bar: { placement: "toolbar", leading: "toggle" },
    toast: { x: 125, width: 420 },
    modal: { x: 12, y: 504, width: 645, height: 435 },
    formSheet: { x: 65, y: 504, width: 540, height: 435 },
  },
  "iPad mini portrait": {
    sizeClass: "regular",
    sidebar: { mode: "overlay", width: 320 },
    column: { x: 36, width: 672 },
    margin: 20,
    bar: { placement: "toolbar", leading: "toggle" },
    toast: { x: 162, width: 420 },
    // The frame rounds 186.5 down here and up everywhere else; the rule rounds up.
    modal: { x: 72, y: 187, width: 600, height: 760 },
    formSheet: { x: 102, y: 257, width: 540, height: 620 },
  },
  "iPad mini landscape": {
    sizeClass: "regular",
    sidebar: { mode: "tiled", width: 320 },
    column: { x: 391, width: 672 },
    margin: 20,
    bar: { placement: "toolbar", leading: "none" },
    toast: { x: 517, width: 420 },
    modal: { x: 267, y: 56, width: 600, height: 632 },
    formSheet: { x: 297, y: 62, width: 540, height: 620 },
  },
  'iPad Pro 11" portrait': {
    sizeClass: "regular",
    sidebar: { mode: "overlay", width: 320 },
    column: { x: 81, width: 672 },
    margin: 20,
    bar: { placement: "toolbar", leading: "toggle" },
    toast: { x: 207, width: 420 },
    modal: { x: 117, y: 225, width: 600, height: 760 },
    formSheet: { x: 147, y: 295, width: 540, height: 620 },
  },
  'iPad Pro 11" landscape': {
    sizeClass: "regular",
    sidebar: { mode: "tiled", width: 320 },
    column: { x: 429, width: 672 },
    margin: 20,
    bar: { placement: "toolbar", leading: "none" },
    toast: { x: 555, width: 420 },
    modal: { x: 305, y: 56, width: 600, height: 722 },
    formSheet: { x: 335, y: 107, width: 540, height: 620 },
  },
  'iPad Pro 13" portrait': {
    sizeClass: "regular",
    sidebar: { mode: "overlay", width: 320 },
    column: { x: 180, width: 672 },
    margin: 20,
    bar: { placement: "toolbar", leading: "toggle" },
    toast: { x: 306, width: 420 },
    modal: { x: 206, y: 298, width: 620, height: 780 },
    formSheet: { x: 246, y: 378, width: 540, height: 620 },
  },
  'iPad Pro 13" landscape': {
    sizeClass: "regular",
    sidebar: { mode: "tiled", width: 320 },
    column: { x: 512, width: 672 },
    margin: 20,
    bar: { placement: "toolbar", leading: "none" },
    toast: { x: 638, width: 420 },
    modal: { x: 378, y: 126, width: 620, height: 780 },
    formSheet: { x: 418, y: 206, width: 540, height: 620 },
  },
  "Mac window": {
    sizeClass: "regular",
    sidebar: { mode: "tiled", width: 246 },
    column: { x: 503, width: 520 },
    margin: 16,
    bar: { placement: "toolbar", leading: "none" },
    toast: { x: 602, width: 323 },
    modal: { x: 400, y: 120, width: 480, height: 560 },
    formSheet: { x: 432, y: 162, width: 416, height: 477 },
  },
};

function frame(name: string): (typeof DEVICES)[number] {
  const found = DEVICES.find((device) => device.name === name);
  if (found === undefined) throw new Error(`No device frame ${name}`);
  return found;
}

describe("resolveLayout", () => {
  it("has one expectation per device frame", () => {
    expect(Object.keys(EXPECTED).sort()).toEqual(
      DEVICES.map((device) => device.name).sort(),
    );
  });

  it.each(DEVICES.map((device) => [device.name, device] as const))(
    "%s",
    (name, device) => {
      const spec = resolveLayout(device.input);
      const expected = EXPECTED[name];
      expect({
        sizeClass: spec.sizeClass,
        sidebar: { mode: spec.sidebar.mode, width: spec.sidebar.width },
        column: spec.column,
        margin: spec.margin,
        bar: spec.bar,
        toast: { x: spec.regions.toast.x, width: spec.regions.toast.width },
        modal: spec.modal,
        formSheet: spec.formSheet,
      }).toEqual(expected);
    },
  );

  it("re-centres the column when the tiled sidebar is hidden", () => {
    const ipad = resolveLayout({
      ...frame('iPad Pro 13" landscape').input,
      isSidebarHidden: true,
    });
    expect(ipad.column).toEqual({ x: 352, width: 672 });
    expect(ipad.bar.leading).toBe("toggle");
    const duo = resolveLayout({
      ...frame("Duo, open landscape").input,
      isSidebarHidden: true,
    });
    expect(duo.column).toEqual({ x: 108, width: 672 });
    expect(duo.bar.leading).toBe("toggle");
  });

  it("keeps the iPad portrait overlay from reflowing the column", () => {
    const spec = resolveLayout({
      ...frame('iPad Pro 11" portrait').input,
      isSidebarHidden: true,
    });
    expect(spec.sidebar).toEqual({
      mode: "overlay",
      width: 320,
      isHidden: false,
    });
    expect(spec.column).toEqual({ x: 81, width: 672 });
  });

  it("keeps the Duo outer content off the rail but lets the sheet span the display", () => {
    const spec = resolveLayout(frame("Duo, closed (outer)").input);
    expect(spec.pane).toEqual({ x: 0, y: 0, width: 402, height: 678 });
    expect(spec.regions.sheet).toEqual({ x: 0, y: 0, width: 466, height: 678 });
    expect(spec.regions.display).toEqual({
      x: 0,
      y: 0,
      width: 402,
      height: 678,
    });
    expect(spec.regions.alert.width).toBe(402);
  });

  it("puts alerts and the conversation in the trailing half of a book", () => {
    const spec = resolveLayout(frame("Duo, open landscape: book").input);
    expect(spec.pane).toEqual({ x: 496, y: 0, width: 391, height: 669 });
    expect(spec.regions.alert).toEqual({
      x: 496,
      y: 0,
      width: 391,
      height: 669,
    });
  });

  it("splits tabletop into reading on top and input on the base", () => {
    const spec = resolveLayout(frame("Duo, open portrait: tabletop").input);
    expect(spec.regions.reading).toEqual({
      x: 0,
      y: 30,
      width: 669,
      height: 425,
    });
    expect(spec.regions.composer).toEqual({
      x: 0,
      y: 496,
      width: 669,
      height: 435,
    });
    expect(spec.regions.alert).toEqual({ x: 0, y: 0, width: 669, height: 455 });
    expect(spec.regions.toast.y).toBe(30);
    expect(spec.regions.sheet).toEqual({
      x: 0,
      y: 496,
      width: 669,
      height: 455,
    });
  });

  it("decides the size class at 600, unless the system trait says otherwise", () => {
    const phone = frame("iPhone 17 / 18 Pro").input;
    const at = (width: number): string =>
      resolveLayout({ ...phone, window: { width, height: 900 } }).sizeClass;
    expect(at(599)).toBe("compact");
    expect(at(600)).toBe("regular");
    const ipad = frame('iPad Pro 13" landscape').input;
    expect(resolveLayout({ ...ipad, sizeClass: "compact" }).sidebar.mode).toBe(
      "drawer",
    );
  });
});
