import { pretendMac } from "@/lib/device/testMac";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { cancelOllamaPull, pauseOllamaPull, startOllamaPull } from "@/modules/models/lib/ollamaPulls";
import { readUnfinishedPulls, statusAtLaunch } from "@/modules/models/lib/unfinishedPulls";
import { useOllamaPullsStore } from "@/modules/models/stores/ollamaPulls.store";

const MODEL = "tiny:1b";
const HALF = { status: "pulling a", digest: "sha256:a", total: 100_000_000, completed: 50_000_000 };

interface Pull {
  send: (line: object) => void;
  end: () => void;
  signal: AbortSignal;
  model: string;
}

let restore: () => void;
let pulls: Pull[];
let isRunning: boolean;

const pull = (): ReturnType<ReturnType<typeof useOllamaPullsStore.getState>["pulls"]["get"]> =>
  useOllamaPullsStore.getState().pulls.get(MODEL);
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  restore = pretendMac();
  pulls = [];
  isRunning = true;
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  useOllamaPullsStore.setState({ pulls: new Map(), ready: null, failedModel: null });
  useOllamaStore.getState().reset();
  globalThis.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    if (!isRunning) throw new TypeError("refused");
    if (url.endsWith("/api/version")) return Response.json({ version: "0.40.25" });
    if (!url.endsWith("/api/pull")) return Response.json({});
    const body = new ReadableStream<Uint8Array>({
      start(controller): void {
        const encoder = new TextEncoder();
        const signal = init?.signal as AbortSignal;
        signal.addEventListener("abort", () => controller.error(new Error("aborted")));
        pulls.push({
          send: (line) => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`)),
          end: () => controller.close(),
          signal,
          model: (JSON.parse(String(init?.body)) as { model: string }).model,
        });
      },
    });
    return new Response(body, { status: 200 });
  }) as unknown as typeof fetch;
});
afterEach(() => {
  cancelOllamaPull(MODEL);
  restore();
  jest.restoreAllMocks();
});

describe("downloads through Ollama", () => {
  it("is done only on Ollama's own word, and then leaves nothing behind", async () => {
    const done = startOllamaPull("tiny:1b");
    await settle();
    expect(await startOllamaPull(MODEL)).toBe(false);
    pulls[0]?.send(HALF);
    await settle();
    expect(pull()).toMatchObject({ status: "running", tally: { completed: 50_000_000, fraction: 0.5 } });
    expect(readUnfinishedPulls().map((p) => p.model)).toEqual([MODEL]);
    pulls[0]?.send({ status: "success" });
    await expect(done).resolves.toBe(true);
    expect(useOllamaPullsStore.getState()).toMatchObject({ ready: null, failedModel: null });
    expect(pull()).toBeUndefined();
    expect(readUnfinishedPulls()).toEqual([]);
  });

  it("stays in the list until the installed models were read again", async () => {
    let hasRead: () => void = () => undefined;
    const done = startOllamaPull(MODEL, () => new Promise<void>((resolve) => (hasRead = resolve)));
    await settle();
    pulls[0]?.send(HALF);
    pulls[0]?.send({ status: "success" });
    await settle();
    expect(pull()).toBeDefined();
    hasRead();
    await expect(done).resolves.toBe(true);
    expect(pull()).toBeUndefined();
  });

  it("takes a name in any case for the same download", async () => {
    const first = startOllamaPull(MODEL);
    await settle();
    expect(await startOllamaPull("Tiny:1B")).toBe(false);
    expect(useOllamaPullsStore.getState().pulls.size).toBe(1);
    cancelOllamaPull(MODEL);
    await first;
  });

  it("pauses by closing the request, and resumes with the same one", async () => {
    const first = startOllamaPull(MODEL);
    await settle();
    pulls[0]?.send(HALF);
    await settle();
    pauseOllamaPull(MODEL);
    await expect(first).resolves.toBe(false);
    expect(pulls[0]?.signal.aborted).toBe(true);
    expect(pull()).toMatchObject({ status: "paused", tally: { completed: 50_000_000 } });
    expect(readUnfinishedPulls()).toMatchObject([{ model: MODEL, completed: 50_000_000, total: 100_000_000, failure: null }]);
    const second = startOllamaPull(MODEL);
    await settle();
    expect(pulls[1]?.model).toBe(MODEL);
    expect(pull()).toMatchObject({ status: "starting", tally: { completed: 50_000_000, fraction: 0.5 } });
    pulls[1]?.send({ status: "success" });
    await expect(second).resolves.toBe(true);
  });

  it("tells a paused one from one that closing Quock stopped", async () => {
    const atNextLaunch = (): string[] => readUnfinishedPulls().map(statusAtLaunch);
    const first = startOllamaPull(MODEL);
    await settle();
    pulls[0]?.send(HALF);
    await settle();
    expect(atNextLaunch()).toEqual(["stoppedByQuit"]);
    pauseOllamaPull(MODEL);
    await first;
    expect(atNextLaunch()).toEqual(["paused"]);
  });

  it("forgets a cancelled one", async () => {
    const first = startOllamaPull(MODEL);
    await settle();
    cancelOllamaPull(MODEL);
    await expect(first).resolves.toBe(false);
    expect(pull()).toBeUndefined();
    expect(readUnfinishedPulls()).toEqual([]);
  });

  it("says why it stopped, which a broken stream alone does not", async () => {
    const attempt = async (act: () => void): Promise<void> => {
      const done = startOllamaPull(MODEL);
      await settle();
      act();
      await expect(done).resolves.toBe(false);
    };
    await attempt(() => pulls.at(-1)?.send({ error: "model requires ollama version 0.41.0 or newer (current version is v0.40.25)" }));
    expect(pull()).toMatchObject({ status: "failed", failure: "needsNewerOllama", neededVersion: "0.41.0" });
    await attempt(() => pulls.at(-1)?.end());
    expect(pull()).toMatchObject({ status: "failed", failure: "connectionLost" });
    await attempt(() => {
      isRunning = false;
      pulls.at(-1)?.end();
    });
    expect(pull()).toMatchObject({ status: "failed", failure: "ollamaStopped" });
  });
});
