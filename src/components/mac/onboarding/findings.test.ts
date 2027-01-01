import {
  canAnswerHere,
  canContinue,
  describeFindings,
  type Finding,
  type FoundFacts,
} from "@/components/mac/onboarding/findings";
import type { OllamaStatus } from "@/lib/ollama/describe";

const FOUND: FoundFacts = {
  ollama: "running",
  canOpen: true,
  modelCount: 3,
  isCloudOff: false,
  canSignInDirectly: false,
  account: "signedIn",
  accountLabel: "alex@example.com",
  isCloudThroughOllama: true,
  apple: "available",
};

function row(id: Finding["id"], facts: Partial<FoundFacts>): Finding | undefined {
  return describeFindings({ ...FOUND, ...facts }).find((finding) => finding.id === id);
}

describe("describeFindings", () => {
  it("checks every place that can answer", () => {
    expect(describeFindings(FOUND)).toEqual([
      { id: "mac", title: "On this Mac", value: "Ollama is running · 3 models", isReady: true },
      { id: "cloud", title: "Ollama Cloud", value: "Signed in as alex@example.com", isReady: true },
      { id: "apple", title: "Apple Intelligence", value: "Built into this Mac", isReady: true },
    ]);
  });

  it.each<[OllamaStatus, string | null, string | undefined]>([
    ["checking", null, undefined],
    ["looking", "Looking for Ollama…", undefined],
    ["notRunning", "Ollama isn't running", "Open Ollama"],
    ["starting", "Starting Ollama…", undefined],
    ["slowToStart", "Ollama is slow to start", "Check Again"],
    ["notInstalled", "Ollama isn't installed", "Get Ollama"],
    ["tooOld", "Ollama needs an update", "Details"],
    ["refused", "Ollama refused the connection", "Details"],
  ])("words %s and never checks it", (ollama, value, button) => {
    const found = row("mac", { ollama, modelCount: null });
    expect(found?.value).toBe(value);
    expect(found?.action?.label).toBe(button);
    expect(found?.isReady ?? false).toBe(false);
  });

  it("never offers to open an Ollama it cannot open", () => {
    expect(row("mac", { ollama: "notRunning", canOpen: false })?.action?.label).toBe("Check Again");
  });

  it("counts the models, and holds the check until there is one", () => {
    expect(row("mac", { modelCount: 1 })).toMatchObject({ value: "Ollama is running · 1 model", isReady: true });
    expect(row("mac", { modelCount: 0 })?.isReady).toBe(false);
    expect(row("mac", { modelCount: null })).toMatchObject({ value: "Ollama is running", isReady: false });
  });

  it("says what stands between the person and the cloud", () => {
    expect(row("cloud", { account: "signedOut", accountLabel: null })).toEqual({
      id: "cloud",
      title: "Ollama Cloud",
      value: "Not signed in",
    });
    expect(row("cloud", { account: "signedOut", canSignInDirectly: true })?.action?.label).toBe("Sign In…");
    expect(row("cloud", { account: "unavailable" })?.action?.label).toBe("Try Again");
    expect(row("cloud", { isCloudOff: true })?.isReady).toBeUndefined();
  });

  it("checks the cloud only while something can take a question there", () => {
    expect(row("cloud", { ollama: "notRunning" })).toMatchObject({ value: "Signed in as alex@example.com", isReady: false });
    expect(row("cloud", { ollama: "notRunning", isCloudThroughOllama: false })?.isReady).toBe(true);
  });

  it("leaves Apple Intelligence out of a Mac that cannot run it", () => {
    expect(row("apple", { apple: "notEligible" })).toBeUndefined();
    expect(row("apple", { apple: "off" })).toMatchObject({
      value: "Turned off in System Settings",
      action: { label: "Open" },
    });
  });
});

describe("going on from the first page", () => {
  const nothing = { ...FOUND, ollama: "notInstalled", account: "signedOut", apple: "notEligible" } as const;

  it("is never held back by a missing Ollama alone", () => {
    expect(canContinue({ ...nothing, apple: "available" })).toBe(true);
    expect(canContinue({ ...nothing, account: "signedIn" })).toBe(true);
    expect(canContinue({ ...nothing, ollama: "notRunning" })).toBe(true);
    expect(canContinue(nothing)).toBe(false);
  });

  it("offers this Mac only where something on it can answer", () => {
    expect(canAnswerHere(nothing)).toBe(false);
    expect(canAnswerHere({ ...nothing, apple: "off" })).toBe(false);
    expect(canAnswerHere({ ...nothing, ollama: "notRunning" })).toBe(true);
  });
});
