import { BYTES_PER_GB } from "@/lib/constants/magic-numbers";
import type { LoadedModel, OllamaModel } from "@/modules/models/api/ollamaModels";
import {
  capabilitiesLabel,
  downloadsLabel,
  footLabels,
  localModelLabel,
  memoryLabel,
  memoryTooltip,
  modelFacts,
  parametersLabel,
} from "@/modules/models/lib/macModelWords";
import { EMPTY_TALLY } from "@/modules/models/lib/pullTally";
import type { OllamaPull } from "@/modules/models/stores/ollamaPulls.store";

const NOW = 1_000_000;
const LOADED: LoadedModel = {
  model: "qwen3:4b",
  memoryBytes: 5.3 * BYTES_PER_GB,
  gpuShare: 1,
  contextLength: 40960,
  expiresAt: NOW + 3.5 * 60_000,
};
const MODEL: OllamaModel = {
  model: "gemma4:12b",
  bytes: 8.1 * BYTES_PER_GB,
  capabilities: ["completion", "tools"],
  digest: "sha256:6114515d63c1aaaa",
  modifiedAt: new Date(2026, 11, 18).getTime(),
  format: "gguf",
  family: "gemma4",
  parameterSize: "12.2B",
  quantization: "Q4_K_M",
  contextLength: null,
};

it("names a model as it was typed, and never makes two builds read the same", () => {
  expect(localModelLabel("llama3:latest")).toBe("llama3");
  expect(localModelLabel("gemma4:12b-mlx")).toBe("gemma4:12b-mlx");
});

it("rounds parameters, and shows what it cannot read as Ollama wrote it", () => {
  expect(["4.0B", "12.24B", "999.89M", "268.10M", "big", null].map(parametersLabel)).toEqual([
    "4.0B",
    "12.2B",
    "1.0B",
    "268M",
    "big",
    "",
  ]);
});

it("says how long a model stays in memory", () => {
  expect(memoryLabel(LOADED, NOW)).toBe("5.3 GB · 4 min left");
  expect(memoryLabel({ ...LOADED, expiresAt: NOW - 1 }, NOW)).toBe("5.3 GB · 1 min left");
  expect(memoryLabel({ ...LOADED, expiresAt: NOW + 2 * 3_600_000 }, NOW)).toBe("5.3 GB · 2 hr left");
  expect(memoryLabel({ ...LOADED, expiresAt: null }, NOW)).toBe("5.3 GB · Kept loaded");
});

it("says who computes", () => {
  expect(memoryTooltip(LOADED)).toBe("All on the GPU\nContext 40,960 tokens");
  expect(memoryTooltip({ ...LOADED, gpuShare: 0.62, contextLength: null })).toBe("62% GPU, 38% CPU");
});

it("adds up the foot bar", () => {
  expect(footLabels([MODEL], [])).toEqual({ disk: "1 model · 8.1 GB", memory: "" });
  expect(footLabels([MODEL, MODEL], [LOADED])).toEqual({ disk: "2 models · 16.2 GB", memory: "1 in memory · 5.3 GB" });
});

it("lists capabilities in one order", () => {
  expect(capabilitiesLabel(["thinking", "completion", "tools", "audio", "vision"])).toBe("Images, audio, tools, thinking");
  expect(capabilitiesLabel(["completion"])).toBe("");
});

it("lists what is known of a model and leaves out the rest", () => {
  expect(modelFacts(MODEL, undefined)).toEqual([
    { label: "Capabilities", value: "Tools" },
    { label: "Family", value: "gemma4" },
    { label: "Format", value: "GGUF" },
    { label: "Digest", value: "6114515d63c1" },
    { label: "Modified", value: "December 18, 2026" },
  ]);
  const details = {
    capabilities: ["vision"],
    contextLength: 262144,
    thinking: [],
    systemPrompt: null,
    servedContextLength: null,
    licenseName: "Apache 2.0",
  };
  expect(modelFacts(MODEL, details)).toEqual(
    expect.arrayContaining([
      { label: "Capabilities", value: "Images" },
      { label: "Context length", value: "262,144 tokens" },
      { label: "License", value: "Apache 2.0" },
    ]),
  );
});

describe("downloadsLabel", () => {
  const pull = (model: string, fraction: number | null, status: OllamaPull["status"] = "running"): OllamaPull =>
    ({ model, status, tally: { ...EMPTY_TALLY, fraction } }) as OllamaPull;

  it("names one download and counts more, with how far they are", () => {
    expect(downloadsLabel([pull("qwen3:14b", 0.66)])).toBe("Downloading qwen3:14b · 66%");
    expect(downloadsLabel([pull("qwen3:14b", 0.66), pull("gemma4:latest", 0.16)])).toBe("2 downloads · 41%");
    expect(downloadsLabel([pull("gemma4:latest", null, "starting")])).toBe("Downloading gemma4");
  });

  it("says nothing of one that stands still", () => {
    expect(downloadsLabel([])).toBeNull();
    expect(downloadsLabel([pull("qwen3:14b", 0.66, "failed")])).toBeNull();
    expect(downloadsLabel([pull("qwen3:14b", 0.66, "paused"), pull("a:1b", 0.2)])).toBe("Downloading a:1b · 20%");
  });
});
