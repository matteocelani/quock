import { ON_DEVICE_CATALOG_APPLE } from "@/lib/onDevice/catalog";
import {
  bundledLibrary,
  installedBytes,
  liveLibrary,
  loadedBytes,
  loadLocalCatalog,
  searchLibrary,
  type LibraryModel,
  type LocalBuild,
  type LocalCatalogModels,
  type UnavailableReason,
} from "@/modules/models/lib/localLibrary";

const GB = 1e9;
const BUDGET = 3 * GB;

function build(tag: string, over: Partial<LocalBuild> = {}): LocalBuild {
  return {
    tag,
    h: "0123456789abcdef",
    d: GB,
    l: 1,
    a: "qwen3_5",
    q: null,
    t: true,
    c: ["completion"],
    ...over,
  };
}
function catalog(
  models: Record<string, readonly LocalBuild[] | undefined>,
): LocalCatalogModels {
  return Object.fromEntries(
    Object.entries(models).map(([name, b]) => [
      name,
      { u: "2026-01-01", ...(b ? { b } : { cloud: true }) },
    ]),
  );
}
function reasonOf(
  builds: readonly LocalBuild[],
  budget: number | null = BUDGET,
): UnavailableReason | null | undefined {
  return bundledLibrary(catalog({ m: builds }), [], budget)[0]?.reason;
}

describe("why a model cannot be downloaded", () => {
  it("has no build for the device", () => expect(reasonOf([])).toBe("noBuild"));

  it("does not chat", () =>
    expect(reasonOf([build("1b", { c: ["embedding"] })])).toBe("notChat"));

  it.each([
    ["an architecture the engine does not know", { a: "llama" }],
    [
      "a quantization it cannot read",
      { q: ["int4", null] as const, gs: false },
    ],
    ["a quantization nobody proved", { q: undefined }],
    ["no chat template", { t: undefined }],
    ["nothing but that nobody tried it", {}],
  ])("is not supported yet: %s", (_why, over) => {
    expect(reasonOf([build("1b", over)])).toBe("unsupported");
  });

  it("is too big only when size is all that is in the way", () => {
    const huge = { d: 40 * GB };
    expect(reasonOf([build("30b", huge)])).toBe("tooBig");
    expect(reasonOf([build("30b", { ...huge, a: "llama" })])).toBe(
      "unsupported",
    );
    expect(reasonOf([build("30b", huge), build("1b", { t: undefined })])).toBe(
      "unsupported",
    );
  });

  it("is never too big on a guess", () => {
    const huge = { d: 40 * GB };
    expect(reasonOf([build("30b", huge)], null)).toBe("unsupported");
    // Nobody opened it, or nobody proved that its weights can be read.
    expect(reasonOf([build("30b", { ...huge, h: undefined })])).toBe(
      "unsupported",
    );
    expect(reasonOf([build("30b", { ...huge, q: undefined })])).toBe(
      "unsupported",
    );
    const nvfp4 = { ...huge, q: ["nvfp4", null] as const };
    expect(reasonOf([build("30b", nvfp4)])).toBe("unsupported");
    expect(reasonOf([build("30b", { ...nvfp4, gs: false })])).toBe("tooBig");
    expect(reasonOf([build("30b", { ...nvfp4, gs: true })])).toBe(
      "unsupported",
    );
  });

  it("without its linear layers, is as small as the engine could make it", () => {
    expect(reasonOf([build("9b", { d: 8 * GB, l: undefined })])).toBe("tooBig");
    expect(reasonOf([build("9b", { d: 7 * GB, l: undefined })])).toBe(
      "unsupported",
    );
  });

  it("has no build and would not chat with one", () => {
    const models = { embed: { u: "2026-01-01", n: true, b: [] } };
    expect(bundledLibrary(models, [], BUDGET)[0]?.reason).toBe("notChat");
  });
});

