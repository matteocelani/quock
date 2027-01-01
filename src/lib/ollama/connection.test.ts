import { ApiClient } from "@/lib/api/client";
import { pretendMac } from "@/lib/device/testMac";
import { ollamaClient } from "@/lib/ollama/client";
import { changeOllamaAddress, checkOllama, isVersionSupported } from "@/lib/ollama/connection";
import { OLLAMA_DEFAULT_ADDRESS } from "@/lib/ollama/constants";
import { resolveClient, resolveWebClient } from "@/lib/ollama/resolveClient";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useSettingsStore } from "@/lib/stores/settings.store";

type Answer = () => Promise<Response>;

const cloud = new ApiClient({ baseUrl: "https://ollama.com", getKeypair: () => null });
const ok = (body: unknown): Answer => async () => new Response(JSON.stringify(body), { status: 200 });
const silent: Answer = async () => {
  throw new TypeError("Network request failed");
};

let restore: () => void;
let answers: Record<string, Answer>;
let asked: { url: string; init?: RequestInit }[];

beforeEach(() => {
  restore = pretendMac();
  asked = [];
  answers = {
    "/api/version": ok({ version: "0.40.25" }),
    "/api/status": ok({ cloud: { disabled: false, source: "none" } }),
  };
  globalThis.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    asked.push({ url, init });
    return (answers[new URL(url).pathname] ?? silent)();
  }) as unknown as typeof fetch;
  useOllamaPrefsStore.setState({ address: OLLAMA_DEFAULT_ADDRESS, hasSeenOllama: false, cloudBackend: null, isCloudOff: false });
  useOllamaStore.getState().reset();
  useOllamaStore.setState({ isAppInstalled: null });
  useSettingsStore.getState().acceptAiConsent();
});
afterEach(() => restore());

describe("checkOllama", () => {
  it("finds a running Ollama and takes it when nothing else was chosen", async () => {
    await checkOllama();
    expect(useOllamaStore.getState()).toMatchObject({
      phase: "running",
      version: "0.40.25",
      needsAccountCheck: true,
    });
    expect(useOllamaPrefsStore.getState()).toMatchObject({ hasSeenOllama: true, cloudBackend: "ollama", isCloudOff: false });
  });

  it("never replaces a sign-in the person made in Quock", async () => {
    useOllamaPrefsStore.setState({ cloudBackend: "direct" });
    await checkOllama();
    expect(useOllamaPrefsStore.getState().cloudBackend).toBe("direct");
  });

  it("sends no signature and no Origin", async () => {
    await checkOllama();
    for (const { init } of asked) {
      const headers = new Headers(init?.headers);
      expect(headers.has("Authorization")).toBe(false);
      expect(headers.has("Origin")).toBe(false);
    }
  });

  it.each<[string, Answer, string]>([
    ["nothing answers", silent, "stopped"],
    ["the version is too old", ok({ version: "0.34.2" }), "tooOld"],
    ["Ollama refuses", async () => new Response(null, { status: 403 }), "refused"],
    ["another program holds the port", async () => new Response("<html>", { status: 200 }), "refused"],
  ])("tells when %s", async (_what, answer, phase) => {
    answers["/api/version"] = answer;
    await checkOllama();
    expect(useOllamaStore.getState().phase).toBe(phase);
    expect(useOllamaPrefsStore.getState().cloudBackend).toBeNull();
  });

  it("keeps the cloud closed when the switch cannot be read again", async () => {
    answers["/api/status"] = ok({ cloud: { disabled: true } });
    await checkOllama();
    answers["/api/status"] = silent;
    await checkOllama();
    expect(useOllamaPrefsStore.getState().isCloudOff).toBe(true);
  });

  it("keeps the switch after Ollama quits and after it is removed, until one answers with cloud on", async () => {
    answers["/api/status"] = ok({ cloud: { disabled: true } });
    await checkOllama();
    useOllamaPrefsStore.setState({ cloudBackend: "direct" });
    answers = {};
    await checkOllama();
    useOllamaStore.getState().setAppInstalled(true);
    expect(() => resolveClient(cloud, "a:cloud")).toThrow("cloudOff");
    useOllamaStore.getState().setAppInstalled(false);
    expect(() => resolveClient(cloud, "a:cloud")).toThrow("cloudOff");
    answers = { "/api/version": ok({ version: "0.40.25" }), "/api/status": ok({ cloud: { disabled: false } }) };
    await checkOllama();
    expect(resolveClient(cloud, "a:cloud")).toBe(cloud);
  });

  it("asks once for calls made together, and looks at a new address at once", async () => {
    await Promise.all([checkOllama(), checkOllama()]);
    expect(asked.filter((a) => a.url.endsWith("/api/version"))).toHaveLength(1);
    await changeOllamaAddress("http://127.0.0.1:9999");
    expect(asked.at(-1)?.url).toBe("http://127.0.0.1:9999/api/status");
  });

  it("does nothing off the Mac", async () => {
    restore();
    await checkOllama();
    expect(asked).toEqual([]);
  });

  it("looks again when any other request finds nothing there", async () => {
    await checkOllama();
    answers = {};
    await expect(ollamaClient().json("/api/tags")).rejects.toMatchObject({ reason: "stopped" });
    await checkOllama();
    expect(useOllamaStore.getState().phase).toBe("stopped");
  });
});

