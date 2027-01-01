import { fileExtension, fileLabel, invalidReasonLines, invalidReasonText, TOTAL_TOO_LARGE_TEXT } from "@/modules/chat/lib/attachmentLabel";

describe("attachmentLabel", () => {
  it("splits the extension off the title", () => {
    expect(fileLabel("Budget 2026.pdf", 1_300_000)).toEqual({ title: "Budget 2026", meta: "PDF · 1.2 MB" });
  });
  it("keeps a name without extension whole and drops an unknown size", () => {
    expect(fileLabel("README", 0)).toEqual({ title: "README", meta: "" });
  });
  it("treats a leading dot as no extension", () => {
    expect(fileExtension(".env")).toBe("");
  });
  it("words each rejection in one short line", () => {
    expect(invalidReasonText("too_large", "a.pdf")).toBe("Too large · 20 MB max");
    expect(invalidReasonText("vision_required", "a.jpg")).toBe("Needs a vision model");
    expect(invalidReasonText("unsupported_type", "Plan.DWG")).toBe("Can’t read .dwg");
    expect(invalidReasonText("unsupported_type", "plan")).toBe("Can’t read this file");
    expect(invalidReasonText("unsupported_type", "Plans v1.2", "inode/directory")).toBe("Can’t read a folder");
  });
  it("states the combined cap", () => {
    expect(TOTAL_TOO_LARGE_TEXT).toBe("Over 20 MB together. Remove one to send.");
  });
});

describe("invalidReasonLines", () => {
  it("breaks a photo's vision reason in two and leaves the rest whole", () => {
    expect(invalidReasonLines("vision_required", "a.jpg", true)).toEqual(["Needs a", "vision model"]);
    expect(invalidReasonLines("too_large", "a.pdf", false)).toEqual(["Too large · 20 MB max"]);
  });
});
