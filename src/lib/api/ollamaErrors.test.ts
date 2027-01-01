import {
  AuthRequiredError,
  CloudAPIError,
  ContextTooLongError,
  deriveMessageErrorCode,
  OllamaError,
} from "@/lib/api/errors";
import { describeOllamaFailure, ollamaErrorFromText } from "@/lib/api/ollamaErrors";

function body(error: string): string {
  return JSON.stringify({ error });
}

describe("what Ollama's failures become", () => {
  it.each([
    [404, body("model 'nope:1b' not found"), "modelMissing"],
    [404, '{"error": "model \'nopexyz\' not found. Try glm-5.3-flash:cloud."}', "modelMissing"],
    [403, "", "refused"],
    [403, body("ollama cloud is disabled: remote model details are unavailable"), "cloudOff"],
    [503, body("server busy, please try again.  maximum pending requests exceeded"), "busy"],
    [503, body("account unavailable"), "accountUnavailable"],
    [502, body("Post \"https://ollama.com/api/chat\": something new"), "connectionLost"],
    [500, body("model runner has unexpectedly stopped, this may be due to resource limitations"), "runnerStopped"],
    [500, body("unable to load model: may be incompatible with your version of Ollama"), "modelOutdated"],
    [500, body("model requires more system memory (20.1 GiB) than is available"), "lowMemory"],
    [200, body("pull model manifest: file does not exist"), "modelMissing"],
    [400, body("invalid model name"), "modelMissing"],
    [200, body("this model requires MLX support, but the MLX runtime is not available"), "needsMlx"],
    [200, body("write /x/blobs/sha256-1: no space left on device"), "diskFull"],
    [200, body("write /x/blobs/sha256-1: disk quota exceeded"), "diskFull"],
    [200, body("max retries exceeded: EOF"), "connectionLost"],
    [404, "404 page not found", "unknown"],
    [500, body("something nobody has seen"), "unknown"],
  ])("%i %s is %s", (status, text, reason) => {
    const err = describeOllamaFailure(status, text);
    expect(err).toBeInstanceOf(OllamaError);
    expect((err as OllamaError).reason).toBe(reason);
  });

  it("keeps the memory a model needs, and the version a model asks for", () => {
    const memory = ollamaErrorFromText(body("model requires 20.1 GiB but only 12.0 GiB are available (after 1 GiB overhead)"));
    expect((memory as OllamaError).detail).toEqual({
      neededBytes: Math.round(20.1 * 1024 ** 3),
      availableBytes: 12 * 1024 ** 3,
    });
    const older = ollamaErrorFromText(body("model requires more system memory (9.5 GiB) than is available (4.0 GiB)"));
    expect((older as OllamaError).detail).toEqual({ neededBytes: 9.5 * 1024 ** 3, availableBytes: 4 * 1024 ** 3 });
    const version = ollamaErrorFromText(body("model requires ollama version 0.41.0 or newer (current version is v0.40.25)"));
    expect(version).toMatchObject({ reason: "needsNewerOllama", detail: { neededVersion: "0.41.0" } });
  });

  it("reads a prompt that does not fit, as both engines word it", () => {
    for (const text of [
      "request (54090 tokens) exceeds the available context size (40960 tokens), try increasing it",
      "the prompt is longer than the context length",
      "input length (9000 tokens) exceeds the model's maximum context length (4096 tokens)",
    ]) {
      expect(describeOllamaFailure(400, body(text))).toBeInstanceOf(ContextTooLongError);
    }
  });

  it("carries the sign-in link of a 401, and does without one", () => {
    const withLink = describeOllamaFailure(401, '{"error":"unauthorized","signin_url":"https://ollama.com/connect?x"}');
    expect(withLink).toMatchObject({ signinUrl: "https://ollama.com/connect?x" });
    expect(describeOllamaFailure(401, "")).toBeInstanceOf(AuthRequiredError);
    expect(ollamaErrorFromText(body("unauthorized"))).toBeInstanceOf(AuthRequiredError);
  });

  it("tells a spent allowance from a short wait", () => {
    const spent = describeOllamaFailure(429, body("you have reached your hourly usage limit, upgrade at https://ollama.com/upgrade"), 60);
    expect(spent).toMatchObject({ code: "quota_exceeded", retryAfter: 60 });
    expect(deriveMessageErrorCode(spent)).toBe("subscription");
    expect(deriveMessageErrorCode(describeOllamaFailure(429, body("too many concurrent requests")))).toBe("rateLimited");
    expect(describeOllamaFailure(402, body("payment"))).toBeInstanceOf(CloudAPIError);
  });

  // The sentence may link to a plan page, which the App Store forbids showing.
  it("never repeats Ollama's own sentence", () => {
    for (const status of [200, 401, 402, 403, 404, 429, 500, 502, 503]) {
      const err = describeOllamaFailure(status, body("usage limit: see https://ollama.com/upgrade"));
      expect(err.message).not.toMatch(/https|upgrade/);
    }
  });

  it("calls silence a stopped Ollama", () => {
    const err = describeOllamaFailure(null, "TypeError: Network request failed");
    expect(err).toMatchObject({ reason: "stopped" });
    expect(deriveMessageErrorCode(err)).toBe("ollamaStopped");
  });
});
