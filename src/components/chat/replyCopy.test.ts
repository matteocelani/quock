import {
  domainOf,
  getReplyNotice,
  thoughtLabel,
  toolStatusLine,
} from "@/components/chat/replyCopy";

describe("getReplyNotice", () => {
  it("maps each persisted code to its own glyph and copy", () => {
    expect(getReplyNotice("network").icon).toBe("wifi-off");
    expect(getReplyNotice("subscription").icon).toBe("gauge");
    expect(getReplyNotice("cloud").title).toBe("Couldn’t finish this reply.");
  });
  it("treats a missing code as unexpected", () => {
    expect(getReplyNotice(null)).toEqual(getReplyNotice("unknown"));
  });
});

describe("toolStatusLine", () => {
  it("names the query for a search", () => {
    expect(toolStatusLine("web_search", "kyoto hours")).toEqual({
      label: "Searching the web for",
      target: "kyoto hours…",
    });
  });
  it("names only the domain for a fetch", () => {
    expect(
      toolStatusLine("web_fetch", "https://www.wikipedia.org/wiki/Tour?x=1"),
    ).toEqual({ label: "Opening", target: "wikipedia.org…" });
  });
});

describe("domainOf", () => {
  it("falls back to the raw text when there is no scheme", () => {
    expect(domainOf("example.com")).toBe("example.com");
  });
});

describe("thoughtLabel", () => {
  it("formats seconds and minutes", () => {
    expect(thoughtLabel(0, 8000)).toBe("Thought for 8s");
    expect(thoughtLabel(0, 65000)).toBe("Thought for 1m 5s");
    expect(thoughtLabel(0, 120000)).toBe("Thought for 2m");
  });
  it("never reads as zero seconds", () => {
    expect(thoughtLabel(0, 100)).toBe("Thought for 1s");
  });
  it("falls back when the span is unknown", () => {
    expect(thoughtLabel(null, null)).toBe("Thought");
    expect(thoughtLabel(5, 1)).toBe("Thought");
  });
});
