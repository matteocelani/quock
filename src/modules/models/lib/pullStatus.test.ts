import { BYTES_PER_GB } from "@/lib/constants/magic-numbers";
import { describePull, type PullContext } from "@/modules/models/lib/pullStatus";
import { EMPTY_TALLY } from "@/modules/models/lib/pullTally";
import type { OllamaPull } from "@/modules/models/stores/ollamaPulls.store";

const CONTEXT: PullContext = { isOllamaRunning: true, canOpen: true, version: "0.40.25" };
const STOPPED: PullContext = { ...CONTEXT, isOllamaRunning: false };

function pull(fields: Partial<OllamaPull>, completed = 1.2 * BYTES_PER_GB): OllamaPull {
  const tally = { ...EMPTY_TALLY, completed, total: 8.1 * BYTES_PER_GB };
  return { model: "gema4:latest", status: "failed", tally, failure: null, neededVersion: null, ...fields };
}

function told(fields: Partial<OllamaPull>, context = CONTEXT, completed?: number): [string, string | null, boolean] {
  const { detail, action, isActionDisabled } = describePull(pull(fields, completed), context, 0);
  return [detail, action, isActionDisabled];
}

describe("describePull", () => {
  it("words a download on its way", () => {
    expect(told({ status: "starting" })).toEqual(["Starting…", null, false]);
    expect(told({ status: "running" })).toEqual(["1.2 of 8.1 GB", "pause", false]);
    expect(told({ status: "verifying" })).toEqual(["Checking…", null, false]);
  });

  it("words one that stopped, and says nothing of an amount there is not", () => {
    expect(told({ status: "paused" })).toEqual(["Paused at 1.2 GB", "resume", false]);
    expect(told({ status: "paused" }, CONTEXT, 0)).toEqual(["Paused", "resume", false]);
    expect(told({ status: "stoppedByQuit" })[0]).toBe("Stopped when Quock closed, at 1.2 GB");
    expect(told({ failure: "connectionLost" })).toEqual(["Connection lost at 1.2 GB", "resume", false]);
  });

  it("keeps Resume off until Ollama answers, and then stops blaming it", () => {
    expect(told({ failure: "ollamaStopped" }, STOPPED)).toEqual([
      "Ollama isn't running. Stopped at 1.2 GB",
      "resume",
      true,
    ]);
    expect(told({ failure: "ollamaStopped" })).toEqual(["Stopped at 1.2 GB", "resume", false]);
    expect(told({ failure: "other" }, STOPPED)).toEqual(["Couldn't download this model.", "tryAgain", true]);
  });

  it("offers the way out that fits each failure", () => {
    expect(told({ failure: "notFound" })).toEqual(["Ollama has no model called “gema4”", "editName", false]);
    expect(told({ failure: "needsNewerOllama", neededVersion: "0.41.0" })).toEqual([
      "Needs Ollama 0.41.0 or later. This Mac has 0.40.25.",
      "openOllama",
      false,
    ]);
    expect(told({ failure: "needsNewerOllama" }, { ...CONTEXT, canOpen: false })[1]).toBeNull();
    expect(told({ failure: "needsMlx" })).toEqual(["This version of the model doesn't run on this Mac.", null, false]);
    expect(told({ failure: "diskFull" })).toEqual(["Not enough space on this Mac.", "resume", false]);
  });
});
