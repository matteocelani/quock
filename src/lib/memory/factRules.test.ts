import { normalizeFactKey } from "@/lib/memory/factRules";

describe("normalizeFactKey", () => {
  it("folds width, case and a closing full stop", () => {
    expect(normalizeFactKey("Ｐrefers metric units！")).toBe(
      "prefers metric units",
    );
  });

  it("keeps facts that differ in meaning apart", () => {
    expect(normalizeFactKey("Lives in Milan")).not.toBe(
      normalizeFactKey("Lived in Milan"),
    );
  });
});
