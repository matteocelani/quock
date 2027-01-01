import {
  AuthRequiredError,
  CloudAPIError,
  ContextTooLongError,
  NetworkError,
  OllamaError,
} from "@/lib/api/errors";
import { pretendMac } from "@/lib/device/testMac";
import { ollamaClient } from "@/lib/ollama/client";
import { checkOllama } from "@/lib/ollama/connection";
import type { ChatEventUnion, WireChatMessage } from "@/modules/chat/api/chat";
import { webFetch, webSearch } from "@/modules/chat/api/webSearch";
import { requestChatTitle } from "@/modules/chat/api/chatTitle";
import {
  dropOldestTurns,
  replyErrorCode,
  sendOllamaChatMessage,
  withModelInstructions,
} from "@/modules/chat/lib/ollamaReply";
import { useOllamaRunsStore } from "@/modules/chat/stores/ollamaRuns.store";
import { useSettingsStore } from "@/lib/stores/settings.store";

jest.mock("@/lib/ollama/connection", () => ({ checkOllama: jest.fn(async () => {}) }));

const LOCAL = "qwen3:0.6b";
const CLOUD = "gpt-oss:20b-cloud";
// Captured from Ollama 0.40.25.
const TOO_LONG =
  '{"error":"request (54090 tokens) exceeds the available context size (40960 tokens), try increasing it"}';
const DONE = '{"model":"qwen3:0.6b","message":{"role":"assistant","content":""},"done":true,"done_reason":"stop"}\n';
const word = (content: string): string => `{"message":{"role":"assistant","content":"${content}"},"done":false}\n`;
const user = (content: string): WireChatMessage => ({ role: "user", content });
const assistant = (content: string): WireChatMessage => ({ role: "assistant", content });

interface Call {
  path: string;
  body: Record<string, unknown>;
}

let calls: Call[];
let loaded: string[];
let replies: (() => Response | Promise<Response>)[];

function lines(...text: string[]): () => Response {
  return () => new Response(text.join(""), { status: 200 });
}

function serve(): void {
  const answer = async (url: string, init?: RequestInit): Promise<Response> => {
    const path = new URL(url).pathname;
    calls.push({ path, body: init?.body === undefined ? {} : (JSON.parse(String(init.body)) as Record<string, unknown>) });
    if (path === "/api/ps") return Response.json({ models: loaded.map((name) => ({ name, model: name, size: 1 })) });
    const next = replies.shift();
    if (next === undefined) throw new Error("nothing scripted");
    return next();
  };
  (globalThis as { fetch: unknown }).fetch = jest.fn(answer);
}

async function collect(model: string, messages: WireChatMessage[], extra: object = {}): Promise<string> {
  let text = "";
  const events: AsyncGenerator<ChatEventUnion> = sendOllamaChatMessage(ollamaClient(), {
    chatId: "c1",
    model,
    messages,
    ...extra,
  });
  for await (const event of events) text += (event as { content?: string }).content ?? "";
  return text;
}

const chatBodies = (): Record<string, unknown>[] => calls.filter((c) => c.path === "/api/chat").map((c) => c.body);

