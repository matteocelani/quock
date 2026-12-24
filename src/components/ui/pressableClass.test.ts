import { splitPressableClass, splitPressableStyle } from "@/components/ui/pressableClass";

describe("splitPressableClass", () => {
  it("paints fill, corners and opacity once, on the inner view", () => {
    const { outer, inner } = splitPressableClass("items-center rounded-full bg-fill-tertiary opacity-40");
    expect(outer).toBeUndefined();
    expect(inner).toBe("items-center rounded-full bg-fill-tertiary opacity-40");
  });

  it("keeps margins and position on the outer view only", () => {
    const { outer, inner } = splitPressableClass("absolute top-0 mt-2 flex-row");
    expect(outer).toBe("absolute top-0 mt-2");
    expect(inner).toBe("flex-row");
  });

  it("sizes both views so the inner one fills the touchable", () => {
    const { outer, inner } = splitPressableClass("w-full self-start flex-1 bg-primary");
    expect(outer).toBe("w-full self-start flex-1");
    expect(inner).toBe("w-full self-start flex-1 bg-primary");
  });
});

describe("splitPressableStyle", () => {
  it("puts a fill on the inner view only, sizes on both and margins outside", () => {
    const { outer, inner } = splitPressableStyle({ backgroundColor: "red", width: 40, marginTop: 4, borderRadius: 20 });
    expect(outer).toEqual({ width: 40, marginTop: 4 });
    expect(inner).toEqual({ backgroundColor: "red", width: 40, borderRadius: 20 });
  });
});
