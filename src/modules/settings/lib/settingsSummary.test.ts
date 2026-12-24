import {
  countCustomInstructions,
  formatChatSize,
  formatClearChatsMessage,
  formatCustomCount,
  formatFactCount,
  formatMemoryValue,
  formatOnDeviceSummary,
} from "@/modules/settings/lib/settingsSummary";

describe("settingsSummary", () => {
  it("counts only the reworded instructions", () => {
    expect(countCustomInstructions(null, null)).toBe(0);
    expect(countCustomInstructions("x", null)).toBe(1);
    expect(countCustomInstructions(null, "y")).toBe(1);
    expect(countCustomInstructions("x", "y")).toBe(2);
  });

  it("formats the custom count", () => {
    expect(formatCustomCount(0)).toBe("Default");
    expect(formatCustomCount(1)).toBe("1 custom");
    expect(formatCustomCount(2)).toBe("2 custom");
  });

  it("formats the memory value and the fact count", () => {
    expect(formatMemoryValue(true)).toBe("On");
    expect(formatMemoryValue(false)).toBe("Off");
    expect(formatFactCount(5, 50)).toBe("5 of 50");
  });

  it("shows an emptied history as zero, not a dash", () => {
    expect(formatChatSize(0)).toBe("0 KB");
    expect(formatChatSize(48 * 1024)).toBe("48 KB");
  });

  it("words the clear-chats choice with both sizes", () => {
    expect(formatClearChatsMessage(48 * 1024, 212 * 1024)).toBe(
      "My chats use 48 KB; all chats on this iPhone use 212 KB. This can’t be undone.",
    );
  });

  it("says one size when every chat on the device is the user's", () => {
    expect(formatClearChatsMessage(48 * 1024, 48 * 1024)).toBe("Your chats use 48 KB. This can’t be undone.");
  });
});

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
