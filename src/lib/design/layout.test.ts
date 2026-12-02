import {
  bottomSheetWidth,
  formSheetSize,
  isRegularWidth,
  isSidebarTiled,
  modalSize,
} from "@/lib/design/layout";

describe("layout size classes", () => {
  it("treats 744pt as the first regular width", () => {
    expect(isRegularWidth(743)).toBe(false);
    expect(isRegularWidth(744)).toBe(true);
  });

  it("tiles the sidebar only in regular landscape", () => {
    expect(isSidebarTiled(402, 874)).toBe(false);
    expect(isSidebarTiled(744, 1133)).toBe(false);
    expect(isSidebarTiled(1133, 744)).toBe(true);
    expect(isSidebarTiled(1280, 800)).toBe(true);
  });

  it("sizes the model modal per screen class", () => {
    expect(modalSize({ width: 834, height: 1210 })).toEqual({ width: 600, height: 760 });
    expect(modalSize({ width: 1376, height: 1032 })).toEqual({ width: 620, height: 780 });
    expect(modalSize({ width: 1032, height: 1376 })).toEqual({ width: 620, height: 780 });
  });

  it("keeps modals inside a short window", () => {
    expect(modalSize({ width: 1133, height: 744 })).toEqual({ width: 600, height: 632 });
    expect(formSheetSize({ width: 1133, height: 744 })).toEqual({ width: 540, height: 620 });
    expect(formSheetSize({ width: 800, height: 600 })).toEqual({ width: 540, height: 488 });
  });

  it("caps a bottom sheet only on a wide display", () => {
    expect(bottomSheetWidth(402)).toBeNull();
    expect(bottomSheetWidth(744)).toBe(640);
    expect(bottomSheetWidth(1376)).toBe(640);
  });
});
