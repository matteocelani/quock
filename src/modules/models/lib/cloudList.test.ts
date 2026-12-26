import { useLocalModelNamesStore } from "@/lib/stores/localModelNames.store";
import type { CloudModel } from "@/modules/models/api/models";
import {
  buildCloudList,
  describeCloudModel,
  filterCounts,
  formatContext,
  highlightName,
} from "@/modules/models/lib/cloudList";

const vision = { capabilities: ["completion", "vision"], contextLength: 1_048_576 };
const plain = { capabilities: ["completion"], contextLength: 262_144 };
const models: CloudModel[] = [
  { name: "gpt-oss:20b" },
  { name: "glm-5.3-flash:cloud", isRecommended: true, requiredPlan: "pro" },
  { name: "deepseek-v4.1-flash:1017" },
  { name: "glm-5.3" },
  { name: "brand-new-model" },
];
const details = new Map([
  ["gpt-oss:20b", plain],
  ["glm-5.3-flash:cloud", vision],
  ["deepseek-v4.1-flash:1017", vision],
  ["glm-5.3", plain],
]);

describe("formatContext", () => {
  it("reads binary windows the way ollama.com prints them", () => {
    expect(formatContext(1_048_576)).toBe("1M");
    expect(formatContext(262_144)).toBe("256K");
    expect(formatContext(131_072)).toBe("128K");
  });
  it("reads round windows in thousands", () => {
    expect(formatContext(500_000)).toBe("500K");
    expect(formatContext(1_000_000)).toBe("1M");
    expect(formatContext(1_500_000)).toBe("1.5M");
  });
});

describe("describeCloudModel", () => {
  it("joins the live details, the plan and the bundled file", () => {
    const entry = describeCloudModel(models[1] as CloudModel, vision);
    expect(entry).toMatchObject({ family: "glm-5.3-flash", hasVision: true, isPro: true, usage: 2 });
    expect(entry.provider?.label).toBe("Z.ai");
    expect(entry.summary).toBe("Fast coding and multi-step tasks");
  });
  it("falls back to the bundled context while /api/show has not answered", () => {
    expect(describeCloudModel(models[3] as CloudModel, undefined).context).toBe(1_048_576);
  });
  it("shows fewer facts, not wrong ones, for a model it has never heard of", () => {
    const entry = describeCloudModel(models[4] as CloudModel, undefined);
    expect(entry).toMatchObject({ provider: null, usage: null, context: null, summary: undefined, hasVision: false });
  });
});

describe("buildCloudList", () => {
  const base = { models, details, filters: [], query: "" } as const;

  it("keeps Ollama's suggestions apart and orders the rest by ollama.com's Popular order", () => {
    const list = buildCloudList(base);
    expect(list.suggested.map((e) => e.model.name)).toEqual(["glm-5.3-flash:cloud"]);
    expect(list.more.map((e) => e.model.name)).toEqual([
      "deepseek-v4.1-flash:1017",
      "glm-5.3",
      "gpt-oss:20b",
      "brand-new-model",
    ]);
  });

  it("lifts the model in use out of both lists into its own row", () => {
    const list = buildCloudList({ ...base, inUseName: "glm-5.3" });
    expect(list.inUse?.model.name).toBe("glm-5.3");
    expect(list.more.map((e) => e.model.name)).toEqual(["deepseek-v4.1-flash:1017", "gpt-oss:20b", "brand-new-model"]);
    expect(list.matches.map((e) => e.model.name)).toContain("glm-5.3");
  });

  it("finds the model in use under the name the chat stored", () => {
    expect(buildCloudList({ ...base, inUseName: "glm-5.3-flash" }).inUse?.model.name).toBe("glm-5.3-flash:cloud");
    expect(buildCloudList({ ...base, inUseName: "glm-5.3-flash" }).suggested).toEqual([]);
  });

  it("leaves the cloud twin of a local model in use an ordinary row", () => {
    useLocalModelNamesStore.setState({ names: ["gpt-oss:20b"] });
    const twin: CloudModel = { name: "gpt-oss:20b-cloud" };
    const list = buildCloudList({
      ...base,
      models: [twin],
      inUseName: "gpt-oss:20b",
    });
    const picked = buildCloudList({
      ...base,
      models: [twin],
      inUseName: twin.name,
    });
    useLocalModelNamesStore.setState({ names: [] });
    expect(list.inUse).toBeNull();
    expect(list.more.map((e) => e.model.name)).toEqual([twin.name]);
    expect(picked.inUse?.model.name).toBe(twin.name);
  });

  it("keeps the row in use through a filter or a search it matches, never back in a list", () => {
    const filtered = buildCloudList({ ...base, inUseName: "glm-5.3-flash:cloud", filters: ["vision"] });
    expect(filtered.inUse?.model.name).toBe("glm-5.3-flash:cloud");
    expect(filtered.suggested).toEqual([]);
    const searched = buildCloudList({ ...base, inUseName: "glm-5.3", query: "glm" });
    expect(searched.inUse?.model.name).toBe("glm-5.3");
    expect(searched.more).toEqual([]);
    expect(searched.suggested.map((e) => e.model.name)).toEqual(["glm-5.3-flash:cloud"]);
  });

  it("drops the row in use when the filters or the search leave it out", () => {
    const filtered = buildCloudList({ ...base, inUseName: "glm-5.3", filters: ["vision"] });
    expect(filtered.inUse).toBeNull();
    expect(filtered.matches.map((e) => e.model.name)).not.toContain("glm-5.3");
    const searched = buildCloudList({ ...base, inUseName: "glm-5.3", query: "gpt" });
    expect(searched.inUse).toBeNull();
  });

  it("shows no row for a model in use that the cloud no longer lists", () => {
    const list = buildCloudList({ ...base, inUseName: "retired-model" });
    expect(list.inUse).toBeNull();
    expect(list.more).toHaveLength(4);
  });

  it("counts each chip over every model, whatever is filtered", () => {
    const expected = { vision: 2, context: 2, usage: 3 };
    expect(filterCounts(buildCloudList(base).all)).toEqual(expected);
    expect(filterCounts(buildCloudList({ ...base, filters: ["vision"] }).all)).toEqual(expected);
  });

  it("applies every active chip at once", () => {
    const list = buildCloudList({ ...base, filters: ["vision", "usage"] });
    expect(list.matches.map((e) => e.model.name)).toEqual(["glm-5.3-flash:cloud", "deepseek-v4.1-flash:1017"]);
  });

  it("searches the displayed name", () => {
    expect(buildCloudList({ ...base, query: " GPT" }).matches.map((e) => e.model.name)).toEqual(["gpt-oss:20b"]);
    expect(buildCloudList({ ...base, query: "zzz" }).matches).toEqual([]);
  });
});

describe("highlightName", () => {
  it("cuts the name around the match", () => {
    expect(highlightName("gemma4", "gemma")).toEqual([
      { text: "gemma", isMatch: true },
      { text: "4", isMatch: false },
    ]);
  });
  it("leaves the name whole without a match", () => {
    expect(highlightName("gemma4", "")).toEqual([{ text: "gemma4", isMatch: false }]);
    expect(highlightName("gemma4", "x")).toEqual([{ text: "gemma4", isMatch: false }]);
  });
});
