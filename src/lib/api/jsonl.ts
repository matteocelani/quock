// JSONL streaming parser, shared by chat replies and model downloads. Malformed JSON throws.

import { NetworkError } from "@/lib/api/errors";

// A half-open socket — the server stops sending without closing — leaves `read()` pending forever, and with it the
// whole turn. Reported as a network failure because that is what it is from here.
async function readBeforeIdle(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  deadlineMs: number,
): Promise<ReadableStreamReadResult<Uint8Array>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const idle = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      // Rejected before the cancel, not after: cancelling resolves the pending read, and whichever settles first
      // wins the race — so the other order ends the stream as a clean close instead of the failure it is.
      reject(
        new NetworkError(new Error(`No data for ${deadlineMs}ms`)),
      );
      reader.cancel().catch((err: unknown) => {
        console.warn("readJsonl: could not cancel an idle stream", err);
      });
    }, deadlineMs);
  });
  try {
    return await Promise.race([reader.read(), idle]);
  } finally {
    clearTimeout(timer);
  }
}

// Buffers across chunk boundaries so multi-byte UTF-8 and partial JSON lines survive.
export async function* readJsonl<T>(
  stream: ReadableStream<Uint8Array>,
  deadlineMs: number,
): AsyncGenerator<T, void, unknown> {
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await readBeforeIdle(reader, deadlineMs);

      if (done) {
        // Flush any trailing split multi-byte sequence held in the decoder.
        buffer += decoder.decode();
        const trailing = buffer.trim();
        if (trailing) {
          yield parseLine<T>(trailing);
        }
        break;
      }

      // `stream: true` keeps split multi-byte sequences instead of emitting a replacement char.
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      // Last element may be an incomplete line; carry it into the next iteration.
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) {
          yield parseLine<T>(trimmed);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function parseLine<T>(line: string): T {
  try {
    return JSON.parse(line) as T;
  } catch (cause) {
    throw new Error(`Failed to parse JSONL line: ${line}`, { cause });
  }
}
