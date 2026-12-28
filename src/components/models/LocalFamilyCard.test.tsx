import { render, screen } from "@testing-library/react-native";
import React from "react";
import { LocalFamilyCard } from "@/components/models/LocalFamilyCard";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

// Stand-ins: these import icons as ES modules, which Jest does not transform, or read the window.
jest.mock("lucide-react-native/icons/circle-check", () => (): null => null);
jest.mock("lucide-react-native/icons/circle-x", () => (): null => null);
jest.mock("lucide-react-native/icons/pause", () => (): null => null);
jest.mock("lucide-react-native/icons/rotate-cw", () => (): null => null);
jest.mock("lucide-react-native/icons/star", () => (): null => null);
jest.mock("lucide-react-native/icons/trash-2", () => (): null => null);
jest.mock("lucide-react-native/icons/triangle-alert", () => (): null => null);
jest.mock("lucide-react-native/icons/wifi-off", () => (): null => null);
jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
}));
jest.mock("@/components/models/FamilyCard", () => {
  const { Text } = jest.requireActual("react-native");
  const Line = ({ text, testID }: { text?: string; testID?: string }): React.ReactElement => <Text testID={testID}>{text}</Text>;
  return {
    FamilyCard: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
    SizeChip: (): null => null,
    ChipStatus: Line,
    StoppedNote: Line,
    CHIP_INDENT: 0,
  };
});
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> => new Proxy({}, { get: (): string => "#000000" }),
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

function show(downloads: Record<string, OnDeviceDownload>, preparingName: string | null = null): void {
  render(
    <LocalFamilyCard
      family="qwen3.5"
      sizes={[
        { model: SMALL, label: "0.8b", bytes: GB },
        { model: LARGE, label: "4b", bytes: 3 * GB },
      ]}
      activeName={undefined}
      preparingName={preparingName}
      downloads={new Map(Object.entries(downloads))}
      retryable={undefined}
      isDefaultMode={false}
      resolve={(name): never => ({ name }) as never}
      onUse={noop}
      onSetDefault={noop}
      onRemove={noop}
      onResume={noop}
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
