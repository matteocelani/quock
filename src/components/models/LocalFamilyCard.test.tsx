import { render, screen } from "@testing-library/react-native";
import React from "react";
import type { SizeChipProps, StoppedNote } from "@/components/models/FamilyCard";
import { LocalFamilyCard } from "@/components/models/LocalFamilyCard";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

type StoppedNoteProps = React.ComponentProps<typeof StoppedNote>;

// Stand-ins: these import icons as ES modules, which Jest does not transform, or read the window.
jest.mock("lucide-react-native/icons/circle-check", () => "circle-check");
jest.mock("lucide-react-native/icons/circle-x", () => "circle-x");
jest.mock("lucide-react-native/icons/pause", () => "pause");
jest.mock("lucide-react-native/icons/rotate-cw", () => "rotate-cw");
jest.mock("lucide-react-native/icons/star", () => "star");
jest.mock("lucide-react-native/icons/trash-2", () => "trash-2");
jest.mock("lucide-react-native/icons/triangle-alert", () => "triangle-alert");
jest.mock("lucide-react-native/icons/wifi-off", () => "wifi-off");
jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
}));
const mockChip = jest.fn<void, [SizeChipProps]>();
const mockNote = jest.fn<void, [StoppedNoteProps]>();
jest.mock("@/components/models/FamilyCard", () => {
  const { Text } = jest.requireActual("react-native");
  const Line = ({ text, testID }: { text?: string; testID?: string }): React.ReactElement => <Text testID={testID}>{text}</Text>;
  return {
    FamilyCard: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
    SizeChip: (props: SizeChipProps): null => {
      mockChip(props);
      return null;
    },
    ChipStatus: Line,
    StoppedNote: (props: StoppedNoteProps): React.ReactElement => {
      mockNote(props);
      return <Line {...props} />;
    },
    CHIP_INDENT: 0,
  };
});
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> => new Proxy({}, { get: (_, name): string => String(name) }),
}));

const GB = 1_000_000_000;
const SMALL = "qwen3.5:0.8b";
const LARGE = "qwen3.5:4b";
const noop = (): void => undefined;

function download(overrides: Partial<OnDeviceDownload> = {}): OnDeviceDownload {
  return {
    completed: 0.5 * GB,
    total: 1.4 * GB,
    isPaused: false,
    hasFailed: false,
    startedAt: null,
    startCompleted: 0,
    ...overrides,
  };
}

const onUse = jest.fn();
const onResume = jest.fn();
function show(
  downloads: Record<string, OnDeviceDownload>,
  preparingName: string | null = null,
  activeName?: string,
): void {
  render(
    <LocalFamilyCard
      family="qwen3.5"
      sizes={[
        { model: SMALL, label: "0.8b", bytes: GB },
        { model: LARGE, label: "4b", bytes: 3 * GB },
      ]}
      activeName={activeName}
      preparingName={preparingName}
      downloads={new Map(Object.entries(downloads))}
      retryable={new Set([SMALL])}
      isDefaultMode={false}
      resolve={(name): never => ({ name }) as never}
      onUse={onUse}
      onSetDefault={noop}
      onRemove={noop}
      onResume={onResume}
      onPause={noop}
      onCancelDownload={noop}
      canPause
      openMenu={noop}
    />,
  );
}
const lineOf = (model: string): unknown =>
  screen.getByTestId(`model-download-status-${model.replace(/:/g, "-")}`).props.children;

