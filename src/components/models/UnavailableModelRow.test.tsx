import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { LibraryFamilyCard } from "@/components/models/LibraryFamilyCard";
import {
  UnavailableModelRow,
  unavailableRows,
} from "@/components/models/UnavailableModelRow";
import type { LibrarySize } from "@/modules/models/lib/localLibrary";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

jest.mock("lucide-react-native/icons/arrow-down", () => (): null => null);
jest.mock("lucide-react-native/icons/arrow-up-right", () => (): null => null);
jest.mock("lucide-react-native/icons/check", () => (): null => null);
jest.mock("lucide-react-native/icons/chevron-right", () => (): null => null);
jest.mock("lucide-react-native/icons/chevrons-up-down", () => (): null => null);
jest.mock("lucide-react-native/icons/circle-x", () => (): null => null);
// The chip's long-press menu brings the sheet's whole overlay stack, which these tests never open.
jest.mock("@/components/models/ChipMenu", () => ({
  useAnchorRef: (): { current: null } => ({ current: null }),
}));
jest.mock("@/components/models/ProviderLogo", () => ({
  ProviderLogo: "ProviderLogo",
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> =>
    new Proxy({}, { get: (): string => "#000000" }),
}));
jest.mock("@/lib/device/textScale", () => ({
  useTextScale: (): { isLarge: boolean } => ({ isLarge: false }),
}));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): { window: { width: number } } => ({ window: { width: 402 } }),
}));
jest.mock("@/lib/hooks/useHaptics", () => ({
  useHaptics: (): Record<string, () => void> => ({
    light: jest.fn(),
    medium: jest.fn(),
  }),
}));

describe("a model that cannot be downloaded", () => {
  it("is one row read with its reason, dimmed and not a button", () => {
    const [item] = unavailableRows([{ family: "llama3.2", reason: "noBuild" }]);
    if (item === undefined) throw new Error("Expected a row");
    render(<UnavailableModelRow item={item} />);
    const row = screen.getByTestId("model-unavailable-llama3.2");
    expect(row.props).toMatchObject({
      accessible: true,
      accessibilityState: { disabled: true },
      accessibilityLabel: expect.stringMatching(
        /^llama3\.2, Not available for \w+$/,
      ),
    });
    expect(screen.UNSAFE_getByType("ProviderLogo" as never).props).toMatchObject({ provider: { id: "meta" } });
    expect(row.props.accessibilityRole).toBeUndefined();
    expect(row.props.onClick).toBeUndefined();
  });
});

