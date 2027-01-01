import { ApiClient } from "@/lib/api/client";
import {
  deleteModel,
  parseInstalledModels,
  parseLoadedModels,
  parseOllamaDetails,
  parseSuggestions,
  unloadModel,
} from "@/modules/models/api/ollamaModels";

// Captured from Ollama 0.40.25.
const QWEN = {
  name: "qwen3:0.6b",
  model: "qwen3:0.6b",
  modified_at: "2027-01-01T11:21:26.360984021+01:00",
  size: 522653767,
  digest: "7df6b6e09427a769808717c0a93cadc4ae99ed4eb8bf5ca557c90846becea435",
  details: {
    parent_model: "",
    format: "gguf",
    family: "qwen3",
    families: ["qwen3"],
    parameter_size: "751.63M",
    quantization_level: "Q4_K_M",
    context_length: 40960,
    embedding_length: 1024,
    runner: "ggml",
  },
  capabilities: ["completion", "tools", "thinking"],
};
const LOADED = {
  name: "qwen3:0.6b",
  model: "qwen3:0.6b",
  size: 5135841361,
  digest: QWEN.digest,
  expires_at: "2027-01-01T12:20:30.483436+01:00",
  size_vram: 5135841361,
  context_length: 40960,
  runner: "llamacpp",
};
const NOW = Date.parse("2027-01-01T11:15:30Z");

describe("the models of the Mac's Ollama", () => {
  it("reads an installed model", () => {
    expect(parseInstalledModels({ models: [QWEN] })).toEqual([
      {
        model: "qwen3:0.6b",
        bytes: 522653767,
        capabilities: ["completion", "tools", "thinking"],
        digest: QWEN.digest,
        modifiedAt: Date.parse("2027-01-01T10:21:26.360Z"),
        format: "gguf",
        family: "qwen3",
        parameterSize: "751.63M",
        quantization: "Q4_K_M",
        contextLength: 40960,
      },
    ]);
  });

  it("leaves out cloud stubs and models that cannot chat, newest first", () => {
    const older = { ...QWEN, name: "old:1b", modified_at: "2026-01-01T00:00:00Z" };
    const models = [
      older,
      QWEN,
      { ...QWEN, name: "gpt-oss:20b-cloud" },
      { ...QWEN, name: "renamed:latest", remote_host: "https://ollama.com:443" },
      { ...QWEN, name: "embedder:latest", capabilities: ["embedding"] },
      { name: "bare:latest" },
    ];
    expect(parseInstalledModels({ models }).map((m) => m.model)).toEqual(["qwen3:0.6b", "old:1b", "bare:latest"]);
    expect(parseInstalledModels({ models: null })).toEqual([]);
  });

  it("reads what is in memory, and tells a model kept for good", () => {
    const half = { ...LOADED, name: "big:70b", size_vram: LOADED.size / 2, expires_at: "2318-01-01T00:00:00Z" };
    expect(parseLoadedModels({ models: [LOADED, half] }, NOW)).toEqual([
      {
        model: "qwen3:0.6b",
        memoryBytes: 5135841361,
        gpuShare: 1,
        contextLength: 40960,
        expiresAt: Date.parse("2027-01-01T11:20:30.483Z"),
      },
      { model: "big:70b", memoryBytes: 5135841361, gpuShare: 0.5, contextLength: 40960, expiresAt: null },
    ]);
  });

  it("reads a local model's details and keeps no path of this Mac", () => {
    const details = parseOllamaDetails({
      license: "\n  Apache License\nVersion 2.0",
      modelfile: "FROM /Users/someone/.ollama/blobs/x",
      system: "You are a pirate.",
      thinking: { values: [false, true], default: true },
      model_info: { "qwen3.context_length": 40960 },
      serving_context_length: 32768,
      capabilities: ["completion", "tools", "thinking"],
    });
    expect(details).toEqual({
      capabilities: ["completion", "tools", "thinking"],
      contextLength: 40960,
      thinking: [false, true],
      systemPrompt: "You are a pirate.",
      servedContextLength: 32768,
      licenseName: "Apache License",
    });
  });

  it("reads a cloud model's details, and an answer that says nothing", () => {
    const cloud = parseOllamaDetails({
      thinking: { values: ["low", "medium", "high"], default: "medium" },
      model_info: { "general.architecture": "gptoss", "gptoss.context_length": 131072 },
      capabilities: ["completion", "tools", "thinking"],
    });
    expect(cloud).toMatchObject({ contextLength: 131072, thinking: ["low", "medium", "high"], systemPrompt: null });
    expect(parseOllamaDetails({})).toMatchObject({ capabilities: [], thinking: [], contextLength: null });
  });

  it("splits what Ollama recommends by where it runs", () => {
    const recommendations = [
      { model: "glm-5.3-flash:cloud", description: "Fast", context_length: 1048576, required_plan: "pro" },
      { model: "qwen3.5:4b", description: "Compact", vram_bytes: 6000000000 },
    ];
    expect(parseSuggestions({ recommendations })).toEqual({
      local: [{ model: "qwen3.5:4b", description: "Compact", memoryBytes: 6000000000 }],
      cloud: [{ name: "glm-5.3-flash:cloud", description: "Fast", contextLength: 1048576, requiredPlan: "pro" }],
    });
  });

  it("asks to unload and to delete in the words Ollama takes", async () => {
    const mock = jest.fn(async () => Response.json({ done: true, done_reason: "unload" }));
    globalThis.fetch = mock as unknown as typeof fetch;
    const client = new ApiClient({ baseUrl: "http://127.0.0.1:11434", getKeypair: () => null, backend: "ollama" });
    await unloadModel(client, "a:1b");
    await deleteModel(client, "a:1b");
    const calls = mock.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([url, init]) => [url.slice(22), init.method, JSON.parse(String(init.body))])).toEqual([
      ["/api/chat", "POST", { model: "a:1b", messages: [], keep_alive: 0, stream: false }],
      ["/api/delete", "DELETE", { model: "a:1b" }],
    ]);
    expect(new Headers(calls[1]?.[1].headers).get("Content-Type")).toBe("application/json");
  });
});
