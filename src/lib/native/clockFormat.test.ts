import { formatClock } from "@/lib/native/clockFormat";

const mockIs24Hour = jest.fn();
jest.mock("expo", () => ({ requireOptionalNativeModule: () => ({ is24Hour: (): boolean => mockIs24Hour() }) }));

const at = (hours: number, minutes: number): string => formatClock(new Date(2026, 11, 29, hours, minutes));

it("follows the iPhone's 24-hour switch, also when it changes while the app runs", () => {
  mockIs24Hour.mockReturnValue(true);
  expect([at(16, 35), at(9, 5), at(0, 5)]).toEqual(["16:35", "09:05", "00:05"]);
  mockIs24Hour.mockReturnValue(false);
  expect([at(16, 35), at(0, 5)]).toEqual([expect.stringMatching(/^4:35\sPM$/), expect.stringMatching(/^12:05\sAM$/)]);
});
