import { formatPlanLabel } from "@/modules/settings/lib/accountFacts";

describe("formatPlanLabel", () => {
  it("capitalises the plan word", () => {
    expect(formatPlanLabel("free")).toBe("Free");
    expect(formatPlanLabel("PRO")).toBe("Pro");
  });

  it("returns null when there is no plan to show", () => {
    expect(formatPlanLabel(undefined)).toBeNull();
    expect(formatPlanLabel("  ")).toBeNull();
  });
});
