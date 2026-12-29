import type { CloudModel } from "@/modules/models/api/models";
import { APPLE_INTELLIGENCE_MODEL } from "@/lib/onDevice/appleIntelligence";
import { useLocalModelNamesStore } from "@/lib/stores/localModelNames.store";
import { confirmSteps, isActive, localModelCount, openingTab, partitionModels, resumeKind, toggleFilter } from "@/modules/models/lib/modelPicker";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

function download(overrides: Partial<OnDeviceDownload> = {}): OnDeviceDownload {
  return { completed: 1, total: 2, hasFailed: false, isPaused: false, startedAt: 0, startCompleted: 0, ...overrides };
}

describe("partitionModels", () => {
  it("keeps the models on this device apart from the cloud ones, each in order", () => {
    const models: CloudModel[] = [{ name: "glm-5.2" }, { name: "qwen3.5:2b", isOnDevice: true }, { name: "kimi-k3" }];
    expect(partitionModels(models)).toEqual({
      cloud: [{ name: "glm-5.2" }, { name: "kimi-k3" }],
      local: [{ name: "qwen3.5:2b", isOnDevice: true }],
    });
  });
});

describe("localModelCount", () => {
  it("counts what is installed, and Apple Intelligence only when nothing else is", () => {
    const apple: CloudModel = { name: APPLE_INTELLIGENCE_MODEL, isOnDevice: true };
    const qwen: CloudModel = { name: "qwen3.5:2b", isOnDevice: true };
    const count = (models: CloudModel[], isAppleReady: boolean): number =>
      localModelCount(partitionModels(models).local, isAppleReady);
    expect(count([apple, qwen], true)).toBe(1);
    expect(count([apple], true)).toBe(1);
    expect(count([], false)).toBe(0);
  });
});

describe("isActive", () => {
  beforeEach(() =>
    useLocalModelNamesStore.setState({ names: ["gpt-oss:20b"] }),
  );
  afterEach(() => useLocalModelNamesStore.setState({ names: [] }));

  it("checks only the side in use when a model is local and on the cloud", () => {
    expect(isActive("gpt-oss:20b", "gpt-oss:20b", null)).toBe(true);
    expect(isActive("gpt-oss:20b-cloud", "gpt-oss:20b", null)).toBe(false);
    expect(isActive("gpt-oss:20b-cloud", "gpt-oss:20b-cloud", null)).toBe(true);
    expect(isActive("gpt-oss:20b", "gpt-oss:20b-cloud", null)).toBe(false);
  });

  it("still matches a cloud model however the chat spelled it, and a row being confirmed", () => {
    expect(isActive("glm-5.2", "glm-5.2:cloud", null)).toBe(true);
    expect(isActive("glm-5.2", undefined, "glm-5.2")).toBe(true);
    expect(isActive("glm-5.2", undefined, null)).toBe(false);
  });
});

describe("openingTab", () => {
  const base = { requested: null, isActiveOnDevice: false, hasRemovedModel: false, isOnDeviceEnabled: true } as const;
  it("opens on the tab that was asked for", () => {
    expect(openingTab({ ...base, requested: "local" })).toBe("local");
    expect(openingTab({ ...base, requested: "cloud", isActiveOnDevice: true })).toBe("cloud");
  });
  it("opens where the model in use lives, or where a removed one was", () => {
    expect(openingTab(base)).toBe("cloud");
    expect(openingTab({ ...base, isActiveOnDevice: true })).toBe("local");
    expect(openingTab({ ...base, hasRemovedModel: true })).toBe("local");
  });
  it("never opens on Local where on-device models can't run", () => {
    expect(openingTab({ ...base, requested: "local", isOnDeviceEnabled: false })).toBe("cloud");
    expect(openingTab({ ...base, isActiveOnDevice: true, isOnDeviceEnabled: false })).toBe("cloud");
  });
});

describe("toggleFilter", () => {
  it("adds a filter that is off and removes one that is on, keeping the others", () => {
    expect(toggleFilter(["vision"], "usage")).toEqual(["vision", "usage"]);
    expect(toggleFilter(["vision", "usage"], "vision")).toEqual(["usage"]);
  });
});

describe("resumeKind", () => {
  it("downloads damaged files again and carries on from anything else", () => {
    const damaged = download({ hasFailed: true, errorMessage: "The files of gemma4:e2b are damaged. Remove it." });
    expect(resumeKind(damaged)).toBe("redownload");
    expect(resumeKind(download({ isPaused: true }))).toBe("pull");
    expect(resumeKind(undefined)).toBe("pull");
  });
});

describe("confirmSteps", () => {
  it("removes every model a card's swipe holds", () => {
    const models: CloudModel[] = [{ name: "qwen3.5:2b" }, { name: "qwen3.5:4b" }];
    expect(confirmSteps({ kind: "remove", models })).toEqual([
      { op: "remove", model: "qwen3.5:2b" },
      { op: "remove", model: "qwen3.5:4b" },
    ]);
  });
  it("cancels one download, or starts one", () => {
    expect(confirmSteps({ kind: "cancel", model: "gemma4:e2b", completedBytes: 10 })).toEqual([
      { op: "cancel", model: "gemma4:e2b" },
    ]);
    const entry = { model: "gemma4:e2b", bytes: 100, capabilities: [] };
    expect(confirmSteps({ kind: "download", entry, installedBytes: null })).toEqual([{ op: "pull", model: "gemma4:e2b" }]);
  });
  it("does nothing with no dialog open", () => {
    expect(confirmSteps(null)).toEqual([]);
  });
});
