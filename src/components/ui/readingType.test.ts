import { scaledTextStyle } from "@/components/ui/readingType";
import { macReadingType } from "@/lib/design/tokens/components/macThread";

describe("scaledTextStyle", () => {
  it("grows the variant's size and leading, and what the caller set over them", () => {
    expect(scaledTextStyle("reply", undefined, 1.5)).toEqual({ fontSize: 21, lineHeight: 31.5 });
    expect(scaledTextStyle("reply", [{ lineHeight: 20 }, { marginBottom: 10, color: "red" }], 1.5)).toEqual({
      fontSize: 21,
      lineHeight: 30,
      marginBottom: 15,
      color: "red",
    });
  });

  it("leaves a span without a variant to inherit", () => {
    expect(scaledTextStyle(undefined, { color: "red" }, 1.5)).toEqual({ color: "red" });
  });

  it("starts from the sizes the Mac build gives the same classes", () => {
    const before = process.env.EXPO_PUBLIC_MAC;
    process.env.EXPO_PUBLIC_MAC = "1";
    let sizes: Record<string, [string, { lineHeight: string }]> = {};
    jest.isolateModules(() => {
      const config = jest.requireActual<{ theme: { extend: { fontSize: typeof sizes } } }>("../../../tailwind.config.js");
      sizes = config.theme.extend.fontSize;
    });
    if (before === undefined) delete process.env.EXPO_PUBLIC_MAC;
    else process.env.EXPO_PUBLIC_MAC = before;
    for (const [variant, { fontSize, lineHeight }] of Object.entries(macReadingType)) {
      const name = variant.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).replace(/(\d)/, "-$1");
      expect([name, sizes[name]?.[0], sizes[name]?.[1].lineHeight]).toEqual([name, `${fontSize}px`, `${lineHeight}px`]);
    }
  });
});
