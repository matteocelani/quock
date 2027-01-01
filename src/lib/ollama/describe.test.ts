import { describeOllama, type OllamaFacts } from "@/lib/ollama/describe";

const FACTS: OllamaFacts = {
  phase: "unknown",
  checkingSince: 1000,
  openedAt: null,
  isAppInstalled: null,
  hasSeenOllama: false,
};

describe("describeOllama", () => {
  it("says nothing about a check until it takes a while", () => {
    expect(describeOllama(FACTS, 1000)).toMatchObject({ status: "checking", changesAt: 1600 });
    expect(describeOllama(FACTS, 1600)).toMatchObject({ status: "looking", changesAt: null });
  });

  it("waits for nothing before a check starts, or every screen off the Mac would render on a timer", () => {
    expect(describeOllama({ ...FACTS, checkingSince: null }, 1000)).toMatchObject({ status: "checking", changesAt: null });
  });

  it("never says an Ollama it has seen is not installed", () => {
    const stopped = { ...FACTS, phase: "stopped" } as const;
    expect(describeOllama(stopped, 0).status).toBe("notInstalled");
    expect(describeOllama({ ...stopped, hasSeenOllama: true }, 0)).toMatchObject({ status: "notRunning", canOpen: false });
    expect(describeOllama({ ...stopped, isAppInstalled: true }, 0)).toMatchObject({ status: "notRunning", canOpen: true });
  });

  it("waits for an app that was just opened, then calls it slow", () => {
    const opened = { ...FACTS, phase: "stopped", isAppInstalled: true, openedAt: 5000 } as const;
    expect(describeOllama(opened, 6000)).toMatchObject({ status: "starting", changesAt: 25_000 });
    expect(describeOllama(opened, 25_000).status).toBe("slowToStart");
    expect(describeOllama({ ...opened, phase: "running" }, 6000).status).toBe("running");
  });
});
