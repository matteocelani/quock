import { profileSubtitle } from "@/modules/chat/lib/profileSubtitle";

describe("profileSubtitle", () => {
  it("names the plan and where the row leads", () => {
    expect(profileSubtitle("free")).toBe("Free plan · Settings");
    expect(profileSubtitle("PRO")).toBe("Pro plan · Settings");
  });
  it("falls back to Settings when the account reports no plan", () => {
    expect(profileSubtitle(undefined)).toBe("Settings");
    expect(profileSubtitle("  ")).toBe("Settings");
  });
});
