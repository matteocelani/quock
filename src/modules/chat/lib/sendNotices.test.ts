import { describePageCuts, describePickFailures, pageCutNotice, topNotice } from "@/modules/chat/lib/sendNotices";
import { PDF_OCR_MAX_PAGES } from "@/modules/chat/constants";

describe("describePageCuts", () => {
  // One label for two causes told a 12-page scan that only its first 30 pages were read, which never happened.
  it("names the cause that actually happened", () => {
    expect(describePageCuts(new Set(["bytes"]))).toBe(
      "Some pages were too large to send.",
    );
    expect(describePageCuts(new Set(["error"]))).toContain("couldn't be prepared");
    expect(describePageCuts(new Set(["pages"]))).toContain(
      `first ${PDF_OCR_MAX_PAGES} pages`,
    );
  });

  // The toast clamps its body to two lines, so two reasons have to fit in a description that can still be read.
  it("says both when two documents cut for different reasons, and stays readable", () => {
    const description = describePageCuts(new Set(["error", "pages"]));
    expect(description).toContain(`first ${PDF_OCR_MAX_PAGES} pages`);
    expect(description).toContain("couldn't be prepared");
    expect(description.length).toBeLessThanOrEqual(80);
  });

  it("says nothing when nothing was cut", () => {
    expect(describePageCuts(new Set())).toBe("");
  });
});

describe("pageCutNotice", () => {
  it("warns with the sentence for each cause", () => {
    expect(pageCutNotice(new Set(["bytes"]))).toEqual({
      title: "Some pages were left out",
      description: "Some pages were too large to send.",
      tone: "warning",
    });
  });
});

describe("describePickFailures", () => {
  it("names the one file, and why", () => {
    expect(
      describePickFailures([{ filename: "locked.pdf", reason: "password" }]),
    ).toEqual({
      title: "Couldn't read locked.pdf.",
      description: "It's password protected. Your message was sent without it.",
      tone: "warning",
    });
  });

  // Two damaged documents in one send used to fire two toasts, and the store keeps only the last: the first was never
  // named while the model still received an empty placeholder for it.
  it("folds several failures into one notice, counting them all", () => {
    const notice = describePickFailures([
      { filename: "a.pdf", reason: "unreadable" },
      { filename: "b.pdf", reason: "password" },
    ]);
    expect(notice?.title).toBe("2 attachments weren't sent");
    expect(notice?.description).toBe("a.pdf and b.pdf couldn't be read.");
    expect(notice?.tone).toBe("warning");
  });

  // The toast body is two lines: eight joined filenames would clip away the part that makes it actionable.
  it("stops naming past the second file and counts the rest", () => {
    const notice = describePickFailures([
      { filename: "a.pdf", reason: "unreadable" },
      { filename: "b.pdf", reason: "password" },
      { filename: "c.jpg", reason: "write" },
      { filename: "d.pdf", reason: "unreadable" },
    ]);
    expect(notice?.title).toBe("4 attachments weren't sent");
    expect(notice?.description).toBe("a.pdf, b.pdf and 2 more couldn't be read.");
  });

  it("stays quiet when every pick made it", () => {
    expect(describePickFailures([])).toBeNull();
  });
});

describe("topNotice", () => {
  // The store is latest-wins, so the password failure used to be wiped by the trim notice that followed it.
  it("keeps the gravest notice, not the newest", () => {
    const notice = topNotice([
      { title: "Couldn't read locked.pdf.", tone: "error" },
      { title: "Document trimmed" },
    ]);
    expect(notice?.title).toBe("Couldn't read locked.pdf.");
  });

  it("keeps the first of equal weight, so the earliest cause is the one shown", () => {
    const notice = topNotice([{ title: "Some pages were left out" }, { title: "Document trimmed" }]);
    expect(notice?.title).toBe("Some pages were left out");
  });

  it("returns null when the send had nothing to say", () => {
    expect(topNotice([])).toBeNull();
  });
});
