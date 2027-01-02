import { MS_PER_SECOND } from "@/lib/constants/magic-numbers";
import type { MessageErrorCode } from "@/lib/db/types";

// Hook layer keys off `instanceof` here so React components never need try/catch (see 11.1/11.2).
export type CloudErrorCode =
  | "quota_exceeded"
  | "subscription_required"
  | "model_not_found"
  | "rate_limited"
  | "unknown";

// `code` is the discriminator the UI layer uses to pick user-facing copy.
export class CloudAPIError extends Error {
  public readonly status: number;
  public readonly code: CloudErrorCode;
  public readonly retryAfter?: number;
  constructor(
    status: number,
    code: CloudErrorCode = "unknown",
    retryAfter?: number,
    message?: string,
  ) {
    super(message ?? `Cloud API error: ${status} (${code})`);
    this.name = "CloudAPIError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
    // Required for `instanceof` to work after ES5 transpile.
    Object.setPrototypeOf(this, CloudAPIError.prototype);
  }
  static isCloudAPIError(e: unknown): e is CloudAPIError {
    return e instanceof CloudAPIError;
  }
}
// Surfaces underlying `fetch` rejections (RN reports DNS/TLS/transport as TypeError).
export class NetworkError extends Error {
  public readonly cause?: unknown;
  constructor(cause?: unknown) {
    super("Network request failed");
    this.name = "NetworkError";
    this.cause = cause;
    Object.setPrototypeOf(this, NetworkError.prototype);
  }
}
// `atToken` is the count received so far; Continue resumes from the saved text, so nothing reads it today.
export class StreamInterruptedError extends Error {
  public readonly atToken: number;
  constructor(atToken: number) {
    super(`Stream interrupted at token ${atToken}`);
    this.name = "StreamInterruptedError";
    this.atToken = atToken;
    Object.setPrototypeOf(this, StreamInterruptedError.prototype);
  }
}
// `signinUrl` is what the app opens in `expo-web-browser` to start OAuth.
export class AuthRequiredError extends Error {
  public readonly signinUrl?: string;
  constructor(signinUrl?: string) {
    super("Authentication required");
    this.name = "AuthRequiredError";
    this.signinUrl = signinUrl;
    Object.setPrototypeOf(this, AuthRequiredError.prototype);
  }
}
// The on-device model wrote nothing: what it cannot do without, the last message or a reply to go on with, is too long.
export class ContextTooLongError extends Error {
  constructor() {
    super("The message does not fit the model's context window");
    this.name = "ContextTooLongError";
    Object.setPrototypeOf(this, ContextTooLongError.prototype);
  }
}
export type OnDeviceFailureReason = "modelDamaged" | "lowMemory" | "declined";
// The on-device model failed for a reason the user can act on; every other failure stays a plain Error.
export class OnDeviceModelError extends Error {
  public readonly reason: OnDeviceFailureReason;
  constructor(reason: OnDeviceFailureReason, cause?: unknown) {
    super(`The on-device model failed: ${reason}`, { cause });
    this.name = "OnDeviceModelError";
    this.reason = reason;
    Object.setPrototypeOf(this, OnDeviceModelError.prototype);
  }
}
export type OnDeviceRefusal = OnDeviceFailureReason | "tooLong";
// Why the on-device model said no, or null for any other error. The failed reply's own card explains each of these.
export function onDeviceRefusal(err: unknown): OnDeviceRefusal | null {
  if (err instanceof ContextTooLongError) return "tooLong";
  return err instanceof OnDeviceModelError ? err.reason : null;
}
export type OllamaFailureReason =
  | "stopped"
  | "refused"
  | "cloudOff"
  | "busy"
  | "runnerStopped"
  | "lowMemory"
  | "modelMissing"
  | "modelOutdated"
  | "needsNewerOllama"
  | "needsMlx"
  | "diskFull"
  | "connectionLost"
  | "accountUnavailable"
  | "accountChanged"
  | "noConsent"
  | "unknown";

export interface OllamaFailureDetail {
  neededBytes?: number;
  availableBytes?: number;
  neededVersion?: string;
}