describe("LocalFamilyCard's status lines", () => {
  it("leaves the only line without its size", () => {
    show({ [SMALL]: download() });
    expect(lineOf(SMALL)).toMatch(/^Downloading · /);
  });

  it("names the size on every line once two stand together", () => {
    const errorMessage = "This model needs 4.2 GB of free storage and 1.1 GB is available.";
    show({ [SMALL]: download(), [LARGE]: download({ hasFailed: true, errorMessage }) });
    expect(lineOf(SMALL)).toMatch(/^0\.8b · Downloading · /);
    expect(lineOf(LARGE)).toBe("4b needs 4.2 GB. 1.1 GB is free.");
  });

  it("names the size on a stopped line whose own words do not", () => {
    show({ [SMALL]: download({ hasFailed: true }), [LARGE]: download() });
    expect(lineOf(SMALL)).toMatch(/^0\.8b · Connection lost at /);
  });

  it("counts the line of a model being prepared", () => {
    show({ [SMALL]: download({ isPaused: true }) }, LARGE);
    expect(lineOf(SMALL)).toMatch(/^0\.8b paused at /);
    expect(screen.getByTestId("model-preparing").props.children).toBe("Preparing qwen3.5:4b for first use…");
  });
});

const failed = (errorMessage?: string): OnDeviceDownload => download({ hasFailed: true, errorMessage });
const STORAGE = failed("This model needs 4.2 GB of free storage and 1.1 GB is available.");
const DAMAGED = failed("The files of qwen3.5:0.8b are damaged. Remove the model and download it again.");
const REFUSED = failed("qwen3.5:0.8b cannot run on this device: its architecture is not supported yet.");
const CANCEL = "Cancel Download…";
const RESUME = "Resume Download";

describe("LocalFamilyCard's chips", () => {
  beforeEach(() => jest.clearAllMocks());

  // State, size shown, icon after the label, what a tap calls, the menu, and the note's icon, tint, action and retry.
  it.each([
    ["running", download(), "downloading", undefined, undefined, null, ["Pause Download", CANCEL], null],
    ["paused", download({ isPaused: true }), "stopped", undefined, undefined, "resume", [RESUME, CANCEL], ["pause", "labelSecondary", "Resume", undefined]],
    ["cut off", failed(), "stopped", undefined, undefined, "resume", [RESUME, CANCEL], ["wifi-off", "labelSecondary", "Resume", undefined]],
    ["out of storage", STORAGE, "storage", undefined, "triangle-alert", "resume", [RESUME, CANCEL], ["triangle-alert", "orange", expect.stringMatching(/^Open .+ Storage$/), "Try Again"]],
    ["damaged", DAMAGED, "damaged", "0.9 GB", "circle-x", "resume", [RESUME, CANCEL], ["circle-x", "destructive", "Download Again", undefined]],
    ["refused", REFUSED, "unsupported", undefined, "circle-x", null, [CANCEL], ["circle-x", "destructive", undefined, undefined]],
  ])("draws a download that is %s", (_name, entry, state, bytesLabel, icon, tap, menu, note) => {
    show({ [SMALL]: entry });
    const chip = mockChip.mock.calls[0]?.[0];
    expect(chip).toMatchObject({ label: "0.8b", state, percent: 35 });
    expect(chip?.bytesLabel).toBe(bytesLabel);
    expect((chip?.trailing as React.ReactElement<{ icon: string }> | undefined)?.props.icon).toBe(icon);
    expect(chip?.actions?.map(({ label }) => label)).toEqual(menu);
    chip?.onPress?.();
    expect(onResume.mock.calls).toEqual(tap === "resume" ? [[SMALL]] : []);
    expect(onUse).not.toHaveBeenCalled();
    const shown = mockNote.mock.calls[0]?.[0];
    expect(shown ? [shown.icon, shown.tint, shown.actionLabel, shown.retry?.label] : null).toEqual(note);
  });

  it.each([
    ["plain", undefined, null],
    ["selected", SMALL, null],
    ["preparing", SMALL, SMALL],
    ["preparing", undefined, SMALL],
  ])("draws a model that is here as %s", (state, activeName, preparingName) => {
    show({}, preparingName, activeName);
    const chip = mockChip.mock.calls[0]?.[0];
    expect(chip).toMatchObject({ state, percent: 0, bytesLabel: "0.9 GB" });
    expect(chip?.trailing).toBeUndefined();
    expect(chip?.actions?.map(({ label }) => label)).toEqual(["Use", "Set as Default", "Remove “0.8b”…"]);
    chip?.onPress?.();
    expect(onUse).toHaveBeenCalledWith({ name: SMALL });
  });
});
