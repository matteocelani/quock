import { render, screen } from "@testing-library/react-native";
import React from "react";
import { AppleIntelligenceCard } from "@/components/models/AppleIntelligenceCard";
import { LocalModels } from "@/components/models/LocalModels";
import { PickerNotice } from "@/components/models/PickerStates";

// Stand-ins: these import icons as ES modules, which Jest does not transform, or read the window.
jest.mock("@/components/patterns/StateView", () => ({
  StateView: "StateView",
}));
jest.mock("@/components/models/AppleIntelligenceCard", () => ({
  AppleIntelligenceCard: "AppleIntelligenceCard",
}));
jest.mock("@/components/models/PickerStates", () => ({
  LibraryLinkCard: "LibraryLinkCard",
  PickerNotice: "PickerNotice",
}));
jest.mock("@/components/models/LocalFamilyCard", () => ({
  LocalFamilyCard: "LocalFamilyCard",
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> =>
    new Proxy({}, { get: (): string => "#000000" }),
}));
jest.mock("@/lib/hooks/useHaptics", () => ({
  useHaptics: (): Record<string, () => void> => ({
    light: jest.fn(),
    medium: jest.fn(),
  }),
}));
jest.mock("@/lib/hooks/useToast", () => ({
  useToast: (): (() => void) => jest.fn(),
}));

// The stand-ins' host names, typed as the components they stand for.
const APPLE_CARD = AppleIntelligenceCard;
const NOTICE = PickerNotice;
const noop = (): void => undefined;

function local(
  onOpenLibrary: (() => void) | null,
  removedName: string | null = null,
): React.ReactElement {
  return (
    <LocalModels
      installed={[]}
      downloads={new Map()}
      activeName={undefined}
      preparingName={null}
      removedName={removedName}
      freeBytes={null}
      isDefaultMode={false}
      appleState="available"
      onOpenLibrary={onOpenLibrary}
      onUse={noop}
      onSetDefault={noop}
      onRemove={noop}
      onResume={noop}
      onPause={noop}
      onCancelDownload={noop}
      canPause
      openMenu={noop}
    />
  );
}

describe("LocalModels", () => {
  it("leads to the library where models can be downloaded", () => {
    render(local(noop));
    expect(screen.getByTestId("model-get-more")).toBeTruthy();
  });

  it("offers Apple Intelligence alone where nothing can be downloaded", () => {
    render(local(null));
    expect(screen.UNSAFE_getByType(APPLE_CARD)).toBeTruthy();
    expect(screen.queryByTestId("model-get-more")).toBeNull();
  });

  it("says a deleted model was removed, but never Apple Intelligence", () => {
    render(local(noop, "qwen3.5:0.8b"));
    expect(screen.UNSAFE_getByType(NOTICE).props.text).toContain("qwen3.5:0.8b was removed");
    render(local(noop, "apple-intelligence"));
    expect(screen.UNSAFE_queryByType(NOTICE)).toBeNull();
  });
});
