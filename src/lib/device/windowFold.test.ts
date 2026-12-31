import { poseForFold } from "@/lib/device/windowFold";

describe("poseForFold", () => {
  it("is flat with no fold", () => {
    expect(poseForFold(null)).toEqual({ kind: "flat", fold: null });
  });

  it("reads a vertical band as a book and a horizontal one as a table", () => {
    const vertical = { x: 455.5, y: 0, width: 40, height: 669 };
    const horizontal = { x: 0, y: 455.5, width: 669, height: 40 };
    expect(poseForFold(vertical)).toEqual({ kind: "book", fold: vertical });
    expect(poseForFold(horizontal)).toEqual({ kind: "tabletop", fold: horizontal });
  });
});
