import { photoStamp } from "@/modules/chat/lib/photoStamp";

// The reader's clock, whichever the machine running the tests has.
const clock = (hours: number, minutes: number): string =>
  new Date(2026, 0, 1, hours, minutes).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

describe("photoStamp", () => {
  const now = new Date(2026, 11, 2, 15, 0);
  it("says today and yesterday in words", () => {
    expect(photoStamp(new Date(2026, 11, 2, 9, 41).getTime(), now)).toBe(`Today, ${clock(9, 41)}`);
    expect(photoStamp(new Date(2026, 11, 1, 21, 5).getTime(), now)).toBe(`Yesterday, ${clock(21, 5)}`);
  });
  it("gives the date for anything older", () => {
    expect(photoStamp(new Date(2026, 10, 12, 9, 41).getTime(), now)).toBe(`12 Nov 2026, ${clock(9, 41)}`);
  });
  it("leaves the 12 or 24 hours to the reader's settings", () => {
    const format = jest.spyOn(Date.prototype, "toLocaleTimeString");
    photoStamp(new Date(2026, 11, 2, 21, 5).getTime(), now);
    expect(format.mock.calls[0]?.[0]).toBeUndefined();
    format.mockRestore();
  });
});
