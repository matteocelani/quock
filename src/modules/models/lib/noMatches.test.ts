import { describeNoMatches } from "@/modules/models/lib/localModels";

describe("describeNoMatches", () => {
  it("names both lists while a search spans them", () => {
    expect(describeNoMatches("llama", [], true)).toBe("Nothing on this iPhone or on Ollama Cloud\nis named “llama”.");
  });
  it("names the filter that leaves nothing", () => {
    expect(describeNoMatches("", ["Sees images", "Lower usage"], false)).toBe(
      "No cloud model matches Sees images and Lower usage.",
    );
    expect(describeNoMatches("kimi", ["Sees images"], false)).toBe("No model named “kimi”\nmatches Sees images.");
    expect(describeNoMatches("zzz", [], false)).toBe("No model is named “zzz”.");
  });
});
