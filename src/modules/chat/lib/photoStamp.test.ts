import { photoStamp } from "@/modules/chat/lib/photoStamp";

describe("photoStamp", () => {
  const now = new Date(2026, 11, 2, 15, 0);
  it("says today and yesterday in words", () => {
    expect(photoStamp(new Date(2026, 11, 2, 9, 41).getTime(), now)).toMatch(/^Today, 9:41\sAM$/);
    expect(photoStamp(new Date(2026, 11, 1, 21, 5).getTime(), now)).toMatch(/^Yesterday, 9:05\sPM$/);
  });
  it("gives the date for anything older", () => {
    expect(photoStamp(new Date(2026, 10, 12, 9, 41).getTime(), now)).toMatch(/^12 Nov 2026, 9:41\sAM$/);
  });
});
