import { Linking } from "react-native";
import { pretendMac } from "@/lib/device/testMac";
import { getOllama, lookForOllamaApp, openOllamaApp, recheckOllama } from "@/lib/ollama/ollamaApp";
import { checkOllama } from "@/lib/ollama/connection";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";

jest.mock("@/lib/ollama/connection", () => ({ checkOllama: jest.fn(() => Promise.resolve()) }));

async function settle(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve));
}

describe("the Ollama app", () => {
  let restore: () => void;
  let openURL: jest.SpyInstance;

  beforeEach(() => {
    restore = pretendMac();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    useOllamaStore.getState().reset();
    useOllamaStore.setState({ isAppInstalled: null });
  });
  afterEach(() => {
    restore();
    jest.restoreAllMocks();
  });

  it("is starting once it was asked to open", async () => {
    useOllamaStore.setState({ phase: "stopped" });
    openOllamaApp();
    await settle();
    expect(openURL).toHaveBeenCalledWith("ollama://");
    expect(useOllamaStore.getState().openedAt).not.toBeNull();
  });

  it("is not starting when it already answers, or when it could not be opened", async () => {
    useOllamaStore.setState({ phase: "tooOld" });
    openOllamaApp();
    await settle();
    expect(useOllamaStore.getState().openedAt).toBeNull();
    useOllamaStore.setState({ phase: "stopped" });
    openURL.mockRejectedValue(new Error("no handler"));
    openOllamaApp();
    await settle();
    expect(useOllamaStore.getState().openedAt).toBeNull();
  });

  it("forgets a slow start when looked for again", () => {
    useOllamaStore.setState({ openedAt: 1 });
    recheckOllama();
    expect(useOllamaStore.getState().openedAt).toBeNull();
  });

  it("is fetched from its own page, in the browser", () => {
    getOllama();
    expect(openURL).toHaveBeenCalledWith("https://ollama.com/download");
  });

  it("is installed when the system can open it, and unknown when the system would not say", async () => {
    const canOpen = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(false);
    await lookForOllamaApp();
    expect(useOllamaStore.getState().isAppInstalled).toBe(false);
    canOpen.mockRejectedValue(new Error("not allowed"));
    useOllamaStore.setState({ isAppInstalled: null });
    await lookForOllamaApp();
    expect(useOllamaStore.getState().isAppInstalled).toBeNull();
  });

  it("came from a command line only when it answers now with no app to be found", async () => {
    const hadApp = (): boolean => useOllamaPrefsStore.getState().hadApp;
    const answers = (phase: "running" | "stopped"): void => {
      (checkOllama as jest.Mock).mockImplementationOnce(async () => useOllamaStore.setState({ phase }));
    };
    const canOpen = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(true);
    await lookForOllamaApp();
    expect(hadApp()).toBe(true);
    // Just moved to the Trash: the last look still says running.
    canOpen.mockResolvedValue(false);
    useOllamaStore.setState({ phase: "running" });
    answers("stopped");
    await lookForOllamaApp();
    expect(hadApp()).toBe(true);
    // At launch nothing was asked yet.
    useOllamaStore.setState({ phase: "unknown" });
    answers("running");
    await lookForOllamaApp();
    expect(hadApp()).toBe(false);
  });
});