describe("a reply from the Mac's Ollama", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = pretendMac();
    calls = [];
    loaded = [LOCAL];
    replies = [];
    serve();
    useSettingsStore.getState().acceptAiConsent();
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    restore();
    jest.restoreAllMocks();
  });

  it("asks a local model to refuse an overflow, and a cloud one exactly as before", async () => {
    replies = [lines(word("Hi"), DONE), lines(word("Hi"), DONE)];
    await collect(LOCAL, [user("hi")], { think: "high" });
    await collect(CLOUD, [user("hi")]);
    expect(chatBodies()).toEqual([
      { model: LOCAL, messages: [user("hi")], stream: true, think: "high", truncate: false },
      { model: CLOUD, messages: [user("hi")], stream: true },
    ]);
  });

  it("leaves out the oldest turns when the chat no longer fits, and says how many messages", async () => {
    replies = [() => new Response(TOO_LONG, { status: 400 }), lines(word("Ok"), DONE)];
    const onShortened = jest.fn();
    const chat = [
      { role: "system", content: "s" } as const,
      user("1"),
      assistant("a"),
      user("2"),
      assistant("b"),
      user("3"),
    ];
    expect(await collect(LOCAL, chat, { onShortened })).toBe("Ok");
    expect(chatBodies()[1]?.messages).toEqual([chat[0], user("2"), assistant("b"), user("3")]);
    expect(onShortened).toHaveBeenCalledWith(2);
  });

  it("says the message is too long once only the last question is left", async () => {
    replies = [() => new Response(TOO_LONG, { status: 400 })];
    await expect(collect(LOCAL, [user("a very long one")])).rejects.toBeInstanceOf(ContextTooLongError);
  });

  it("reads an error line in a stream that began with a 200, without passing its words on", async () => {
    replies = [lines(word("Par"), '{"error":"llama runner process has terminated: exit status 2"}\n')];
    const failure = await collect(LOCAL, [user("hi")]).catch((err: unknown) => err);
    expect(failure).toMatchObject({ reason: "runnerStopped" });
    expect((failure as Error).message).not.toContain("exit status");
  });

  it("maps a plan limit inside a stream to the usage limit", async () => {
    replies = [lines('{"error":"you have reached your weekly usage limit, upgrade: https://ollama.com/upgrade"}\n')];
    const failure = await collect(CLOUD, [user("hi")]).catch((err: unknown) => err);
    expect(failure).toBeInstanceOf(CloudAPIError);
    expect((failure as Error).message).not.toContain("http");
  });

  it("blames Ollama when a local reply ends without `done`, and the network for a cloud one", async () => {
    replies = [lines(word("Par")), lines(word("Par"))];
    await expect(collect(LOCAL, [user("hi")])).rejects.toMatchObject({ reason: "stopped" });
    expect(checkOllama).toHaveBeenCalled();
    await expect(collect(CLOUD, [user("hi")])).rejects.toBeInstanceOf(NetworkError);
  });

  it("marks a model that is not in memory as loading until its first word", async () => {
    loaded = [];
    let release = (): void => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    replies = [
      async () => {
        await gate;
        return lines(word("Hi"), DONE)();
      },
    ];
    const done = collect(LOCAL, [user("hi")]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(useOllamaRunsStore.getState().runs).toMatchObject([{ model: LOCAL, isLoading: true }]);
    release();
    await done;
    expect(useOllamaRunsStore.getState().runs).toEqual([]);
  });

  it("sends the web tools through Ollama, and nowhere without consent", async () => {
    replies = [() => Response.json({ results: [] }), () => Response.json({ title: "t", content: "c", links: null })];
    await webSearch(ollamaClient(), "rome");
    await webFetch(ollamaClient(), "https://example.com");
    expect(calls.map((c) => c.path)).toEqual(["/api/experimental/web_search", "/api/experimental/web_fetch"]);
    useSettingsStore.getState().revokeAiConsent();
    await expect(webSearch(ollamaClient(), "rome")).rejects.toMatchObject({ reason: "noConsent" });
    expect(calls).toHaveLength(2);
  });

  it("turns reasoning off for a title only where the model allows it", async () => {
    replies = [() => Response.json({ message: { content: "A" } }), () => Response.json({ message: { content: "B" } })];
    await requestChatTitle(ollamaClient(), LOCAL, [user("x")], true);
    await requestChatTitle(ollamaClient(), LOCAL, [user("x")]);
    expect(chatBodies().map((body) => body.think)).toEqual([false, undefined]);
  });
});

describe("consent withdrawn while a reply is being written", () => {
  it("stops the next cloud request and the title, but not a local model", async () => {
    const restore = pretendMac();
    calls = [];
    loaded = [LOCAL];
    replies = [lines(word("Ok"), DONE)];
    serve();
    useSettingsStore.getState().revokeAiConsent();
    await expect(collect(CLOUD, [user("hi")])).rejects.toMatchObject({ reason: "noConsent" });
    await expect(requestChatTitle(ollamaClient(), CLOUD, [user("x")])).rejects.toMatchObject({ reason: "noConsent" });
    expect(calls).toEqual([]);
    expect(await collect(LOCAL, [user("hi")])).toBe("Ok");
    restore();
  });
});

describe("dropOldestTurns", () => {
  it("keeps the question and the half answer a continuation goes on from", () => {
    const last = [user("2"), assistant("half"), user("go on")];
    expect(dropOldestTurns([user("1"), assistant("a"), ...last], true)).toEqual(last);
    expect(dropOldestTurns(last, true)).toBeNull();
  });

  it("keeps the tool results of the question being answered", () => {
    const last: WireChatMessage[] = [user("2"), assistant(""), { role: "tool", content: "r", tool_name: "web_search" }];
    expect(dropOldestTurns([user("1"), assistant("a"), ...last])).toEqual(last);
    expect(dropOldestTurns(last)).toBeNull();
  });
});

describe("withModelInstructions", () => {
  it("adds the model's own words only to a system message of ours, which would replace them", () => {
    const memory: WireChatMessage = { role: "system", content: "notes" };
    expect(withModelInstructions([memory, user("hi")], "Talk like a pirate")[0]?.content).toBe(
      "Talk like a pirate\n\nnotes",
    );
    expect(withModelInstructions([user("hi")], "Talk like a pirate")).toEqual([user("hi")]);
  });
});

describe("replyErrorCode", () => {
  it("tells a signed-out Ollama from the app's own sign-in", () => {
    expect(replyErrorCode(ollamaClient(), new AuthRequiredError())).toBe("signedOut");
    expect(replyErrorCode(ollamaClient(), new OllamaError("lowMemory"))).toBe("lowMemory");
  });
});
