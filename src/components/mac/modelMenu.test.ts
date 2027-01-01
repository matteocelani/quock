import {
  macModelItemId,
  macModelMenu,
  type MacLocalModel,
  type MacModelMenuInput,
  readMacModelItem,
} from "@/components/mac/modelMenu";
import { pretendMac } from "@/lib/device/testMac";
import type { MacMenuItem } from "@/lib/mac/types";

const local = (name: string, isLoaded = false): MacLocalModel => ({ name, bytes: 5.3e9, isLoaded });
const BASE: MacModelMenuInput = {
  selectedName: null,
  local: [local("gemma4:12b"), local("gemma4:12b-mlx")],
  recommended: ["gpt-oss:20b", "kimi-k2.6"],
  cloud: ["gpt-oss:20b", "kimi-k2.6", "glm-5.2"],
  apple: "notEligible",
  ollama: "running",
  canOpenOllama: true,
  cloudHold: null,
  isOffline: false,
  isManageShown: true,
  downloadLine: null,
};

const menu = (input: Partial<MacModelMenuInput> = {}): MacMenuItem[] => macModelMenu({ ...BASE, ...input });
const titles = (items: readonly MacMenuItem[] | undefined): (string | undefined)[] => (items ?? []).map((i) => i.title);
const here = (input?: Partial<MacModelMenuInput>): readonly MacMenuItem[] => menu(input)[0]?.children ?? [];
const cloud = (input?: Partial<MacModelMenuInput>): readonly MacMenuItem[] => menu(input)[1]?.children ?? [];

let restore: () => void;
beforeEach(() => {
  restore = pretendMac();
});
afterEach(() => restore());

describe("macModelMenu", () => {
  it("has one section for this Mac, one for the cloud, and Manage Models where it leads somewhere", () => {
    expect(titles(menu())).toEqual(["On This Mac", "Ollama Cloud", undefined]);
    expect(titles(menu()[2]?.children)).toEqual(["Download a Model…", "Manage Models…"]);
    expect(titles(menu({ ollama: "notRunning" })[2]?.children)).toEqual(["Manage Models…"]);
    // Once only: with no models it stands where they would.
    expect(titles(menu({ local: [] })[2]?.children)).toEqual(["Manage Models…"]);
    expect(menu({ isManageShown: false })).toHaveLength(2);
  });

  it("says under Manage Models what downloads", () => {
    const manage = (downloadLine: string | null): MacMenuItem | undefined => menu({ downloadLine })[2]?.children?.at(-1);
    expect(manage("Downloading qwen3:14b · 66%")?.subtitle).toBe("Downloading qwen3:14b · 66%");
    expect(manage(null)).not.toHaveProperty("subtitle");
  });

  it("tells two builds of one model apart and checks only the chosen one", () => {
    const items = here({ selectedName: "gemma4:12b-mlx" });
    expect(items.map((i) => [i.title, i.isChecked])).toEqual([
      ["gemma4:12b", false],
      ["gemma4:12b-mlx", true],
    ]);
  });

  it("puts a model in memory first and says so", () => {
    const items = here({ local: [local("new:4b"), local("old:4b", true)] });
    expect(items.map((i) => [i.title, i.subtitle])).toEqual([
      ["old:4b", "5.3 GB · In memory"],
      ["new:4b", "5.3 GB"],
    ]);
  });

  it("moves the ninth model and those after it one level down", () => {
    const items = here({ local: Array.from({ length: 11 }, (_, i) => local(`m${i}:1b`)) });
    expect(items).toHaveLength(9);
    expect(items[8]?.title).toBe("More on This Mac");
    expect(titles(items[8]?.children)).toEqual(["m8:1b", "m9:1b", "m10:1b"]);
  });

  it("offers the way to the first model where there is none", () => {
    expect(titles(here({ local: [] }))).toEqual(["Download a Model…"]);
    expect(titles(here({ local: [], apple: "available" }))).toEqual(["Apple Intelligence", "Download a Model…"]);
  });

  it("lists nothing it cannot run while Ollama is away, and offers what brings it back", () => {
    expect(titles(here({ ollama: "notInstalled" }))).toEqual(["Get Ollama…"]);
    expect(titles(here({ ollama: "notRunning" }))).toEqual(["Open Ollama"]);
    expect(titles(here({ ollama: "notRunning", canOpenOllama: false }))).toEqual(["Check for Ollama Again"]);
    expect(titles(here({ ollama: "starting" }))).toEqual([]);
  });

  it("shows Apple Intelligence as the system has it", () => {
    expect(here({ local: [], apple: "off" })[0]).toMatchObject({ subtitle: "Turned off in System Settings" });
    expect(here({ local: [], apple: "preparing" })[0]).toMatchObject({ subtitle: "Getting ready", isDisabled: true });
    expect(here({ ollama: "notRunning", apple: "available" })[0]).toMatchObject({ subtitle: "Built in" });
  });

  it("leads the cloud with the chosen model, then the recommended ones, then all of them", () => {
    const items = cloud({ selectedName: "glm-5.2" });
    expect(titles(items)).toEqual(["glm-5.2", "gpt-oss:20b", "kimi-k2.6", "All Cloud Models"]);
    expect(items[0]?.isChecked).toBe(true);
    expect(titles(items[3]?.children)).toEqual(["gpt-oss:20b", "kimi-k2.6", "glm-5.2"]);
  });

  it("says why the cloud is closed, and never offers a plan", () => {
    expect(titles(cloud({ cloudHold: "noConsent" }))).toEqual(["Review and Turn On…"]);
    expect(cloud({ cloudHold: "cloudOff" })).toEqual([{ title: "Turned Off in Ollama", isDisabled: true }]);
    expect(cloud({ cloudHold: "switchUnanswered" })).toEqual([{ id: "modelAction:turnCloudOn", title: "Turn On Cloud…" }]);
    expect(titles(cloud({ cloudHold: "signedOut" }))).toEqual(["Sign In to Use Cloud Models…"]);
    // The account Ollama holds is asked about, never signed in to in silence.
    expect(titles(cloud({ cloudHold: "accountChanged" }))).toEqual(["Switch Account…"]);
    expect(titles(cloud({ cloudHold: "accountUnchecked" }))).toEqual(["Check Your Account Again"]);
    // A stopped Ollama hides no list that is known.
    expect(titles(cloud({ cloudHold: "ollamaNotRunning" }))).toEqual(titles(cloud({})));
    expect(titles(cloud({ cloudHold: "ollamaNotRunning", cloud: [], recommended: [] }))).toEqual(["Ollama Isn't Running"]);
    expect(titles(cloud({ cloudHold: "checking", cloud: [], recommended: [] }))).toEqual(["Loading Models…"]);
    expect(titles(cloud({ cloud: [], isOffline: true }))).toEqual(["No Internet Connection"]);
    expect(titles(cloud({ cloud: [] }))).toEqual(["Loading Models…"]);
  });

  it("reads back what was chosen, a colon in the name included", () => {
    expect(readMacModelItem(macModelItemId("hf.co/a/b:Q4"))).toEqual({ kind: "model", name: "hf.co/a/b:Q4" });
    expect(readMacModelItem(here({ local: [] })[0]?.id ?? "")).toEqual({ kind: "action", action: "downloadModel" });
    expect(readMacModelItem("pinChat")).toBeNull();
  });
});
