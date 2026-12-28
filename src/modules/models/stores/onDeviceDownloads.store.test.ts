import { downloadingLine, estimateTimeLeft } from "@/modules/models/lib/downloadStatus";
import { useOnDeviceDownloadsStore } from "@/modules/models/stores/onDeviceDownloads.store";

const MODEL = "qwen3.5:0.8b-mlx-bf16";
const OTHER = "gemma4:e2b-mlx-bf16";
const MB = 1_000_000;
const TOTAL = 1400 * MB;

describe("the time left after a resume", () => {
  const store = useOnDeviceDownloadsStore.getState;
  const estimate = (): string | null => {
    const download = store().downloads.get(MODEL);
    return download ? estimateTimeLeft(download, Date.now()) : null;
  };
  const wait = (seconds: number): void => {
    jest.setSystemTime(Date.now() + seconds * 1000);
  };

  beforeEach(() => jest.useFakeTimers({ now: 1_000_000 }));
  afterEach(() => {
    store().clear(MODEL);
    jest.useRealTimers();
  });

  it("does not take what was already there for this run's speed", () => {
    // A relaunch: the row knows nothing, and the first count brings all the system fetched meanwhile.
    store().begin(MODEL);
    wait(5);
    store().setProgress(MODEL, 700 * MB, TOTAL);
    expect(estimate()).toBeNull();
    wait(10);
    store().setProgress(MODEL, 710 * MB, TOTAL);
    expect(estimate()).toBe("about 12 min");
  });

  it("starts again from the count it resumes at", () => {
    store().begin(MODEL);
    store().setProgress(MODEL, 100 * MB, TOTAL);
    store().setPaused(MODEL);
    wait(3600);
    store().begin(MODEL);
    wait(5);
    // Android counts from zero until its download service answers.
    store().setProgress(MODEL, 0, TOTAL);
    store().setProgress(MODEL, 200 * MB, TOTAL);
    wait(10);
    store().setProgress(MODEL, 210 * MB, TOTAL);
    expect(estimate()).toBe("about 20 min");
  });

  it("leaves out a slow start, and a wait behind another download", () => {
    store().begin(MODEL);
    store().setProgress(MODEL, 0, TOTAL);
    // Seconds of next to nothing, then 8 MB/s.
    for (let second = 1; second <= 6; second += 1) {
      wait(1);
      store().setProgress(MODEL, (second / 6) * MB, TOTAL);
    }
    const run = (from: number, seconds: number): void => {
      for (let second = 1; second <= seconds; second += 1) {
        wait(1);
        store().setProgress(MODEL, from + second * 8 * MB, TOTAL);
      }
    };
    run(1 * MB, 12);
    expect(estimate()).toBe("about 3 min");
    wait(600);
    run(97 * MB, 14);
    expect(estimate()).toBe("about 3 min");
  });
});

describe("a download queued behind another", () => {
  const store = useOnDeviceDownloadsStore.getState;
  const line = (): string => {
    const { downloads } = store();
    const download = downloads.get(MODEL);
    return download ? downloadingLine(download, Date.now(), downloads.values()) : "";
  };
  // Seconds in which the other one gets 5 MB each and this one what it is given; every line it showed, repeats left out.
  const pass = (
    seconds: number,
    bytesPerSecond: number | ((second: number) => number),
    otherPerSecond = 5 * MB,
  ): string[] => {
    const shown: string[] = [];
    for (let second = 0; second < seconds; second += 1) {
      jest.setSystemTime(Date.now() + 1000);
      const count = (model: string): number => store().downloads.get(model)?.completed ?? 0;
      store().setProgress(OTHER, count(OTHER) + otherPerSecond, 100_000 * MB);
      const bytes = typeof bytesPerSecond === "number" ? bytesPerSecond : bytesPerSecond(second);
      store().setProgress(MODEL, count(MODEL) + bytes, 100_000 * MB);
      const word = line().split(" ")[0] ?? "";
      if (shown[shown.length - 1] !== word) shown.push(word);
    }
    return shown;
  };

  beforeEach(() => {
    jest.useFakeTimers({ now: 1_000_000 });
    store().begin(OTHER);
    store().begin(MODEL);
  });
  afterEach(() => {
    store().clear(OTHER);
    store().clear(MODEL);
    jest.useRealTimers();
  });

  it("says that it waits, until it really gets going", () => {
    expect(pass(30, 0.01 * MB)).toEqual(["Downloading", "Waiting"]);
    expect(line()).toBe("Waiting for another download");
    expect(pass(30, 8 * MB)).toEqual(["Waiting", "Downloading"]);
  });

  it("does not flip back and forth at any speed", () => {
    for (const speed of [0.03, 0.045, 0.05, 0.055, 0.07, 0.09, 0.1, 0.12]) {
      store().begin(MODEL);
      expect(pass(240, speed * MB).length).toBeLessThanOrEqual(2);
    }
    store().begin(MODEL);
    expect(pass(600, (second) => (second % 80 < 40 ? 0.04 : 0.07) * MB)).toEqual(["Downloading", "Waiting"]);
  });

  it("does not call a slow one waiting, not even after a stall", () => {
    expect(pass(120, 0.4 * MB)).toEqual(["Downloading"]);
    expect(pass(60, 0)).toEqual(["Downloading", "Waiting"]);
    expect(pass(60, 0.4 * MB)).toEqual(["Waiting", "Downloading"]);
  });

  it("counts from where a retry starts over when the files it had are gone", () => {
    store().setProgress(MODEL, 2000 * MB, 100_000 * MB);
    store().setFailed(MODEL, "offline");
    store().begin(MODEL);
    store().setProgress(MODEL, 0, 100_000 * MB);
    expect(store().downloads.get(MODEL)?.startedAt).toBeNull();
    expect(pass(60, 5 * MB)).toEqual(["Downloading"]);
    expect(line()).toContain("about 6 hr");
  });

  it("does not wait for one that is not moving either", () => {
    expect(pass(30, 0, 0)).toEqual(["Downloading"]);
    store().setPaused(OTHER);
    expect(line()).toContain("Downloading");
  });
});
