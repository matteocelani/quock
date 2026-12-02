import {
  domainOf,
  mergeSources,
  sourceChips,
  sourcesFromToolResult,
} from "@/modules/chat/lib/sources";

describe("domainOf", () => {
  it("keeps the host only", () => {
    expect(domainOf("https://www.kyoto.travel/en/spots?x=1")).toBe("kyoto.travel");
    expect(domainOf("example.com")).toBe("example.com");
  });
});

describe("sourcesFromToolResult", () => {
  it("reads every search hit that has a web address", () => {
    const json = JSON.stringify([
      { title: "Forecast", url: "https://jma.go.jp/a", content: "x" },
      { title: "", url: "https://kyoto.travel/b", content: "y" },
      { title: "No link", content: "z" },
    ]);
    expect(sourcesFromToolResult("web_search", "", json)).toEqual([
      { title: "Forecast", url: "https://jma.go.jp/a" },
      { title: "kyoto.travel", url: "https://kyoto.travel/b" },
    ]);
  });
  it("takes the fetched page with the title the page returned", () => {
    const json = JSON.stringify({ title: "Tour de France", content: "", links: [] });
    expect(
      sourcesFromToolResult("web_fetch", "https://en.wikipedia.org/wiki/T", json),
    ).toEqual([{ title: "Tour de France", url: "https://en.wikipedia.org/wiki/T" }]);
  });
  it("ignores unreadable results and other tools", () => {
    expect(sourcesFromToolResult("web_search", "", "Tool web_search failed.")).toEqual([]);
    expect(sourcesFromToolResult("remember_fact", "", "[]")).toEqual([]);
  });
});

describe("mergeSources", () => {
  it("drops a page already read and keeps the first order", () => {
    const a = { title: "A", url: "https://a.com" };
    const b = { title: "B", url: "https://b.com" };
    expect(mergeSources([a], [b, a])).toEqual([a, b]);
  });
});

describe("sourceChips", () => {
  it("shows three distinct sites and counts the pages beyond them", () => {
    const sources = ["jma.go.jp", "japan-guide.com", "kyoto.travel", "weathernews.jp", "timeout.com"].map(
      (host) => ({ title: host, url: `https://${host}/p` }),
    );
    expect(sourceChips(sources)).toEqual({
      domains: ["jma.go.jp", "japan-guide.com", "kyoto.travel"],
      moreCount: 2,
    });
  });
  it("has no count for a short list", () => {
    const sources = [{ title: "x", url: "https://kyoto.travel/a" }, { title: "y", url: "https://timeout.com/b" }];
    expect(sourceChips(sources).moreCount).toBe(0);
  });
});
