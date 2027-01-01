import { macReplyNotice, type MacReplyNoticeContext } from "@/components/mac/thread/replyNoticeCopy";
import type { MessageErrorCode } from "@/lib/db/types";

const GB = 1024 ** 3;
const LOCAL: MacReplyNoticeContext = {
  model: "gemma4:27b",
  isLocal: true,
  resetAt: null,
  isOllamaRunning: true,
  ollamaVersion: "0.40.25",
  loaded: null,
  isModelBack: false,
};
const CLOUD: MacReplyNoticeContext = { ...LOCAL, model: "glm-5.3-flash:cloud", isLocal: false };

describe("macReplyNotice", () => {
  it("ends every title with a full stop", () => {
    const codes: MessageErrorCode[] = [
      ...(["network", "signedOut", "noConsent", "accountChanged", "subscription", "rateLimited", "tooLong", "declined"] as const),
      ...(["ollamaStopped", "ollamaBusy", "ollamaRefused", "cloudOff", "runnerStopped", "lowMemory", "modelMissing"] as const),
      ...(["modelOutdated", "unknown"] as const),
    ];
    expect(codes.map((code) => macReplyNotice(code, LOCAL).title).filter((title) => !title.endsWith("."))).toEqual([]);
  });

  it("quotes the memory figures only when Ollama gave both", () => {
    expect(macReplyNotice("lowMemory", { ...LOCAL, detail: { neededBytes: 20.1 * GB, availableBytes: 12 * GB } })).toMatchObject({
      title: "Not enough memory for gemma4:27b.",
      detail: "It needs 20.1 GB and 12.0 GB is available. Close other apps, or choose a smaller model.",
      actions: ["chooseOther", "tryAgain"],
      isStacked: true,
    });
    expect(macReplyNotice("lowMemory", { ...LOCAL, detail: { neededBytes: 20.1 * GB } }).detail).toBe(
      "Close other apps, or choose a smaller model.",
    );
  });

  it("offers to let go of another model in memory first", () => {
    const loaded = { model: "qwen3:4b", memoryBytes: 5.3 * GB };
    const notice = macReplyNotice("lowMemory", { ...LOCAL, loaded, detail: { neededBytes: 20.1 * GB, availableBytes: 12 * GB } });
    expect(notice.detail).toBe(
      "It needs 20.1 GB and 12.0 GB is available. qwen3:4b is using 5.3 GB. Close other apps, or choose a smaller model.",
    );
    expect(notice.actions).toEqual(["unload", "chooseOther", "tryAgain"]);
  });

  it("opens Ollama only when it is not running", () => {
    expect(macReplyNotice("ollamaStopped", LOCAL).actions).toEqual(["tryAgain"]);
    expect(macReplyNotice("ollamaStopped", { ...LOCAL, isOllamaRunning: false }).actions).toEqual(["openOllama"]);
  });

  it("tells a lost connection of this Mac's Ollama from one of the cloud", () => {
    expect(macReplyNotice("network", LOCAL).title).toBe("Ollama stopped before answering.");
    expect(macReplyNotice("network", CLOUD).title).toBe("Couldn't reach Ollama Cloud.");
  });

  it("blames the message, not the chat, when a local model cannot hold it", () => {
    expect(macReplyNotice("tooLong", LOCAL)).toMatchObject({
      title: "This message is too long for gemma4:27b.",
      actions: ["editMessage", "tryAgain"],
    });
    expect(macReplyNotice("tooLong", CLOUD).actions).toEqual(["branch", "newChat"]);
  });

  it("asks for a newer Ollama whatever the code, and names this Mac's version when known", () => {
    const detail = { neededVersion: "0.41.0" };
    expect(macReplyNotice("unknown", { ...LOCAL, detail }).title).toBe("Needs Ollama 0.41.0 or later. This Mac has 0.40.25.");
    expect(macReplyNotice("unknown", { ...LOCAL, detail, ollamaVersion: null }).title).toBe("Needs Ollama 0.41.0 or later.");
  });

  it("turns a download into another try once the model is here", () => {
    expect(macReplyNotice("modelMissing", LOCAL).actions).toEqual(["download", "chooseOther"]);
    expect(macReplyNotice("modelMissing", { ...LOCAL, isModelBack: true }).actions).toEqual(["tryAgain", "chooseOther"]);
    // One of the cloud was never on this Mac, and has nothing to download.
    expect(macReplyNotice("modelMissing", { ...LOCAL, isLocal: false })).toMatchObject({
      title: expect.stringContaining("isn't in Ollama Cloud anymore"),
      actions: ["chooseOther"],
    });
    expect(macReplyNotice("modelOutdated", LOCAL).actions).toEqual(["downloadAgain"]);
  });

  it("never offers the iPhone's own ways out, and leaves no code without a card", () => {
    const codes: (MessageErrorCode | null)[] = ["cloud", "modelDamaged", "subscription", "declined", "rateLimited", "accountChanged", "noConsent", "unknown", null];
    for (const code of codes) {
      const notice = macReplyNotice(code, CLOUD);
      expect(notice.title).not.toBe("");
      expect(notice.actions.length).toBeGreaterThan(0);
      expect(notice.actions).not.toContain("useOnDevice");
      expect(notice.actions).not.toContain("manageModels");
    }
  });
});