it("compares versions by number", () => {
  expect(["0.34.3", "0.35.0", "1.0.0", "0.100.0", "0.0.0", "nightly", "0.34.3-rc1"].map(isVersionSupported)).not.toContain(false);
  expect(["0.34.2", "0.9.9", "0.4.0"].map(isVersionSupported)).not.toContain(true);
});

describe("resolveClient", () => {
  it("keeps the cloud client off the Mac, whatever the name", () => {
    restore();
    useOllamaPrefsStore.setState({ cloudBackend: "ollama" });
    for (const name of ["glm-5.4", "glm-5.4:cloud", "qwen3:0.6b"]) expect(resolveClient(cloud, name)).toBe(cloud);
  });

  it("never sends a local model's chat to the cloud, even with Ollama absent", () => {
    for (const cloudBackend of [null, "direct", "ollama"] as const) {
      useOllamaPrefsStore.setState({ cloudBackend });
      expect(resolveClient(cloud, "gpt-oss:20b").backend).toBe("ollama");
    }
  });

  it("answers cloud models through the one chosen, and stays there when Ollama stops", () => {
    expect(resolveClient(cloud, "gpt-oss:20b-cloud")).toBe(cloud);
    useOllamaPrefsStore.setState({ cloudBackend: "ollama" });
    useOllamaStore.getState().applyProbe({ phase: "stopped" });
    expect(resolveClient(cloud, "gpt-oss:20b-cloud")).toBe(ollamaClient());
  });

  it("sends nothing to the cloud without consent, whoever would answer", () => {
    useSettingsStore.getState().revokeAiConsent();
    for (const cloudBackend of ["direct", "ollama"] as const) {
      useOllamaPrefsStore.setState({ cloudBackend });
      expect(() => resolveClient(cloud, "a:cloud")).toThrow("noConsent");
      expect(resolveClient(cloud, "a:7b").backend).toBe("ollama");
    }
  });

  it("stops at Ollama's own cloud switch and at an account that changed", () => {
    useOllamaPrefsStore.getState().setCloudOff(true);
    for (const cloudBackend of ["direct", "ollama"] as const) {
      useOllamaPrefsStore.setState({ cloudBackend });
      expect(() => resolveClient(cloud, "a:cloud")).toThrow("cloudOff");
    }
    useOllamaPrefsStore.getState().setCloudOff(false);
    useOllamaStore.getState().setAccount("differs");
    expect(() => resolveClient(cloud, "a:cloud")).toThrow("accountChanged");
    expect(resolveClient(cloud, "a:7b")).toBe(ollamaClient());
  });

  it("searches with the account that answers cloud models, also for a model on this Mac", () => {
    const local = resolveClient(cloud, "a:7b");
    useOllamaPrefsStore.setState({ cloudBackend: "ollama" });
    expect(resolveWebClient(cloud, local)).toBe(local);
    for (const cloudBackend of ["direct", null] as const) {
      useOllamaPrefsStore.setState({ cloudBackend });
      expect(resolveWebClient(cloud, local)).toBe(cloud);
    }
  });
});
