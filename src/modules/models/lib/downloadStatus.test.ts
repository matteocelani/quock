import {
  describeStoppedDownload,
  downloadingLine,
  downloadState,
  estimateTimeLeft,
  hasSpaceGrown,
  menuTitle,
  namedLine,
} from "@/modules/models/lib/downloadStatus";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

const GB = 1024 ** 3;
function download(overrides: Partial<OnDeviceDownload> = {}): OnDeviceDownload {
  return {
    completed: 4.3 * GB,
    total: 10.2 * GB,
    hasFailed: false,
    isPaused: false,
    startedAt: 0,
    startCompleted: 0,
    ...overrides,
  };
}

describe("namedLine", () => {
  it("names the size only when another line stands beside it", () => {
    expect(namedLine("0.8b", "Installing…", true)).toBe("Installing…");
    expect(namedLine("0.8b", "Installing…", false)).toBe("0.8b · Installing…");
  });
  it("leaves alone a line that names its model", () => {
    const line = "The files of qwen3.5:2b are damaged.";
    expect(namedLine("2b", line, false)).toBe(line);
  });
});

describe("estimateTimeLeft", () => {
  it("works the time left out of this run's own pace", () => {
    // 4.3 GB in 600 s leaves 5.9 GB: 823 s, about 14 min.
    expect(estimateTimeLeft(download(), 600_000)).toBe("about 14 min");
  });
  it("says nothing until there is a pace to go on", () => {
    expect(estimateTimeLeft(download(), 2_000)).toBeNull();
    expect(estimateTimeLeft(download({ startCompleted: 4.3 * GB }), 600_000)).toBeNull();
    expect(estimateTimeLeft(download({ completed: 10.2 * GB }), 600_000)).toBeNull();
  });
  it("waits for enough data, not only for time", () => {
    // Seen on an iPhone: a slow first second made ten gigabytes look like seventeen hours.
    const slowStart = download({ completed: 1_000_000_000, startCompleted: 999_200_000 });
    expect(estimateTimeLeft(slowStart, 15_000)).toBeNull();
    expect(estimateTimeLeft(download({ startCompleted: 4.3 * GB - 100_000_000 }), 6_000)).toBeNull();
  });
  it("counts only what this run downloaded, so a resumed pull does not look fast", () => {
    expect(estimateTimeLeft(download({ startCompleted: 3.3 * GB }), 600_000)).toBe("about 59 min");
  });
});

describe("downloadingLine", () => {
  it("reads the design's line", () => {
    expect(downloadingLine(download(), 600_000)).toBe("Downloading · 4.3 of 10.2 GB · about 14 min");
  });
  it("says it installs once everything is in", () => {
    expect(downloadingLine(download({ completed: 10.2 * GB }), 600_000)).toBe("Installing…");
    expect(downloadingLine(download({ completed: 10.19 * GB }), 600_000)).toContain("Downloading");
  });
  it("drops the estimate it cannot make", () => {
    expect(downloadingLine(download(), 1_000)).toBe("Downloading · 4.3 of 10.2 GB");
    expect(downloadingLine(download({ total: 0 }), 1_000)).toBe("Starting download…");
  });
});

