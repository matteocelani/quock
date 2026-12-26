import { estimateTimeLeft } from "@/modules/models/lib/downloadStatus";
import { useOnDeviceDownloadsStore } from "@/modules/models/stores/onDeviceDownloads.store";

const MODEL = "qwen3.5:0.8b-mlx-bf16";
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
});
