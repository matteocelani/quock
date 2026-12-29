/** @jest-environment node */
/* global Buffer, jest, describe, it, expect, beforeEach, afterEach */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  curatedBuilds,
  onlyModels,
  refreshFile,
} = require("./local-catalog.cjs");
const {
  buildFacts,
  onlyGguf,
  parseLibraryPage,
  sampleTensors,
  ternaryFacts,
} = require("./local-catalog-sources.cjs");
// Both, as the list of templates sits in either.
const { ENGINE_TEMPLATES, INSTALL_BODY_RATIO, INSTALL_HEAD_RATIO } = {
  ...require("@/lib/onDevice/catalog"),
  ...require("@/modules/models/constants"),
};

const ROOT = path.resolve(module.path, "..");
const BUNDLED = path.join(ROOT, "src/modules/models/data/local-catalog.json");
const CURATED = curatedBuilds(
  fs.readFileSync(path.join(ROOT, "src/lib/onDevice/catalog.ts"), "utf8"),
);
const TODAY = "2027-01-01";
const HTML = "<!DOCTYPE html><title>Ollama</title>";

let folder;
let file;
let good;
let last;
beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "local-catalog-"));
  file = path.join(folder, "local-catalog.json");
  fs.copyFileSync(BUNDLED, file);
  good = fs.readFileSync(file, "utf8");
  last = JSON.parse(good);
});
afterEach(() => fs.rmSync(folder, { recursive: true }));

// The sitemap Ollama would serve for these models, each at its own date.
function sitemap(models) {
  const urls = Object.entries(models).map(
    ([name, { u }]) =>
      `<url><loc>https://ollama.com/library/${name}</loc><lastmod>${u}</lastmod></url>`,
  );
  return `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`;
}
const without = (models, gone) =>
  Object.fromEntries(Object.entries(models).filter(([name]) => !gone(name)));
const allMoved = (models) =>
  Object.fromEntries(
    Object.entries(models).map(([name, m]) => [name, { ...m, u: TODAY }]),
  );

// One model as the library page draws it.
const pageItem = (name, badge) =>
  `<li  class="x"><a href="/library/${name}"><span class="y">${badge}</span><span >1.5M</span> <span class="hidden sm:flex">&nbsp;Pulls</span></a></li>`;

// Sources that answer from the last good file, with one part of them broken by the test.
function run(broken = {}, options = {}) {
  const warnings = [];
  const inspect = async (name, tag) =>
    last.models[name].b.find((b) => b.tag === tag) ?? null;
  const tagsOf = (name) => {
    const { b = [], cloud } = last.models[name];
    return [...b.map((x) => x.tag), "gguf", ...(cloud ? ["cloud"] : [])];
  };
  return refreshFile(file, {
    sources: {
      sitemap: async () => sitemap(last.models),
      library: async () => HTML,
      tags: async (name) => JSON.stringify({ tags: tagsOf(name) }),
      inspect,
      ...broken,
    },
    curated: CURATED,
    today: TODAY,
    warn: (line) => warnings.push(line),
    ...options,
  }).then((result) => ({ ...result, warnings }));
}

