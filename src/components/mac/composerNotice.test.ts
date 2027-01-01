import { composerNotice, type ComposerNoticeInput } from "@/components/mac/composerNotice";

const INPUT: ComposerNoticeInput = {
  reason: "ollamaNotRunning",
  modelLabel: "qwen3 4b",
  canOpenOllama: true,
  isAppleReady: false,
  hasOtherModels: true,
};

describe("composerNotice", () => {
  it("offers to open Ollama only where there is an app to open", () => {
    expect(composerNotice(INPUT)?.actions).toEqual(["openOllama"]);
    expect(composerNotice({ ...INPUT, canOpenOllama: false })?.actions).toEqual(["checkOllama"]);
    expect(composerNotice({ ...INPUT, reason: "cloudOff" })?.actions).toEqual(["openOllama"]);
    expect(composerNotice({ ...INPUT, reason: "cloudOff", canOpenOllama: false })?.actions).toEqual(["chooseModel"]);
    expect(composerNotice({ ...INPUT, reason: "switchUnanswered", canOpenOllama: false })?.actions).toEqual(["turnCloudOn"]);
  });

  it("offers Apple Intelligence beside what fixes Ollama, when it can answer", () => {
    for (const reason of ["ollamaNotRunning", "ollamaTooOld", "ollamaRefused"] as const)
      expect(composerNotice({ ...INPUT, reason, isAppleReady: true })?.actions).toContain("useApple");
  });

  it("sends a Mac with no model at all to the setup, not to an empty menu", () => {
    expect(composerNotice({ ...INPUT, reason: "noModel" })?.actions).toEqual(["chooseModel"]);
    expect(composerNotice({ ...INPUT, reason: "noModel", hasOtherModels: false })?.actions).toEqual(["setUp"]);
  });

  it("keeps quiet while Ollama is still being looked for", () => {
    expect(composerNotice({ ...INPUT, reason: "checking" })).toBeNull();
  });
});
