import { pretendMac } from "@/lib/device/testMac";
import {
  classifyDownloadError,
  describeNoMatches,
  downloadPercent,
  formatProgressBytes,
  groupLocalModels,
  formatModelBytes,
  splitModelName,
} from "@/modules/models/lib/localModels";

const GB = 1024 ** 3;

describe("splitModelName", () => {
  it("drops the on-device build suffix from the tag", () => {
    expect(splitModelName("qwen3.5:2b-mlx-bf16")).toEqual({ family: "qwen3.5", tag: "2b" });
    expect(splitModelName("gemma4:e2b-mlx")).toEqual({ family: "gemma4", tag: "e2b" });
  });
  it("keeps a cloud tag and ignores the cloud suffix", () => {
    expect(splitModelName("gemma4:31b")).toEqual({ family: "gemma4", tag: "31b" });
    expect(splitModelName("glm-5.2:cloud")).toEqual({ family: "glm-5.2", tag: "" });
  });
});

describe("groupLocalModels", () => {
  it("groups sizes by family, smallest first", () => {
    const groups = groupLocalModels([
      { name: "qwen3.5:2b-mlx-bf16", bytes: 2 },
      { name: "gemma4:e2b-mlx-bf16", bytes: 4 },
      { name: "qwen3.5:0.8b-mlx-bf16", bytes: 1 },
    ]);
    expect(groups.map((g) => g.family)).toEqual(["qwen3.5", "gemma4"]);
    expect(groups[0]?.sizes.map((s) => s.label)).toEqual(["0.8b", "2b"]);
  });
});

describe("classifyDownloadError", () => {
  it("recognises both stores' storage wording", () => {
    expect(classifyDownloadError("This model needs 4.2 GB of free storage and 1.1 GB is available.")).toBe("storage");
    expect(classifyDownloadError("Not enough storage: 900 MB needed, 100 MB free.")).toBe("storage");
    expect(classifyDownloadError("Not enough storage to finish the download.")).toBe("storage");
  });
  it("recognises a build the engine refused, whatever its reason says", () => {
    expect(classifyDownloadError("kev:latest cannot run on this device: its architecture is not supported yet.")).toBe("unsupported");
    expect(classifyDownloadError("kev:latest cannot run on this device: its tensors are damaged.")).toBe("unsupported");
    expect(classifyDownloadError("kev:latest has no build that runs on this device. Pick a tag ending in -mlx.")).toBe("unsupported");
  });
  it("recognises damaged files and falls back to other", () => {
    expect(classifyDownloadError("The files of qwen3.5:2b are damaged. Remove the model and download it again.")).toBe("damaged");
    expect(classifyDownloadError("timeout")).toBe("other");
    expect(classifyDownloadError(undefined)).toBe("other");
  });
});

describe("download wording", () => {
  it("computes a clamped percent", () => {
    expect(downloadPercent(5, 10)).toBe(50);
    expect(downloadPercent(1, 0)).toBe(0);
    expect(downloadPercent(11, 10)).toBe(100);
  });
  it("shares the unit when both sides match", () => {
    expect(formatProgressBytes(4.3 * GB, 10.2 * GB)).toBe("4.3 of 10.2 GB");
  });
});

describe("formatModelBytes", () => {
  it("uses GB with one decimal down to a tenth of a gigabyte, MB below", () => {
    expect(formatModelBytes(3.9 * GB)).toBe("3.9 GB");
    expect(formatModelBytes(700 * 1024 ** 2)).toBe("0.7 GB");
    expect(formatModelBytes(80 * 1024 ** 2)).toBe("80 MB");
  });

  it("counts as Ollama does on the Mac", () => {
    const restore = pretendMac();
    expect([5.3e9, 522_653_767, 1].map(formatModelBytes)).toEqual(["5.3 GB", "523 MB", "1 MB"]);
    expect(formatProgressBytes(18e6, 271e6)).toBe("18 of 271 MB");
    restore();
  });
});

describe("describeNoMatches", () => {
  it("names both lists while a search spans them", () => {
    expect(describeNoMatches("llama", [], true)).toBe("Nothing on this iPhone or on Ollama Cloud\nis named “llama”.");
  });
  it("names the filter that leaves nothing", () => {
    expect(describeNoMatches("", ["Sees images", "Lower usage"], false)).toBe(
      "No cloud model matches Sees images and Lower usage.",
    );
    expect(describeNoMatches("kimi", ["Sees images"], false)).toBe("No model named “kimi”\nmatches Sees images.");
    // The name may well exist: with a filter on, no list was searched whole.
    expect(describeNoMatches("qwen", ["Lower usage"], true)).toBe("No model named “qwen”\nmatches Lower usage.");
    expect(describeNoMatches("zzz", [], false)).toBe("No model is named “zzz”.");
  });
});