describe("a refresh that looks damaged is refused, the last good file untouched", () => {
  const moved = () => ({ sitemap: async () => sitemap(allMoved(last.models)) });
  const inspecting = (change) => () => ({
    ...moved(),
    inspect: async (name, tag) => {
      const build = last.models[name].b.find((b) => b.tag === tag);
      return build ? change(build) : null;
    },
  });
  const names = () => Object.keys(last.models);
  it.each([
    ["the sitemap is a web page", () => ({ sitemap: async () => HTML })],
    [
      "the sitemap lists no models",
      () => ({ sitemap: async () => sitemap({}) }),
    ],
    [
      "the sitemap is cut in half",
      () => ({
        sitemap: async () =>
          sitemap(without(last.models, (n) => names().indexOf(n) % 2 === 0)),
      }),
    ],
    [
      "fifteen models vanish",
      () => ({
        sitemap: async () =>
          sitemap(without(last.models, (n) => names().indexOf(n) < 15)),
      }),
    ],
    [
      "a family everyone knows vanishes",
      () => ({
        sitemap: async () =>
          sitemap(without(last.models, (n) => n === "llama3.2")),
      }),
    ],
    [
      "the tags answer with a web page",
      () => ({ ...moved(), tags: async () => HTML }),
    ],
    [
      "every MLX build is gone",
      () => ({ ...moved(), inspect: async () => null }),
    ],
    ["a size reads zero", inspecting((b) => ({ ...b, d: 0 }))],
    [
      "the same digest has a new size",
      inspecting((b) => ({ ...b, d: b.d + 1 })),
    ],
    [
      "a field is renamed",
      inspecting(({ a, ...b }) => ({ ...b, architecture: a })),
    ],
  ])("when %s", async (_case, broken) => {
    await expect(run(broken())).rejects.toThrow();
    expect(fs.readFileSync(file, "utf8")).toBe(good);
    expect(fs.readdirSync(folder)).toEqual(["local-catalog.json"]);
  });

  it("when the library page redraws its badges", async () => {
    const page = Object.keys(last.models)
      .map((name) => pageItem(name, "<b>embedding</b>"))
      .join("");
    await expect(run({ library: async () => page })).rejects.toThrow(
      "badges vanished",
    );
    expect(fs.readFileSync(file, "utf8")).toBe(good);
  });

  it("when a model named in --only cannot be read", async () => {
    await expect(
      run({ tags: async () => HTML }, { only: ["qwen3.5"] }),
    ).rejects.toThrow("qwen3.5");
    expect(fs.readFileSync(file, "utf8")).toBe(good);
  });

  it("when a build the app offers is gone", async () => {
    await expect(
      run({}, { curated: [...CURATED, "qwen3.5:not-a-build"] }),
    ).rejects.toThrow("which the app offers, is gone");
    expect(fs.readFileSync(file, "utf8")).toBe(good);
  });
});

describe("a refresh that is fine is written", () => {
  it("with nothing moved, asks about no model and keeps every record", async () => {
    const tags = jest.fn();
    const { reread, warnings } = await run({ tags });
    expect(reread).toBe(0);
    expect(tags).not.toHaveBeenCalled();
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({
      ...last,
      generatedAt: TODAY,
    });
    expect(warnings).toHaveLength(1);
  });

  it("with a badge the library page no longer shows", async () => {
    const flagged = Object.keys(last.models).find((n) => last.models[n].n);
    const page = Object.entries(last.models)
      .map(([name, m]) =>
        pageItem(name, m.n && name !== flagged ? "embedding" : "tools"),
      )
      .join("");
    const { next } = await run({ library: async () => page });
    expect(next.models[flagged].p).toBe(1500000);
    expect(next.models[flagged].n).toBeUndefined();
  });

  it("with carried-over records byte for byte, badges included", async () => {
    await run();
    expect(fs.readFileSync(file, "utf8")).toBe(
      good.replace(/"generatedAt":"[^"]+"/, `"generatedAt":"${TODAY}"`),
    );
  });

  it("with a new model unreadable, said to be left out", async () => {
    const { warnings } = await run({
      sitemap: async () => sitemap({ ...last.models, "zz-new": { u: TODAY } }),
      tags: async () => HTML,
    });
    const { models } = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(models["zz-new"]).toBeUndefined();
    expect(warnings.join()).toContain("new model left out, zz-new");
  });

  it("with a new size for a build whose first record lacks its linear layers", async () => {
    const isIncomplete = (b) => b.h !== undefined && b.l === undefined;
    const [name] = Object.entries(last.models).find(([, m]) =>
      m.b?.some(isIncomplete),
    );
    const old = last.models[name].b.find(isIncomplete);
    await run({
      sitemap: async () => sitemap({ ...last.models, [name]: { u: TODAY } }),
      inspect: async (model, tag) => {
        const build = last.models[model].b.find((b) => b.tag === tag) ?? null;
        return tag === old.tag ? { ...build, d: old.d - 1, l: 1 } : build;
      },
    });
    const { models } = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(models[name].b).toContainEqual({ ...old, d: old.d - 1, l: 1 });
  });

  it("with a few models removed", async () => {
    const gone = Object.keys(last.models)
      .filter(
        (n) =>
          last.models[n].b?.length === 0 && n !== "llama3.2" && n !== "gemma3",
      )
      .slice(0, 5);
    await run({
      sitemap: async () =>
        sitemap(without(last.models, (n) => gone.includes(n))),
    });
    const { models } = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(Object.keys(models)).toHaveLength(
      Object.keys(last.models).length - 5,
    );
  });

  it("with one model unreadable, whose old record stays", async () => {
    const sites = { ...last.models, "qwen3.5": { u: TODAY } };
    const { warnings } = await run({
      sitemap: async () => sitemap(sites),
      tags: async () => HTML,
    });
    const { models } = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(models["qwen3.5"]).toEqual(last.models["qwen3.5"]);
    expect(warnings.join()).toContain("old record kept, qwen3.5");
  });
});

