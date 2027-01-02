import { cardToastArea } from "@/components/layout/toastArea";
import { DEVICES } from "@/lib/device/devices";
import { resolveLayout } from "@/lib/device/resolveLayout";

describe("cardToastArea", () => {
  it("puts the toast under the Settings card's bar, as the iPad frames draw it", () => {
    const frame = DEVICES.find((device) => device.name === 'iPad Pro 13" landscape');
    const card = frame === undefined ? null : resolveLayout(frame.input).formSheet;
    expect(card).toEqual({ x: 418, y: 206, width: 540, height: 620 });
    expect(card === null ? null : cardToastArea(card)).toEqual({ x: 418, width: 540, top: 272 });
  });
});