describe("describeStoppedDownload", () => {
  it("words a lost connection and offers to resume", () => {
    expect(describeStoppedDownload("gemma4:e2b-mlx-bf16", download({ hasFailed: true }))).toEqual({
      kind: "other",
      text: "Connection lost at 4.3 of 10.2 GB.",
      actionLabel: "Resume",
    });
  });
  it("names no amount for a download closed before its first file", () => {
    const empty = download({ completed: 0, isPaused: true });
    expect(describeStoppedDownload("gemma4:e2b", empty).text).toBe("Download paused.");
    expect(describeStoppedDownload("gemma4:e2b", { ...empty, isPaused: false, hasFailed: true }).text).toBe("Connection lost.");
    expect(describeStoppedDownload("gemma4:e2b", empty, "e2b").text).toBe("e2b paused.");
    expect(menuTitle("gemma4:e2b", empty, 0)).toBe("gemma4:e2b · 10.2 GB");
    expect(menuTitle("gemma4:e2b", { ...empty, total: 0 }, 0)).toBe("gemma4:e2b");
    expect(downloadingLine({ ...empty, isPaused: false }, 1_000)).toBe("Downloading · 10.2 GB");
  });
  it("says a full disk in one line, whichever platform wrote it", () => {
    const ios = "This model needs 4.2 GB of free storage and 1.1 GB is available.";
    const stopped = describeStoppedDownload("gemma4:e2b", download({ hasFailed: true, errorMessage: ios }));
    expect(stopped.kind).toBe("storage");
    expect(stopped.text).toBe("Needs 4.2 GB of storage. 1.1 GB is free.");
    const android = "Not enough storage: 900 MB needed, 100 MB free.";
    expect(describeStoppedDownload("gemma4:e2b", download({ hasFailed: true, errorMessage: android })).text).toBe(
      "Needs 900 MB of storage. 100 MB is free.",
    );
  });
  it("names the size inside a full disk's line beside another one, where a prefix would wrap it", () => {
    const errorMessage = "This model needs 4.2 GB of free storage and 1.1 GB is available.";
    const { text } = describeStoppedDownload("gemma4:e2b", download({ hasFailed: true, errorMessage }), "e2b");
    expect(text).toBe("e2b needs 4.2 GB. 1.1 GB is free.");
    expect(namedLine("e2b", text, false)).toBe(text);
  });
  it("still says a full disk when the sentence is one it does not know", () => {
    const stopped = describeStoppedDownload("gemma4:e2b", download({ hasFailed: true, errorMessage: "Not enough free storage on disk" }));
    expect(stopped).toMatchObject({ kind: "storage", text: "Not enough free storage." });
  });
  it("words damaged files in the design's register", () => {
    const stopped = describeStoppedDownload(
      "gemma4:e2b-mlx-bf16",
      download({ hasFailed: true, errorMessage: "The files of gemma4:e2b are damaged. Remove it." }),
    );
    expect(stopped).toEqual({
      kind: "damaged",
      text: "The files of gemma4:e2b are damaged.",
      actionLabel: "Download Again",
    });
  });
  it("offers no way to resume a build the engine refused", () => {
    const refused = download({
      hasFailed: true,
      errorMessage: "gemma4:e2b-mlx-bf16 cannot run on this device: its architecture is not supported yet.",
    });
    expect(describeStoppedDownload("gemma4:e2b-mlx-bf16", refused)).toEqual({
      kind: "unsupported",
      text: "Quock can’t run gemma4:e2b yet.",
    });
    expect(downloadState(refused)).toBe("unsupported");
  });
  it("tells a pause from a failure", () => {
    expect(describeStoppedDownload("gemma4:e2b", download({ isPaused: true })).text).toBe(
      "Download paused at 4.3 of 10.2 GB.",
    );
  });
});

describe("menuTitle", () => {
  it("shows progress while downloading and the size once installed", () => {
    expect(menuTitle("gemma4:e2b-mlx-bf16", download(), 0)).toBe("gemma4:e2b · 4.3 of 10.2 GB");
    expect(menuTitle("qwen3.5:0.8b-mlx-bf16", undefined, 0.7 * GB)).toBe("qwen3.5:0.8b · 0.7 GB");
  });
});

describe("hasSpaceGrown", () => {
  it("tries again only once the space grew by the threshold", () => {
    expect(hasSpaceGrown(1.1 * GB, 1.15 * GB, 0.1 * GB)).toBe(false);
    expect(hasSpaceGrown(1.1 * GB, 5.3 * GB, 0.1 * GB)).toBe(true);
    expect(hasSpaceGrown(1.1 * GB, 0.9 * GB, 0.1 * GB)).toBe(false);
  });
});

describe("downloadState", () => {
  it("tells a running, a stopped and the two failures that a plain resume cannot fix", () => {
    const storage = download({ hasFailed: true, errorMessage: "This model needs 4.2 GB of free storage and 1.1 GB is available." });
    const damaged = download({ hasFailed: true, errorMessage: "The files of gemma4:e2b are damaged. Remove the model and download it again." });
    expect(downloadState(storage)).toBe("storage");
    expect(downloadState(damaged)).toBe("damaged");
    expect(downloadState(download())).toBe("downloading");
    expect(downloadState(download({ isPaused: true }))).toBe("stopped");
    expect(downloadState(download({ hasFailed: true, errorMessage: "timeout" }))).toBe("stopped");
  });
});