describe("the facts of one build", () => {
  const TENSOR = "application/vnd.ollama.image.tensor";
  const tensor = (name, size) => ({ mediaType: TENSOR, name, size });
  const UP = "model.layers.0.mlp.up_proj.weight";
  const LAYERS = [
    tensor("model.layers.0.input_layernorm.weight", 3),
    tensor(UP, 1000),
    tensor("model.layers.1.mlp.up_proj.weight", 1001),
    tensor("model.layers.1.mlp.down_proj.weight", 1000),
    tensor("model.embed_tokens.weight", 400),
    tensor("vision_tower.block.weight", 900),
  ];
  const quantized = (name, meta, extra = {}) => ({
    __metadata__: meta,
    [name]: { dtype: "U32", shape: [8, 64] },
    [`${name}.scale`]: { dtype: "BF16", shape: [8, 8] },
    ...extra,
  });
  const facts = (headers) =>
    buildFacts({
      tag: "1b",
      digest: "0123456789abcdef0123",
      layers: LAYERS,
      config: { model_type: "qwen3_5" },
      tokenizer: { chat_template: "{{ messages }}" },
      blob: { capabilities: ["completion"] },
      headers,
    });
  const plain = { [UP]: { dtype: "BF16", shape: [8, 64] } };

  it("count only the tensors the engine downloads", () => {
    expect(facts([plain])).toEqual({
      tag: "1b",
      h: "0123456789abcdef",
      d: 3404,
      e: 400,
      l: 3001,
      a: "qwen3_5",
      q: null,
      t: true,
      c: ["completion"],
    });
  });

  it("come from one tensor of every kind that can be quantized", () => {
    expect(sampleTensors(LAYERS).map((l) => l.name)).toEqual([
      UP,
      "model.layers.1.mlp.down_proj.weight",
      "model.embed_tokens.weight",
    ]);
  });

  it("call a build quantized as soon as one kind is", () => {
    const nvfp4 = quantized(UP, { quant_type: "nvfp4" });
    expect(facts([plain, nvfp4])).toMatchObject({
      q: ["nvfp4", null],
      gs: false,
    });
    const scaled = quantized(
      UP,
      { quant_type: "nvfp4" },
      { [`${UP}.global_scale`]: { dtype: "F32", shape: [] } },
    );
    expect(facts([nvfp4, scaled])).toMatchObject({ gs: true });
  });

  it("work out a group size the build leaves out, and tell a quantized embedding", () => {
    const head = quantized("model.embed_tokens.weight", { quant_type: "int4" });
    expect(facts([head])).toMatchObject({ q: ["int4", 64], hq: true });
    expect(facts([head, quantized(UP, {})]).q[0]).toBeNull();
    const vague = quantized(UP, { quant_type: "affine" });
    expect(facts([vague]).q).toEqual(["affine", null]);
  });
});

it("tells the GGUF the engine repacks from the ones it cannot read", () => {
  const gguf = { mediaType: "application/vnd.ollama.image.model", size: 1204 };
  expect(onlyGguf([gguf, { mediaType: "license" }])).toBe(gguf);
  expect(onlyGguf([gguf, gguf])).toBeUndefined();
  const facts = (start) =>
    ternaryFacts({ tag: "4b", digest: "0123456789abcdef01", gguf, start });
  // The key, the type of its value, the value: 4 is a 32-bit number, 7 a flag, 9 a list, here of 8, texts.
  const u32 = (...values) => Buffer.from(Uint32Array.from(values).buffer);
  const start = (...tied) =>
    Buffer.concat([
      Buffer.from("GGUF prism.hadamard.version"),
      u32(4, 1),
      ...tied,
      Buffer.from("qwen35.embedding_length"),
      u32(4, 128),
      Buffer.from("tokenizer.ggml.tokens"),
      u32(9, 8, 3, 0),
    ]);
  const tied = (flag) => [
    Buffer.from("prism.hadamard.tied_output"),
    u32(7),
    Buffer.from([flag]),
  ];
  expect(facts(Buffer.from("GGUF general.architecture"))).toBeNull();
  expect(facts(start(...tied(1)))).toMatchObject({
    d: 1204,
    l: 1204,
    a: "prism_hadamard_qwen35",
    q: ["affine", 128],
  });
  expect(facts(start(...tied(1)))).not.toHaveProperty("fl");
  // A head of its own leaves the input table on flash: 3 rows of 128 weights, 18 bytes for every 64.
  for (const untied of [start(), start(...tied(0))])
    expect(facts(untied)).toMatchObject({ d: 1204, fl: 108, l: 1096 });
  expect(() => facts(Buffer.from("GGUF prism.hadamard.version"))).toThrow(
    "sizes",
  );
});

