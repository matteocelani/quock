// A reply's JSONL stream. Malformed JSON throws (caller maps it to StreamInterruptedError); the standalone `parseJsonlStream` overload lets tests skip building a fake Response.

import { readJsonl } from "@/lib/api/jsonl";
import { STREAM_READ_DEADLINE_MS } from "@/modules/chat/constants";

export function parseJsonlStream<T>(
  stream: ReadableStream<Uint8Array>,
  deadlineMs: number = STREAM_READ_DEADLINE_MS,
): AsyncGenerator<T, void, unknown> {
  return readJsonl<T>(stream, deadlineMs);
}

// Matches the web app's signature.
export async function* parseJsonlFromResponse<T>(
  response: Response,
  deadlineMs?: number,
): AsyncGenerator<T, void, unknown> {
  if (!response.body) {
    throw new Error("Response body is null");
  }
  yield* parseJsonlStream<T>(response.body, deadlineMs);
}
