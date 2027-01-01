import { attachPanelRoom } from "@/components/chat/attachPanelRoom";

describe("attachPanelRoom", () => {
  it("is what lies between the header and everything under the panel", () => {
    expect(attachPanelRoom({ windowHeight: 900, headerBottom: 100, below: 300, gap: 8 })).toBe(492);
  });

  it("is never negative under a composer that fills the window", () => {
    expect(attachPanelRoom({ windowHeight: 500, headerBottom: 100, below: 450, gap: 8 })).toBe(0);
  });
});
