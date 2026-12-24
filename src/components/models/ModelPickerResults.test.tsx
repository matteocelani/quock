import { render, screen } from "@testing-library/react-native";
import React from "react";
import { AppleIntelligenceCard } from "@/components/models/AppleIntelligenceCard";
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

describe("SearchResults", () => {
  it("leads to the library where models can be downloaded", () => {
    render(search(false, noop));
    expect(screen.getByTestId("model-search-library")).toBeTruthy();
  });

  it("leaves the library out where nothing can be downloaded", () => {
    render(search(true, null));
    expect(screen.UNSAFE_getByType(APPLE_CARD)).toBeTruthy();
    expect(screen.queryByTestId("model-search-library")).toBeNull();
    render(search(false, null));
    expect(screen.getByTestId("model-no-matches")).toBeTruthy();
    expect(screen.queryByTestId("model-search-library")).toBeNull();
  });
});
