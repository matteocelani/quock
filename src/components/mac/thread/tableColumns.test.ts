import { tableColumns } from "@/components/mac/thread/tableColumns";

const total = (columns: readonly number[]): number => columns.reduce((sum, width) => sum + width, 0);

describe("tableColumns", () => {
  it("keeps the drawn width while the words fit", () => {
    expect(tableColumns([5, 12, 8], 640, 1)).toEqual([128, 128, 128]);
  });

  it("gives the free room to the columns that need it, never past the reading column", () => {
    const columns = tableColumns([5, 400, 60], 640, 1);
    expect(columns[0]).toBe(128);
    expect(columns[1]).toBeGreaterThan(columns[2] ?? 0);
    expect(total(columns)).toBeLessThanOrEqual(640);
  });

  it("scrolls sideways at the drawn width when there are too many columns", () => {
    expect(tableColumns([50, 50, 50, 50, 50, 50], 640, 1)).toEqual([128, 128, 128, 128, 128, 128]);
  });

  it("grows with the reading size", () => {
    expect(tableColumns([5], 820, 1.5)).toEqual([192]);
  });
});
