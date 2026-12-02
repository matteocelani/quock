import { formatOnDeviceSummary } from "@/components/settings/onDeviceSummary";

describe("formatOnDeviceSummary", () => {
  it("reports an empty phone", () => {
    expect(formatOnDeviceSummary(0, 0)).toBe("None installed");
  });
  it("uses the singular for one model", () => {
    expect(formatOnDeviceSummary(1, 500 * 1024 * 1024)).toBe("1 model · 500 MB");
  });
  it("sums several models with one decimal of GB", () => {
    expect(formatOnDeviceSummary(2, 2.6 * 1024 ** 3)).toBe("2 models · 2.6 GB");
  });
});