it("estimates the installed bytes as the engine does", () => {
  const parts = { d: 1600, fl: 200, e: 160, l: 640 };
  expect(loadedBytes(build("1b", parts))).toBe(
    1600 - 200 - 160 - 640 + 82.5 + 260,
  );
  // A quantized body is left as it came.
  expect(loadedBytes(build("1b", { ...parts, q: ["mxfp8", 32] }))).toBe(
    1600 - 200 - 160 + 82.5,
  );
  expect(
    loadedBytes(build("1b", { ...parts, q: ["mxfp8", 32], hq: true })),
  ).toBe(1600 - 200);
});

describe("the size once installed", () => {
  const models = loadLocalCatalog();
  // In GB. A Gemma keeps its per-layer table on flash as it came, so it shrinks far less.
  it.each([
    ["gemma4:e2b-mlx-bf16", 9.3, 6.6],
    ["gemma4:e4b-mlx-bf16", 15.0, 9.6],
    ["qwen3.5:0.8b-mlx-bf16", 1.5, 0.7],
    ["qwen3.5:2b-mlx-bf16", 3.8, 1.6],
  ])("matches the real install of %s", (model, download, installed) => {
    const bytes = installedBytes(models, model, download * GB) ?? 0;
    expect(Math.abs(bytes / GB - installed)).toBeLessThan(0.1);
  });

  it("is never more than the download for any model Quock offers", () => {
    for (const model of ON_DEVICE_CATALOG_APPLE)
      expect(installedBytes(models, model, GB)).toBeLessThanOrEqual(GB);
  });

  it("is not guessed for a build with no facts", () => {
    expect(installedBytes(models, "nobody:1b", GB)).toBeNull();
    const bare = catalog({ m: [build("1b", { l: undefined })] });
    expect(installedBytes(bare, "m:1b", GB)).toBeNull();
  });
});

