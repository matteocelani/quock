import { OllamaError } from "@/lib/api/errors";
import { addPullLine, EMPTY_TALLY, type PullLine, pullSecondsLeft, type PullTally, resumeTally } from "@/modules/models/lib/pullTally";

const MB = 1_000_000;
const layer = (digest: string, completed: number | undefined, total: number): PullLine => ({
  status: `pulling ${digest}`,
  digest: `sha256:${digest}`,
  total,
  completed,
});
const run = (lines: readonly PullLine[], from: PullTally = EMPTY_TALLY): PullTally[] => {
  let tally = from;
  return lines.map((line, i) => (tally = addPullLine(tally, line, i * 1000)));
};

describe("a download's progress", () => {
  it("adds up layers as Ollama finds them, and never moves the bar back", () => {
    const seen = run([
      { status: "pulling manifest" },
      layer("weights", undefined, 400 * MB),
      layer("weights", 300 * MB, 400 * MB),
      layer("weights", 400 * MB, 400 * MB),
      layer("projector", 0, 400 * MB),
      layer("projector", 200 * MB, 400 * MB),
      { status: "verifying sha256 digest" },
      { status: "writing manifest" },
      { status: "success" },
    ]);
    expect(seen.map((t) => t.fraction)).toEqual([null, 0, 0.75, 0.99, 0.99, 0.99, 0.99, 0.99, 1]);
    expect(seen.map((t) => t.completed / MB)).toEqual([0, 0, 300, 400, 400, 600, 600, 600, 600]);
    expect(seen.map((t) => t.isVerifying)).toEqual([false, false, false, false, false, false, true, true, false]);
    expect(seen.map((t) => t.isDone).indexOf(true)).toBe(8);
  });

  it("draws no bar from a model's small files alone", () => {
    const [config, weights] = run([layer("config", 500, 500), layer("weights", 10 * MB, 100 * MB)]);
    expect(config?.fraction).toBeNull();
    expect(weights?.fraction).toBeCloseTo(0.1);
  });

  it("holds the figures of a paused run until the next one passes them", () => {
    const before = resumeTally({ completed: 300 * MB, total: 400 * MB, fraction: 0.75 });
    const seen = run([{ status: "pulling manifest" }, layer("weights", 100 * MB, 400 * MB), layer("weights", 350 * MB, 400 * MB)], before);
    expect(seen.map((t) => t.fraction)).toEqual([0.75, 0.75, 0.875]);
    expect(seen.map((t) => t.completed / MB)).toEqual([300, 300, 350]);
  });

  it("guesses a time only from what this run received", () => {
    const resumed = addPullLine(EMPTY_TALLY, layer("weights", 300 * MB, 400 * MB), 0);
    const later = addPullLine(resumed, layer("weights", 320 * MB, 400 * MB), 10_000);
    expect(pullSecondsLeft(later, 10_000)).toBeNull();
    expect(pullSecondsLeft(later, 20_000)).toBe(80);
    const two = addPullLine(later, layer("template", 1000, 1000), 10_000);
    expect(pullSecondsLeft(two, 10_000)).toBe(40);
    expect(pullSecondsLeft(addPullLine(two, { status: "verifying sha256 digest" }, 10_000), 10_000)).toBeNull();
  });

  it("turns an error line into its reason", () => {
    const fail = (): PullTally => addPullLine(EMPTY_TALLY, { error: "pull model manifest: file does not exist" }, 0);
    expect(fail).toThrow(OllamaError);
    expect(fail).toThrow("modelMissing");
  });
});
