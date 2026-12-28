import {
  catalogFamilies,
  catalogModel,
  modelSummary,
  providerById,
  makerOf,
  providerOf,
  usageLabel,
} from "@/modules/models/lib/catalog";
import {
  ON_DEVICE_CATALOG_ANDROID,
  ON_DEVICE_CATALOG_APPLE,
} from "@/lib/onDevice/catalog";

describe("bundled model catalog", () => {
  it("knows a cloud model's facts by its bare name or any tag", () => {
    expect(catalogModel("glm-5.3")?.usage).toBe(3);
    expect(catalogModel("glm-5.3:cloud")?.usage).toBe(3);
    expect(catalogModel("gpt-oss:120b")?.context).toBe(131072);
  });

  it("gives a tag its own line when the copy has one", () => {
    expect(modelSummary("gpt-oss:20b")).toBe("OpenAI’s smaller, quicker open model");
    expect(modelSummary("gpt-oss:120b")).toBe("OpenAI’s open model for reasoning");
    expect(modelSummary("deepseek-v4.1-flash:1017")).toBe("A faster, more capable build");
    expect(modelSummary("not-a-model")).toBeUndefined();
  });

  it("resolves a provider from the catalog, else from the first word of the name", () => {
    expect(providerOf("kimi-k3.1-pro")?.label).toBe("Moonshot AI");
    expect(providerOf("glm-9")?.id).toBe("zai");
    expect(providerOf("hy9")?.id).toBe("hunyuan");
    expect(providerOf("lfm9")?.id).toBe("liquid");
    expect(providerOf("d1-omni")?.id).toBe("liquid");
    expect(providerOf("inkling-2-small")?.monogram).toBe("TM");
    expect(providerOf("unheard-of")).toBeNull();
  });

  it("gives a model of no known maker its first letter as a mark", () => {
    expect(makerOf("mixtral").logo).toBe("mistral-color");
    expect(makerOf("smollm2")).toMatchObject({ logo: null, monogram: "S" });
  });

  it("does not give a model built on another's to the maker of the first", () => {
    expect(providerOf("llama3-chatqa")?.id).toBe("nvidia");
    for (const name of ["llama2-uncensored", "llama3-groq-tool-use", "mistral-openorca:7b"]) {
      expect(providerOf(name)).toBeNull();
    }
    expect(makerOf("llama2-chinese")).toMatchObject({ logo: null, monogram: "L" });
    expect(providerOf("llama3.2-vision")?.id).toBe("meta");
  });

  it("finds a provider by id", () => {
    expect(providerById("openai")?.logo).toBe("openai");
  });

  it("words the usage tiers as the design does", () => {
    expect(usageLabel(1)).toBe("Low usage");
    expect(usageLabel(4)).toBe("Extra High usage");
  });

  it("covers every family the on-device engine offers, with its own line", () => {
    const families = [...ON_DEVICE_CATALOG_APPLE, ...ON_DEVICE_CATALOG_ANDROID].map((m) => m.split(":")[0] ?? "");
    for (const family of new Set(families)) {
      expect(catalogFamilies()).toContain(family);
      expect(catalogModel(family)?.localSummary).toBeTruthy();
      expect(catalogModel(family)?.isLocal).toBe(true);
    }
  });

  it("lists cloud models with a provider, a line and a Popular position", () => {
    for (const name of catalogFamilies()) {
      const entry = catalogModel(name);
      if (!entry?.isCloud) continue;
      expect(entry.provider).not.toBeNull();
      expect(entry.summary.length).toBeGreaterThan(0);
      expect(entry.popularRank).not.toBeNull();
    }
  });
});