describe("a family that can be downloaded", () => {
  const onRequestDownload = jest.fn<void, [LibrarySize]>();
  const fits: LibrarySize = {
    model: "qwen3.5:2b-mlx-bf16",
    label: "2b",
    bytes: 4e9,
    isFit: true,
  };
  const tooBig: LibrarySize = {
    model: "qwen3.5:4b-mlx-bf16",
    label: "4b",
    bytes: 9e9,
    isFit: false,
  };
  const onResume = jest.fn<void, [string]>();
  const card = (
    checkingModel: string | null,
    downloads: ReadonlyMap<string, OnDeviceDownload> = new Map(),
    installedNames: ReadonlySet<string> = new Set(),
    unfit: LibrarySize = tooBig,
  ): React.ReactElement => (
    <LibraryFamilyCard
      card={{ family: "qwen3.5", sizes: [fits, unfit], hidden: [] }}
      installedNames={installedNames}
      downloads={downloads}
      checkingModel={checkingModel}
      onRequestDownload={onRequestDownload}
      onResume={onResume}
    />
  );
  beforeEach(() => jest.clearAllMocks());

  it("asks for the size that fits; the one too big shows its size and does nothing", () => {
    render(card(null));
    fireEvent.press(screen.getByTestId("model-download-qwen3.5-2b-mlx-bf16"));
    expect(onRequestDownload).toHaveBeenCalledWith(fits);
    const unfit = screen.getByTestId("model-unfit-qwen3.5-4b-mlx-bf16");
    fireEvent.press(unfit);
    expect(onRequestDownload).toHaveBeenCalledTimes(1);
    expect(unfit.props.accessibilityState).toMatchObject({ disabled: true });
    expect(unfit.props.accessibilityLabel).toMatch(
      /^4b, [\d.]+ GB, too big for this/,
    );
  });

  it("says on screen why a size is grey, in the words of the rows that cannot run", () => {
    const [row] = unavailableRows([{ family: "llama4", reason: "tooBig" }]);
    if (row === undefined) throw new Error("Expected a row");
    render(<UnavailableModelRow item={row} />);
    const reason = screen.getByText(/^Too big for this \w+$/).props
      .children as string;
    const words = reason.replace("Too", "too");
    render(card(null));
    expect(screen.getByText(`4b is ${words}.`)).toBeTruthy();
    expect(
      screen.getByTestId("model-unfit-qwen3.5-4b-mlx-bf16").props.accessibilityLabel,
    ).toContain(words);
  });

  it("never calls a size too big once it is here or on its way", () => {
    render(card(null, new Map(), new Set([tooBig.model])));
    expect(screen.queryByText(/too big/i)).toBeNull();
  });

  it("never calls a size too big when its check failed and its bytes are unknown", () => {
    const unknown: LibrarySize = { ...tooBig, bytes: null };
    render(card(null, new Map(), new Set(), unknown));
    expect(screen.queryByText(/too big/i)).toBeNull();
    const chip = screen.getByTestId("model-unfit-qwen3.5-4b-mlx-bf16");
    expect(chip.props.accessibilityLabel).toBe("4b");
    expect(chip.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("reads the family's own name after its maker's", () => {
    render(card(null));
    expect(screen.getByLabelText(/^Qwen, qwen3\.5, 2 models/)).toBeTruthy();
  });

  it("cannot be tapped twice while its build is being checked", () => {
    render(card(fits.model));
    fireEvent.press(screen.getByTestId("model-download-qwen3.5-2b-mlx-bf16"));
    expect(onRequestDownload).not.toHaveBeenCalled();
  });

  // The library says no reason under a chip, so a full disk and damaged files both read as stopped.
  it.each([
    ["running", {}, "downloading, 50%", false],
    ["paused", { isPaused: true }, "stopped at 50%", true],
    ["cut off", { hasFailed: true }, "stopped at 50%", true],
    ["out of storage", { hasFailed: true, errorMessage: "Not enough storage to finish the download." }, "stopped at 50%", true],
    ["damaged", { hasFailed: true, errorMessage: "The files of qwen3.5:2b are damaged." }, "stopped at 50%", true],
  ])("draws a download that is %s", (_name, overrides, words, canResume) => {
    const download: OnDeviceDownload = {
      completed: 1, total: 2, hasFailed: false, isPaused: false, startedAt: 0, startCompleted: 0, ...overrides,
    };
    render(card(null, new Map([[fits.model, download]])));
    const chip = screen.getByTestId("model-download-qwen3.5-2b-mlx-bf16");
    expect(chip.props.accessibilityLabel).toBe(`2b, ${words}`);
    fireEvent.press(chip);
    expect(onResume.mock.calls).toEqual(canResume ? [[fits.model]] : []);
    expect(onRequestDownload).not.toHaveBeenCalled();
  });

  it("offers no retry for a build the engine refused", () => {
    const refused: OnDeviceDownload = {
      completed: 1,
      total: 2,
      hasFailed: true,
      isPaused: false,
      startedAt: 0,
      startCompleted: 0,
      errorMessage: `${fits.model} cannot run on this device: its weights are in a format the app cannot read.`,
    };
    render(card(null, new Map([[fits.model, refused]])));
    const chip = screen.getByTestId("model-download-qwen3.5-2b-mlx-bf16");
    fireEvent.press(chip);
    expect(onResume).not.toHaveBeenCalled();
    expect(chip.props.accessibilityLabel).toBe("2b, can't run on this device");
  });
});