describe("the models Quock offers", () => {
  const models = catalog({
    small: [build("1b"), build("9b", { d: 40 * GB })],
    large: [build("30b", { d: 40 * GB })],
    other: [build("1b")],
    cloudy: undefined,
  });
  const curated = ["small:1b", "small:9b", "large:30b"];

  it("come first, a size too big for the device marked as such", () => {
    const [first, second, ...rest] = bundledLibrary(models, curated, BUDGET);
    expect(first).toMatchObject({
      family: "small",
      reason: null,
      sizes: [
        { label: "1b", isFit: true },
        { label: "9b", isFit: false },
      ],
    });
    expect(second).toEqual({ family: "large", reason: "tooBig", sizes: [] });
    expect(rest).toEqual([
      { family: "other", reason: "unsupported", sizes: [] },
    ]);
  });

  it("all stay on offer when the engine cannot say what it holds", () => {
    const offered = bundledLibrary(models, curated, null).filter(
      (m) => m.reason === null,
    );
    expect(offered.flatMap((m) => m.sizes.map((s) => s.isFit))).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("leaves cloud-only models out", () => {
    expect(
      bundledLibrary(models, curated, BUDGET).some(
        (m) => m.family === "cloudy",
      ),
    ).toBe(false);
  });
});

describe("searching and filtering", () => {
  const LIBRARY: LibraryModel[] = [
    {
      family: "qwen3.5",
      reason: null,
      sizes: [
        {
          model: "qwen3.5:2b-mlx-bf16",
          label: "2b",
          bytes: 4 * GB,
          isFit: true,
        },
        {
          model: "qwen3.5:4b-mlx-bf16",
          label: "4b",
          bytes: 9 * GB,
          isFit: false,
        },
      ],
    },
    { family: "llama3.2", reason: "noBuild", sizes: [] },
    { family: "qwen3", reason: "noBuild", sizes: [] },
  ];

  it("shows what can be downloaded with the filter on, naming the sizes left out", () => {
    const { cards, unavailable } = searchLibrary(LIBRARY, "", true);
    expect(cards).toMatchObject([
      { family: "qwen3.5", sizes: [{ label: "2b" }], hidden: ["4b"] },
    ]);
    expect(unavailable).toEqual([]);
  });

  it("shows everything with the filter off", () => {
    const { cards, unavailable } = searchLibrary(LIBRARY, "", false);
    expect(cards).toMatchObject([
      { sizes: [{ label: "2b" }, { label: "4b" }], hidden: [] },
    ]);
    expect(unavailable.map((m) => m.family)).toEqual(["llama3.2", "qwen3"]);
  });

  it.each([true, false])(
    "searches every model whatever the filter (on: %s)",
    (isFitsOnly) => {
      expect(searchLibrary(LIBRARY, " Llama3.2 ", isFitsOnly)).toEqual({
        cards: [],
        unavailable: [{ family: "llama3.2", reason: "noBuild" }],
      });
      const qwen = searchLibrary(LIBRARY, "qwen", isFitsOnly);
      expect(qwen.cards[0]?.sizes).toHaveLength(2);
      expect(qwen.unavailable.map((m) => m.family)).toEqual(["qwen3"]);
    },
  );

  it("finds models by their maker, whose name heads the card", () => {
    const { cards, unavailable } = searchLibrary(LIBRARY, "meta", true);
    expect(cards).toEqual([]);
    expect(unavailable.map((m) => m.family)).toEqual(["llama3.2"]);
    const qwen = searchLibrary(LIBRARY, "Qwen", true);
    expect(qwen.cards[0]?.sizes).toHaveLength(2);
  });

  it("finds one size by its tag, and a model by a tag Quock does not offer", () => {
    expect(
      searchLibrary(LIBRARY, "qwen3.5:4b", true).cards[0]?.sizes.map(
        (s) => s.label,
      ),
    ).toEqual(["4b"]);
    expect(
      searchLibrary(LIBRARY, "llama3.2:1b", true).unavailable,
    ).toHaveLength(1);
    expect(searchLibrary(LIBRARY, "nothing", true)).toEqual({
      cards: [],
      unavailable: [],
    });
  });
});

it("Android's live list keeps its families, with the curated sizes the phone cannot hold", () => {
  const entries = [{ model: "qwen3.5:0.8b", bytes: GB, capabilities: [] }];
  expect(
    liveLibrary(entries, ["qwen3.5:0.8b", "qwen3.5:2b", "gemma4:e2b"]),
  ).toEqual([
    {
      family: "qwen3.5",
      reason: null,
      sizes: [
        { model: "qwen3.5:0.8b", label: "0.8b", bytes: GB, isFit: true },
        { model: "qwen3.5:2b", label: "2b", bytes: null, isFit: false },
      ],
    },
  ]);
});

it("never says a size is hidden for being too big when Android could not check it", () => {
  const live = liveLibrary(
    [{ model: "qwen3.5:0.8b", bytes: GB, capabilities: [] }],
    ["qwen3.5:0.8b", "qwen3.5:2b"],
  );
  expect(searchLibrary(live, "", true).cards).toMatchObject([
    { sizes: [{ label: "0.8b" }], hidden: [] },
  ]);
  // With the filter off it is still listed, as a chip that cannot be tapped.
  expect(searchLibrary(live, "", false).cards).toMatchObject([
    { sizes: [{ label: "0.8b" }, { label: "2b", isFit: false }], hidden: [] },
  ]);
});

describe("the bundled file", () => {
  const models = loadLocalCatalog();

  it("knows every build the app offers", () => {
    for (const name of ON_DEVICE_CATALOG_APPLE) {
      const [family = "", tag] = name.split(":");
      expect(models[family]?.b?.map((b) => b.tag)).toContain(tag);
    }
  });

  it("gives every other local model a reason", () => {
    const library = bundledLibrary(models, ON_DEVICE_CATALOG_APPLE, BUDGET);
    expect(
      library
        .filter((m) => m.reason === null)
        .map((m) => m.family)
        .sort(),
    ).toEqual(["bonsai-2", "gemma4", "lfm3", "nemotron-3.5-bolt", "qwen3.5"]);
    expect(library.find((m) => m.family === "llama3.2")?.reason).toBe(
      "noBuild",
    );
    expect(library.find((m) => m.family === "mxbai-embed-large")?.reason).toBe(
      "notChat",
    );
    expect(library.length).toBeGreaterThan(200);
  });
});
