import {
  engineWaitLine,
  getReplyNotice,
  thoughtLabel,
  toolStatusLine,
} from "@/components/chat/replyCopy";

describe("getReplyNotice", () => {
  it("maps each persisted code to its own glyph and copy", () => {
    expect(getReplyNotice("network").icon).toBe("wifi-off");
    expect(getReplyNotice("subscription").icon).toBe("gauge");
    expect(getReplyNotice("cloud").title).toBe("Couldn’t finish this reply.");
  });
  it("treats a missing code as unexpected", () => {
    expect(getReplyNotice(null)).toEqual(getReplyNotice("unknown"));
  });
  it("names the model on the too-long and declined cards", () => {
    expect(getReplyNotice("tooLong", { model: "glm-5.3" }).title).toBe(
      "This chat is too long for glm-5.3.",
    );
    expect(getReplyNotice("declined", { model: "glm-5.3" }).actions).toEqual([
      "editMessage",
    ]);
  });
  it("offers a local model first on a usage limit, and the reset time when known", () => {
    const at = new Date(2026, 11, 2, 18, 0).getTime();
    const copy = getReplyNotice("subscription", { resetAt: at });
    expect(copy.actions).toEqual(["useOnDevice", "tryAgain"]);
    expect(copy.detail.startsWith("Resets at ")).toBe(true);
    expect(getReplyNotice("subscription").detail).toBe("Try again later.");
    expect(
      getReplyNotice("subscription", { canUseOnDevice: false }).actions,
    ).toEqual(["tryAgain"]);
  });
  it("shows the unexpected card for an on-device failure a retry can fix", () => {
    for (const code of ["network", "unknown", "cloud", null] as const) {
      expect(getReplyNotice(code, { isOnDevice: true })).toEqual(
        getReplyNotice("unknown"),
      );
    }
  });
  it("gives each on-device failure a way out that can work", () => {
    const of = (
      code: "modelDamaged" | "lowMemory" | "declined",
    ): ReturnType<typeof getReplyNotice> =>
      getReplyNotice(code, { model: "qwen3.5:2b-mlx", isOnDevice: true });
    expect(of("modelDamaged").title).toBe(
      "The files of qwen3.5:2b-mlx are damaged.",
    );
    expect(of("modelDamaged").actions).toEqual(["manageModels", "tryAgain"]);
    expect(of("lowMemory").title).toBe(
      "Not enough free memory for qwen3.5:2b-mlx.",
    );
    expect(of("lowMemory").actions).toEqual(["tryAgain"]);
    expect(of("declined").actions).toEqual(["editMessage"]);
  });
  it("offers no new chat for a message too long for the device", () => {
    const copy = getReplyNotice("tooLong", {
      model: "apple-intelligence",
      isOnDevice: true,
    });
    expect(copy.title).toContain("message is too long for Apple Intelligence");
    expect(copy.actions).toEqual(["editMessage", "tryAgain"]);
  });
});

describe("toolStatusLine", () => {
  it("names the query for a search", () => {
    expect(toolStatusLine("web_search", "kyoto hours")).toEqual({
      label: "Searching the web for",
      target: "kyoto hours…",
    });
  });
  it("names only the domain for a fetch", () => {
    expect(
      toolStatusLine("web_fetch", "https://www.wikipedia.org/wiki/Tour?x=1"),
    ).toEqual({ label: "Opening", target: "wikipedia.org…" });
  });
});

describe("thoughtLabel", () => {
  it("formats seconds and minutes", () => {
    expect(thoughtLabel(0, 8000)).toBe("Thought for 8s");
    expect(thoughtLabel(0, 65000)).toBe("Thought for 1m 5s");
    expect(thoughtLabel(0, 120000)).toBe("Thought for 2m");
  });
  it("never reads as zero seconds", () => {
    expect(thoughtLabel(0, 100)).toBe("Thought for 1s");
  });
  it("falls back when the span is unknown", () => {
    expect(thoughtLabel(null, null)).toBe("Thought");
    expect(thoughtLabel(5, 1)).toBe("Thought");
  });
});

describe("engineWaitLine", () => {
  it("names the chat the on-device model is busy in, or says it is another one", () => {
    expect(engineWaitLine("Cherry blossoms in Kyoto")).toBe(
      "Waiting for the reply in “Cherry blossoms in Kyoto”…",
    );
    expect(engineWaitLine("")).toBe("Waiting for the reply in another chat…");
    expect(engineWaitLine(undefined)).toBe("Waiting for the reply in another chat…");
  });
});