// The Ollama on this Mac failed. Its own sentence stays in `cause`, since it may hold a link to a plan page.
export class OllamaError extends Error {
  public readonly reason: OllamaFailureReason;
  public readonly detail: OllamaFailureDetail;
  constructor(reason: OllamaFailureReason, detail: OllamaFailureDetail = {}, cause?: unknown) {
    super(`Ollama failed: ${reason}`, { cause });
    this.name = "OllamaError";
    this.reason = reason;
    this.detail = detail;
    Object.setPrototypeOf(this, OllamaError.prototype);
  }
}
// What a failed reply's card tells apart; the rest reads as a connection problem or an unexpected one.
const OLLAMA_REPLY_CODES: Readonly<Partial<Record<OllamaFailureReason, MessageErrorCode>>> = {
  stopped: "ollamaStopped",
  refused: "ollamaRefused",
  busy: "ollamaBusy",
  cloudOff: "cloudOff",
  runnerStopped: "runnerStopped",
  lowMemory: "lowMemory",
  modelMissing: "modelMissing",
  modelOutdated: "modelOutdated",
  accountChanged: "accountChanged",
  noConsent: "noConsent",
  connectionLost: "network",
  accountUnavailable: "network",
};
const saidOnReply = new WeakSet<object>();
// Set once a failure is written on the reply's row: its card explains it, so a toast would only say it twice.
export function markSaidOnReply<T>(err: T): T {
  if (typeof err === "object" && err !== null) saidOnReply.add(err);
  return err;
}
export function isSaidOnReply(err: unknown): boolean {
  return typeof err === "object" && err !== null && saidOnReply.has(err);
}
// The other side did answer, and said no: the cloud with a status, or the on-device model with a reason.
export function isRefusal(err: unknown): boolean {
  if (err instanceof OllamaError) return err.reason !== "stopped" && err.reason !== "connectionLost";
  return CloudAPIError.isCloudAPIError(err) || onDeviceRefusal(err) !== null;
}
const TOO_LONG_HINTS = [
  "context length",
  "context window",
  "context limit",
  "too long",
  "maximum context",
  "token limit",
  "exceeds the",
] as const;
const DECLINED_HINTS = [
  "declined",
  "refus",
  "cannot assist",
  "can't assist",
  "content policy",
  "safety",
  "not allowed",
] as const;
const USAGE_LIMIT_HINTS = [
  "subscription",
  "usage limit",
  "free tier",
  "upgrade",
  "quota",
] as const;
const RATE_LIMIT_HINTS = ["rate limit", "too many requests"] as const;

function hasAny(lower: string, hints: readonly string[]): boolean {
  return hints.some((hint) => lower.includes(hint));
}

// Order matters: a usage-limit text also says "limit", so it is tested before the rate-limit one.
function codeFromText(text: string): MessageErrorCode | null {
  const lower = text.toLowerCase();
  if (hasAny(lower, USAGE_LIMIT_HINTS)) return "subscription";
  if (hasAny(lower, RATE_LIMIT_HINTS)) return "rateLimited";
  if (hasAny(lower, TOO_LONG_HINTS)) return "tooLong";
  if (hasAny(lower, DECLINED_HINTS)) return "declined";
  return null;
}

// Maps a thrown error or raw error string to the persisted `messages.error_code` discriminator.
export function deriveMessageErrorCode(err: unknown): MessageErrorCode {
  if (err instanceof CloudAPIError) {
    if (err.code === "subscription_required" || err.code === "quota_exceeded") {
      return "subscription";
    }
    // A 429 is a short-lived rate limit unless the body says the plan's allowance is gone.
    if (err.code === "rate_limited") {
      return codeFromText(err.message) === "subscription"
        ? "subscription"
        : "rateLimited";
    }
    return codeFromText(err.message) ?? "cloud";
  }
  if (err instanceof NetworkError) return "network";
  const refusal = onDeviceRefusal(err);
  if (refusal !== null) return refusal;
  if (err instanceof OllamaError) return OLLAMA_REPLY_CODES[err.reason] ?? "unknown";
  if (err instanceof Error) {
    const name = err.name.toLowerCase();
    if (name.includes("network") || name.includes("typeerror")) return "network";
    // A platform read timeout arrives as a bare Error; left unclassified it blames Quock for a dead connection.
    if (err.message.toLowerCase().includes("timed out")) return "network";
  }
  if (typeof err === "string") {
    const lower = err.toLowerCase();
    if (lower.includes("network") || lower.includes("connection")) {
      return "network";
    }
    return codeFromText(err) ?? "cloud";
  }
  return "unknown";
}

// Epoch ms at which a limit lifts, when the response said so (Retry-After on a 429); null when the API gave no time.
export function resetAtFromError(err: unknown, now: number): number | null {
  if (!(err instanceof CloudAPIError)) return null;
  if (err.retryAfter === undefined || err.retryAfter <= 0) return null;
  return now + err.retryAfter * MS_PER_SECOND;
}
