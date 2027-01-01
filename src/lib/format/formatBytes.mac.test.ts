import { formatBytes } from "@/lib/format/formatBytes";

jest.mock("@/lib/device/macBuild", () => ({ IS_MAC_BUILD: true }));

it("counts in thousands on the Mac, as the Finder does", () => {
  expect(formatBytes(999)).toBe("999 B");
  expect(formatBytes(47_000)).toBe("47 KB");
  expect(formatBytes(1_200_383)).toBe("1.2 MB");
  expect(formatBytes(1_500_000_000)).toBe("1.50 GB");
});
