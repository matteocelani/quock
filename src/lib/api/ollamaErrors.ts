// What the Mac's Ollama says when it fails, as typed errors. Its own sentence may hold a link to a plan page, so it
// travels only as `cause`, for the log, and never as a message.

import {
  AuthRequiredError,
  CloudAPIError,
  ContextTooLongError,
  OllamaError,
  type OllamaFailureReason,
} from "@/lib/api/errors";

const HTTP_PAYMENT = 402;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY = 429;
const HTTP_BAD_GATEWAY = 502;
const HTTP_OK = 200;

const USAGE_LIMIT = /usage limit|subscription|upgrade|quota|out of credits|insufficient (?:credits|balance)/i;
const RATE_LIMIT = /rate limit|too many (?:concurrent )?requests/i;
const TOO_LONG =
  /longer than the (?:model'?s? )?context|maximum context length|exceeds the (?:available )?context|context (?:length|window) exceeded|prompt (?:is )?too long|input (?:length )?exceeds/i;
const LOW_MEMORY = /out[ -]of[ -]memory|insufficient memory|more system memory|failed to allocate|requires .{1,20}B but only/i;
const MEMORY_NUMBERS = /([\d.]+)\s*([KMGT]?i?B)\b.*?only\s+([\d.]+)\s*([KMGT]?i?B)\b/i;
const NEWER_OLLAMA = /requires (?:a newer version|ollama version\s+v?(\d+(?:\.\d+)+)|ollama\s+v?(\d+(?:\.\d+)+))/i;
const UNIT_POWER: Readonly<Record<string, number>> = { K: 1, M: 2, G: 3, T: 4 };
const BINARY_STEP = 1024;
const DECIMAL_STEP = 1000;

// First match wins: a pull error also says "file does not exist", and an old file also says "load".
const REASONS: readonly (readonly [RegExp, OllamaFailureReason])[] = [
  [/cloud is disabled/i, "cloudOff"],
  [/server busy|maximum pending requests/i, "busy"],
  [/account unavailable/i, "accountUnavailable"],
  [/no space left|disk (?:is )?full|not enough (?:disk )?space|disk quota exceeded/i, "diskFull"],
  [/requires MLX|MLX runtime is not available/i, "needsMlx"],
  [/incompatible with your version of ollama|try updating it by running/i, "modelOutdated"],
  [/runner (?:process )?has (?:unexpectedly )?(?:stopped|terminated)|runner.*no longer running|runner process.*terminated/i, "runnerStopped"],
  [/manifest: file does not exist|model .*not found|no such model/i, "modelMissing"],
  [/max retries exceeded|no such host|dial tcp|connection (?:reset|refused)|i\/o timeout|network is unreachable|TLS handshake|unexpected EOF/i, "connectionLost"],
];

interface FailureBody {
  text: string;
  signinUrl?: string;
}

// A proxied answer may carry JSON under `text/plain`, and an unknown route answers in plain text.
function readFailure(raw: string): FailureBody {
  try {
    const body = JSON.parse(raw) as { error?: unknown; message?: unknown; signin_url?: unknown } | null;
    const error = body?.error;
    const nested = typeof error === "object" && error !== null ? (error as { message?: unknown }).message : error;
    const text = nested ?? body?.message;
    return {
      text: typeof text === "string" ? text : "",
      signinUrl: typeof body?.signin_url === "string" ? body.signin_url : undefined,
    };
  } catch {
    return { text: raw };
  }
}

function toBytes(amount: string | undefined, unit: string | undefined): number | undefined {
  if (amount === undefined || unit === undefined) return undefined;
  const step = /i/i.test(unit) ? BINARY_STEP : DECIMAL_STEP;
  const bytes = Number(amount) * step ** (UNIT_POWER[unit[0]?.toUpperCase() ?? ""] ?? 0);
  return Number.isFinite(bytes) ? Math.round(bytes) : undefined;
}

// For an `error` line inside a stream that began with a 200, and for the body of a refusal.
export function ollamaErrorFromText(raw: string, status: number = HTTP_OK, retryAfter?: number): Error {
  const { text, signinUrl } = readFailure(raw);
  const cause = { status, text };
  if (status === HTTP_UNAUTHORIZED || /^unauthorized$/i.test(text.trim())) return new AuthRequiredError(signinUrl);
  if (status === HTTP_FORBIDDEN && raw.trim() === "") return new OllamaError("refused", {}, cause);
  if (status === HTTP_TOO_MANY || status === HTTP_PAYMENT || USAGE_LIMIT.test(text) || RATE_LIMIT.test(text)) {
    const isSpent = status === HTTP_PAYMENT || USAGE_LIMIT.test(text);
    return new CloudAPIError(status, isSpent ? "quota_exceeded" : "rate_limited", retryAfter);
  }
  const newer = NEWER_OLLAMA.exec(text);
  if (newer) return new OllamaError("needsNewerOllama", { neededVersion: newer[1] ?? newer[2] }, cause);
  if (TOO_LONG.test(text)) return new ContextTooLongError();
  if (LOW_MEMORY.test(text)) {
    const numbers = MEMORY_NUMBERS.exec(text);
    const detail = { neededBytes: toBytes(numbers?.[1], numbers?.[2]), availableBytes: toBytes(numbers?.[3], numbers?.[4]) };
    return new OllamaError("lowMemory", detail, cause);
  }
  const reason = REASONS.find(([pattern]) => pattern.test(text))?.[1];
  if (reason) return new OllamaError(reason, {}, cause);
  if (status === HTTP_BAD_GATEWAY) return new OllamaError("connectionLost", {}, cause);
  return new OllamaError("unknown", {}, cause);
}

// A null status means nothing answered at all.
export function describeOllamaFailure(status: number | null, text: string, retryAfter?: number): Error {
  if (status === null) return new OllamaError("stopped", {}, text);
  return ollamaErrorFromText(text, status, retryAfter);
}

// A route this version of Ollama does not have.
export function isMissingRoute(err: unknown): boolean {
  if (!(err instanceof OllamaError)) return false;
  const cause = err.cause as { status?: unknown } | undefined;
  return cause?.status === HTTP_NOT_FOUND;
}
