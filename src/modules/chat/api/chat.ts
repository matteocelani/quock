import { ChatEvent, DownloadEvent, ErrorEvent } from "@/gotypes";
import type { ApiClient } from "@/lib/api/client";
import { OLLAMA_ROUTES } from "@/lib/api/config";
import { CloudAPIError, NetworkError } from "@/lib/api/errors";
import { ollamaErrorFromText } from "@/lib/api/ollamaErrors";
import type { ThinkLevel } from "@/lib/db/chatModesRepository";
import { assertCloudAllowed } from "@/lib/ollama/cloudAccess";
import { isLocalModelName } from "@/lib/ollama/modelNames";
import { parseJsonlFromResponse } from "@/modules/chat/api/jsonl";
import type { ToolDefinition, WireToolCall } from "@/modules/chat/lib/tools";

// Mirrors the constant in `@/lib/api/client`; declared locally to avoid a circular import.
const HTTP_STATUS_FORBIDDEN = 403;

// Emitted when a chunk carries tool calls (the model wants to run a tool). The pipeline executes them and re-streams. Not a `@/gotypes` class since tool calling is client-orchestrated here, not part of the cloud event contract.
export interface ToolCallEvent {
  eventName: "tool_calls";
  toolCalls: WireToolCall[];
}
// Discriminated by `eventName`.
export type ChatEventUnion =
  | ChatEvent
  | DownloadEvent
  | ErrorEvent
  | ToolCallEvent;
// One turn in the conversation history sent to `/api/chat`. Mirrors the standard Ollama API request shape. `tool_calls` rides on an assistant turn that invoked tools; the `tool` role carries a tool result back with its `tool_name`.
export interface WireChatMessage {
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  // Base64-encoded image bytes (vision-capable models only).
  images?: string[];
  tool_calls?: WireToolCall[];
  tool_name?: string;
}

export interface SendMessageOptions {
  chatId: string;
  // Full conversation history — the caller pre-builds this from local SQLite. The new user turn must already be the last entry. The cloud is stateless about chats; we replay the history each turn.
  messages: WireChatMessage[];
  model: string;
  // Forwarded verbatim to the request body. `think: false` is the explicit opt-out (Ollama defaults thinking ON when omitted); `think: true` must only be set on thinking-capable models or the server 400s. On the Mac it may be one of the model's own levels.
  think?: ThinkLevel;
  // Tool schemas the model may call this turn (web search, memory). The pipeline runs the calls and re-streams.
  tools?: readonly ToolDefinition[];
  signal?: AbortSignal;
  // Longest silence between two lines; the default suits a server that holds its models loaded.
  deadlineMs?: number;
  // Has Ollama answer with an error instead of cutting the start of a chat that does not fit.
  shouldRefuseOverflow?: boolean;
  // The last two messages are a half answer and the ask to go on with it.
  isContinuation?: boolean;
  // Told how many earlier messages had to be left out; only the Mac's Ollama leaves any out.
  onShortened?: (droppedMessages: number) => void;
}

export async function* sendChatMessage(
  client: ApiClient,
  opts: SendMessageOptions,
): AsyncGenerator<ChatEventUnion> {
  // Asked for every request, not once a turn: on the Mac consent or the account can change between two tool rounds.
  if (!isLocalModelName(opts.model)) assertCloudAllowed();
  // Images already ride the turns they belong to (see toWireHistory): pinning them to the last user message hid every
  // picture from an earlier turn, since /api/chat replays the whole conversation and keeps no state of its own.
  const messages: WireChatMessage[] = opts.messages;

  // Forward `think` verbatim when specified — thinking-capable models treat a missing flag as ON, so the opt-out must be explicit.
  const body: {
    model: string;
    messages: WireChatMessage[];
    stream: true;
    think?: ThinkLevel;
    truncate?: false;
    tools?: readonly ToolDefinition[];
  } = {
    model: opts.model,
    messages,
    stream: true,
  };
  if (opts.think !== undefined) {
    body.think = opts.think;
  }
  if (opts.shouldRefuseOverflow === true) body.truncate = false;
  if (opts.tools !== undefined && opts.tools.length > 0) {
    body.tools = opts.tools;
  }
  // Standard Ollama API path. `ollama.com` exposes this directly for cloud inference; the chatId / persistence story is local-only on mobile.
  const response = await client.stream(
    OLLAMA_ROUTES.chat,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
    opts.signal,
  );
  let hasDone = false;
  for await (const raw of parseJsonlFromResponse<RawOllamaChunk>(response, opts.deadlineMs)) {
    // A plan's or a device's limit, told by a server whose sentences never reach the screen or the log.
    if (raw.error && client.backend === "ollama") throw ollamaErrorFromText(raw.error);
    if (raw.done === true) hasDone = true;
    for (const event of reviveOllamaChunk(raw)) {
      yield event;
    }
    if (hasDone) break;
  }
  // A clean socket close without the protocol sentinel is still a truncated response.
  if (!hasDone) {
    throw new NetworkError(new Error("Ollama stream ended before done"));
  }
}
// Standard Ollama `/api/chat` JSONL line. The interesting fields are `message.content` for streamed tokens, `message.thinking` for reasoning streams (when `think: true`), and `done`/`error` for stream control.
interface RawOllamaChunk {
  model?: string;
  created_at?: string;
  message?: {
    role?: string;
    content?: string;
    thinking?: string;
    tool_calls?: WireToolCall[];
  };
  done?: boolean;
  error?: string;
  // Final-chunk metadata (eval_count, total_duration, etc.) is ignored here; we don't surface inference metrics in the mobile UI yet.
  [k: string]: unknown;
}

// Heuristic match against the cloud's free-tier exhaustion / upgrade-required error strings so the turn lands with the `subscription` error code and its neutral inline badge (Quock surfaces no purchase path — App Store 3.1.1).
function isSubscriptionError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("subscription") ||
    lower.includes("upgrade") ||
    lower.includes("usage limit") ||
    lower.includes("free tier")
  );
}

// One JSONL chunk can carry several signals — the thinking→content transition chunk bundles the last reasoning
// delta with the first answer token. Returning only the first dropped that token, so we surface every signal.
function reviveOllamaChunk(raw: RawOllamaChunk): ChatEventUnion[] {
  if (raw.error) {
    if (isSubscriptionError(raw.error)) {
      // Throw mid-stream so `useSendMessage`'s catch writes the neutral `subscription` error state onto the row.
      throw new CloudAPIError(
        HTTP_STATUS_FORBIDDEN,
        "subscription_required",
        undefined,
        raw.error,
      );
    }
    return [new ErrorEvent({ eventName: "error", error: raw.error })];
  }
  const events: ChatEventUnion[] = [];
  // Thinking chunks arrive on the same JSONL stream as content tokens, in their own `message.thinking` field. The pipeline routes the "thinking" event into a separate buffer that lands in `messages.thinking` and renders as a collapsible block.
  const thinking = raw.message?.thinking;
  if (thinking && thinking.length > 0) {
    events.push(new ChatEvent({ eventName: "thinking", thinking }));
  }
  const content = raw.message?.content;
  if (content && content.length > 0) {
    // Map to the existing `chat` event so useSendMessage's switch keeps working without a broader refactor.
    events.push(new ChatEvent({ eventName: "chat", content }));
  }
  const toolCalls = raw.message?.tool_calls;
  if (toolCalls && toolCalls.length > 0) {
    events.push({ eventName: "tool_calls", toolCalls });
  }
  // `done: true` with empty fields is the EOS sentinel — no events; the caller stops before another read.
  return events;
}
