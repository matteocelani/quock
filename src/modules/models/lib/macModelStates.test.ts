import type { OllamaStatus } from "@/lib/ollama/describe";
import {
  type Blank,
  type CloudListFacts,
  cloudListView,
  type ListView,
  type LocalListFacts,
  localListView,
} from "@/modules/models/lib/macModelStates";

const LOCAL: LocalListFacts = {
  status: "running",
  canOpen: true,
  version: "0.20.0",
  modelCount: 3,
  hasFailed: false,
  hasPulls: false,
};
const CLOUD: CloudListFacts = {
  hold: null,
  ollama: { status: "running", canOpen: true, version: "0.20.0" },
  modelCount: 26,
  hasFailed: false,
};

function blankOf(view: ListView): Blank {
  if (view.kind !== "blank") throw new Error(`expected a blank, got ${view.kind}`);
  return view.blank;
}

describe("localListView", () => {
  it("shows the table once Ollama has listed something, a first download included", () => {
    expect(localListView(LOCAL).kind).toBe("table");
    expect(localListView({ ...LOCAL, modelCount: 0, hasPulls: true }).kind).toBe("table");
    expect(localListView({ ...LOCAL, modelCount: undefined }).kind).toBe("loading");
    expect(blankOf(localListView({ ...LOCAL, modelCount: 0 })).button?.action).toBe("download");
  });

  it("gives every other state one way on", () => {
    const action = (status: OllamaStatus, canOpen = true): string | undefined =>
      blankOf(localListView({ ...LOCAL, status, canOpen })).button?.action;
    expect(action("notRunning")).toBe("openOllama");
    expect(action("notRunning", false)).toBe("checkAgain");
    expect(action("notInstalled")).toBe("getOllama");
    expect(action("slowToStart")).toBe("checkAgain");
    expect(action("tooOld", false)).toBeUndefined();
    expect(action("refused")).toBe("openSettings");
    expect(action("starting")).toBeUndefined();
  });
});

describe("cloudListView", () => {
  it("never lists models the person has not agreed to or cannot reach, even from a kept list", () => {
    const action = (fields: Partial<CloudListFacts>): string | undefined =>
      blankOf(cloudListView({ ...CLOUD, ...fields })).button?.action;
    expect(action({ hold: "noConsent" })).toBe("reviewConsent");
    expect(action({ hold: "cloudOff" })).toBe("openOllama");
    expect(action({ hold: "switchUnanswered" })).toBe("turnCloudOn");
    expect(action({ hold: "signedOut" })).toBe("signIn");
    expect(action({ hold: "accountChanged" })).toBe("switchAccount");
    expect(action({ hold: "accountUnchecked" })).toBe("checkAccount");
  });

  it("keeps the last list when a refresh fails", () => {
    expect(cloudListView({ ...CLOUD, hasFailed: true }).kind).toBe("table");
    expect(blankOf(cloudListView({ ...CLOUD, modelCount: undefined, hasFailed: true })).button?.action).toBe("reload");
    expect(cloudListView({ ...CLOUD, modelCount: undefined }).kind).toBe("loading");
  });
});

it("waits for the account before it asks anybody to sign in", () => {
  expect(cloudListView({ ...CLOUD, hold: "checking", modelCount: undefined })).toEqual({ kind: "loading" });
});

it("keeps a known cloud list readable while Ollama is away, and says why there is none", () => {
  const ollama = { ...CLOUD.ollama, status: "notRunning" } as const;
  expect(cloudListView({ ...CLOUD, hold: "ollamaNotRunning", ollama }).kind).toBe("table");
  const bare = { ...CLOUD, modelCount: undefined, ollama };
  expect(blankOf(cloudListView({ ...bare, hold: "ollamaNotRunning" })).title).toBe("Ollama isn't running");
  const refused = { ...bare, hold: "ollamaRefused", ollama: { ...ollama, status: "refused" } } as const;
  expect(blankOf(cloudListView(refused)).button?.action).toBe("openSettings");
});
