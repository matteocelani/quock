import { containsPattern } from "@/lib/db/likePattern";

describe("containsPattern", () => {
  it("wraps the term so it matches anywhere", () => {
    expect(containsPattern("regex")).toBe("%regex%");
  });
  it("escapes the characters LIKE treats as wildcards", () => {
    expect(containsPattern("50%_off")).toBe("%50\\%\\_off%");
    expect(containsPattern("a\\b")).toBe("%a\\\\b%");
  });
});
