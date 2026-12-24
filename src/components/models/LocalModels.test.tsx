import { render, screen } from "@testing-library/react-native";
import React from "react";
import { AppleIntelligenceCard } from "@/components/models/AppleIntelligenceCard";
import { LocalModels } from "@/components/models/LocalModels";
import { SearchResults } from "@/components/models/ModelPickerResults";

// Stand-ins: these import icons as ES modules, which Jest does not transform, or read the window.
jest.mock("@/components/patterns/StateView", () => ({
  StateView: "StateView",
}));
jest.mock("@/components/models/AppleIntelligenceCard", () => ({
  AppleIntelligenceCard: "AppleIntelligenceCard",
}));
jest.mock("@/components/models/PickerStates", () => ({
  LibraryLinkCard: "LibraryLinkCard",
}));
jest.mock("@/components/models/LocalFamilyCard", () => ({
  LocalFamilyCard: "LocalFamilyCard",
}));
jest.mock("@/components/models/ModelRows", () => ({
  CloudRow: "CloudRow",
  LocalSearchRow: "LocalSearchRow",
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

// The stand-in's host name, typed as the component it stands for.
const APPLE_CARD = AppleIntelligenceCard;
const noop = (): void => undefined;

function local(onOpenLibrary: (() => void) | null): React.ReactElement {
  return (
    <LocalModels
      installed={[]}
      downloads={new Map()}
      activeName={undefined}
      preparingName={null}
      removedName={null}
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

function search(
  hasAppleMatch: boolean,
  onSearchLibrary: (() => void) | null,
): React.ReactElement {
  return (
    <SearchResults
      needle="apple"
      target={{ activeName: undefined, confirmingName: null, onPick: noop }}
      localMatches={[]}
      cloudInUse={null}
      cloudMatches={[]}
      isDefaultMode={false}
      hasAppleMatch={hasAppleMatch}
      appleState="available"
      filterLabels={[]}
      onReset={noop}
      onSearchLibrary={onSearchLibrary}
    />
  );
}

describe("ways into the library", () => {
  it("are offered where models can be downloaded", () => {
    render(local(noop));
    expect(screen.getByTestId("model-get-more")).toBeTruthy();
    render(search(false, noop));
    expect(screen.getByTestId("model-search-library")).toBeTruthy();
  });

  it("are left out where only Apple Intelligence runs, which stays pickable", () => {
    render(local(null));
    expect(screen.UNSAFE_getByType(APPLE_CARD)).toBeTruthy();
    expect(screen.queryByTestId("model-get-more")).toBeNull();
    render(search(true, null));
    expect(screen.UNSAFE_getByType(APPLE_CARD)).toBeTruthy();
    expect(screen.queryByTestId("model-search-library")).toBeNull();
    render(search(false, null));
    expect(screen.getByTestId("model-no-matches")).toBeTruthy();
    expect(screen.queryByTestId("model-search-library")).toBeNull();
  });
});
