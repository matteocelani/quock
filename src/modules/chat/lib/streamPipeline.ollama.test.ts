import { QueryClient } from "@tanstack/react-query";
import type { MessageRepository } from "@/lib/db/messageRepository";
import { isSaidOnReply } from "@/lib/api/errors";
import { pretendMac } from "@/lib/device/testMac";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { ollamaClient } from "@/lib/ollama/client";
import { asChatId, asMessageId } from "@/lib/types/ids";
import { runStream, type RunStreamContext } from "@/modules/chat/lib/streamPipeline";

jest.mock("@/lib/ollama/connection", () => ({ checkOllama: jest.fn(async () => {}) }));
jest.mock("@/modules/chat/lib/backgroundAssertion", () => ({
  holdBackgroundAssertion: jest.fn(),
  releaseBackgroundAssertion: jest.fn(),
}));

const LOCAL = "qwen3:0.6b";
const PARTIAL = '{"message":{"role":"assistant","content":"Half an answer"},"done":false}\n';

// How a reply from the Mac's Ollama ends when something goes wrong: the last status written is what the person sees.
describe("runStream with the Mac's Ollama", () => {
  let restore: () => void;
  const update = jest.fn(async (_id: unknown, _fields: Record<string, unknown>) => {});
  const setRunDetail = jest.fn(async () => {});
  const clear = jest.fn(async () => {});

  function answer(body: string, status = 200): void {
    (globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string) =>
      url.endsWith("/api/ps") ? Response.json({ models: [] }) : new Response(body, { status }),
    );
  }

  function run(queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })): Promise<void> {
    const ctx: RunStreamContext = {
      client: ollamaClient(),
      chatId: asChatId("c1"),
      messages: { update } as unknown as MessageRepository,
      queryClient,
      extras: {
        clear,
        addSources: jest.fn(async () => {}),
        addMemoryChange: jest.fn(async () => {}),
        setErrorResetAt: jest.fn(async () => {}),
        setStepStarts: jest.fn(async () => {}),
        setRunDetail,
      },
      controller: new AbortController(),
      endStream: jest.fn(),
      setToolActivity: jest.fn(),
      setReasoning: jest.fn(),
      joinEngine: jest.fn(),
      leaveEngine: jest.fn(),
    };
    return runStream(ctx, LOCAL, asMessageId(1), [{ role: "user", content: "hi" }], undefined, undefined);
  }

  beforeEach(() => {
    restore = pretendMac();
    jest.clearAllMocks();
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    restore();
    jest.restoreAllMocks();
  });

  it("keeps what was written when Ollama goes away, ready for Continue", async () => {
    answer(PARTIAL);
    await run();
    expect(update.mock.lastCall?.[1]).toMatchObject({
      status: "interrupted",
      errorCode: "ollamaStopped",
      content: "Half an answer",
    });
  });

  it("fails when Ollama goes away before the first word", async () => {
    answer("");
    const failure: unknown = await run().catch((err: unknown) => err);
    expect(failure).toMatchObject({ reason: "stopped" });
    expect(isSaidOnReply(failure)).toBe(true);
    expect(update.mock.lastCall?.[1]).toMatchObject({ status: "error", errorCode: "ollamaStopped" });
  });

  it("keeps the memory figures of a model that does not fit", async () => {
    answer('{"error":"model requires more system memory (12.0 GiB) than is available: needs 12.0 GiB, only 4.0 GiB"}', 500);
    await expect(run()).rejects.toMatchObject({ reason: "lowMemory" });
    expect(update.mock.lastCall?.[1]).toMatchObject({ status: "error", errorCode: "lowMemory" });
    expect(setRunDetail).toHaveBeenCalledWith(asMessageId(1), expect.objectContaining({ availableBytes: 4 * 1024 ** 3 }));
  });

  it("stores why a reply was refused only after the last run's extras are gone", async () => {
    let finishClear: () => void = () => undefined;
    clear.mockImplementationOnce(() => new Promise<void>((resolve) => (finishClear = resolve)));
    answer('{"error":"model requires more system memory (9.5 GiB) than is available (4.2 GiB)"}', 500);
    await expect(run()).rejects.toMatchObject({ reason: "lowMemory" });
    expect(setRunDetail).not.toHaveBeenCalled();
    finishClear();
    await new Promise((resolve) => setImmediate(resolve));
    expect(setRunDetail).toHaveBeenCalledTimes(1);
  });

  it("has the thread read the extras again only once they are written", async () => {
    let finishWrite: () => void = () => undefined;
    setRunDetail.mockImplementationOnce(() => new Promise<void>((resolve) => (finishWrite = resolve)));
    const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");
    const refresh = { queryKey: queryKeys.messageExtras(asChatId("c1")) };
    answer('{"error":"model requires more system memory (9.5 GiB) than is available (4.2 GiB)"}', 500);
    await expect(run(queryClient)).rejects.toMatchObject({ reason: "lowMemory" });
    await new Promise((resolve) => setImmediate(resolve));
    expect(setRunDetail).toHaveBeenCalledTimes(1);
    expect(invalidate).not.toHaveBeenCalledWith(refresh);
    finishWrite();
    await new Promise((resolve) => setImmediate(resolve));
    expect(invalidate).toHaveBeenCalledWith(refresh);
  });
});