it("takes pulls and what does not chat from the library page", () => {
  const page = pageItem("bge-m3", "embedding") + pageItem("llama3.2", "tools");
  expect(Object.fromEntries(parseLibraryPage(page))).toEqual({
    "bge-m3": { p: 1500000, n: true },
    "llama3.2": { p: 1500000 },
  });
});

it("refuses --only without names, which would read every model", () => {
  expect(onlyModels(["node", "script"])).toEqual([]);
  expect(onlyModels(["node", "script", "--only", "a,b"])).toEqual(["a", "b"]);
  expect(() => onlyModels(["node", "script", "--only"])).toThrow("--only");
  expect(() => onlyModels(["node", "script", "--only", ","])).toThrow("--only");
  expect(() => onlyModels(["node", "script", "--only=a"])).toThrow("--only");
});

it("goes by the same lists as the engine", () => {
  const listIn = (file, name) => {
    const source = fs.readFileSync(path.join(ROOT, file), "utf8");
    const list =
      new RegExp(`${name}(?:: [^=]*)? = (?:new Set\\()?\\[([^\\]]*)\\]`).exec(
        source,
      )?.[1] ?? "";
    return [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
  };
  const ENGINE = "modules/on-device-llm/ios";
  const SCRIPT = "scripts/local-catalog-sources.cjs";
  const skipped = listIn(
    `${ENGINE}/OllamaRegistry.swift`,
    "skippedTensorPrefixes",
  );
  const notLinear = listIn(`${ENGINE}/BodyQuantizer.swift`, "skippedFragments");
  const families = listIn(`${ENGINE}/ModelFamily.swift`, "families");
  expect(families).not.toHaveLength(0);
  expect(
    listIn("src/modules/models/constants.ts", "ENGINE_ARCHITECTURES"),
  ).toEqual(families);
  expect(skipped).not.toHaveLength(0);
  expect(notLinear).not.toHaveLength(0);
  expect(listIn(SCRIPT, "SKIPPED_PREFIXES")).toEqual(skipped);
  expect(listIn(SCRIPT, "NOT_LINEAR")).toEqual(notLinear);
  const templates = fs.readFileSync(
    path.join(ROOT, ENGINE, "ChatTemplates.swift"),
    "utf8",
  );
  const cases = /switch modelType \{([\s\S]*?)default:/.exec(templates)?.[1];
  const covered = [...(cases ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  expect(covered).not.toHaveLength(0);
  expect([...ENGINE_TEMPLATES].sort()).toEqual(covered.sort());
});

it("shrinks an installed model by the same ratios as the engine", () => {
  const source = fs.readFileSync(
    path.join(ROOT, "modules/on-device-llm/ios/InstallOptimizer.swift"),
    "utf8",
  );
  const number = (name) =>
    Number(new RegExp(`static let ${name} = (\\d+)`).exec(source)?.[1]);
  const [, groupBits, fullBits] =
    /\(Double\(bits\) \+ ([\d.]+) \/ Double\(groupSize\)\) \/ ([\d.]+)\)/.exec(
      source,
    ) ?? [];
  const ratio = (part) =>
    (number(`${part}Bits`) + Number(groupBits) / number(`${part}GroupSize`)) /
    Number(fullBits);
  expect(INSTALL_HEAD_RATIO).toBeCloseTo(ratio("head"), 10);
  expect(INSTALL_BODY_RATIO).toBeCloseTo(ratio("body"), 10);
});
