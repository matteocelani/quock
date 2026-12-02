import { formatAgreedOn } from "@/modules/settings/lib/aiData";

describe("formatAgreedOn", () => {
  it("writes the day in full", () => {
    expect(formatAgreedOn(new Date(2026, 2, 14, 12).getTime())).toBe("March 14, 2026");
  });

  it("is null before consent", () => {
    expect(formatAgreedOn(null)).toBeNull();
  });
});
