import { Linking } from "react-native";
import { pretendMac } from "@/lib/device/testMac";
import { getOllama, lookForOllamaApp, openOllamaApp, recheckOllama } from "@/lib/ollama/ollamaApp";
import { checkOllama } from "@/lib/ollama/connection";
import { useOllamaStore } from "@/lib/stores/ollama.store";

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

  it("looks for Ollama again when the app is missing, as one just moved to the Trash still runs on record", async () => {
    const canOpen = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(true);
    (checkOllama as jest.Mock).mockClear();
    await lookForOllamaApp();
    expect(checkOllama).not.toHaveBeenCalled();
    canOpen.mockResolvedValue(false);
    await lookForOllamaApp();
    expect(checkOllama).toHaveBeenCalledTimes(1);
  });
});
