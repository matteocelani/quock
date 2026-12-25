import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { CloudResults } from "@/components/models/ModelPickerResults";
import type { CloudModel } from "@/modules/models/api/models";
import { buildCloudList } from "@/modules/models/lib/cloudList";

jest.mock("lucide-react-native/icons/check", () => (): null => null);
jest.mock("lucide-react-native/icons/eye", () => (): null => null);
jest.mock("@/components/models/AppleIntelligenceCard", () => ({
  AppleIntelligenceCard: "AppleIntelligenceCard",
}));
jest.mock("@/components/models/PickerStates", () => ({
  LibraryLinkCard: "LibraryLinkCard",
}));
jest.mock("@/components/patterns/StateView", () => ({
  StateView: "StateView",
}));
// Every cloud row draws one logo, so its renders are the rows' renders.
const mockLogo = jest.fn<null, []>(() => null);
jest.mock("@/components/models/ProviderLogo", () => ({
  ProviderLogo: (): null => mockLogo(),
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> =>
    new Proxy({}, { get: (): string => "#000000" }),
}));
jest.mock("@/lib/device/textScale", () => ({
  useTextScale: (): { isLarge: boolean } => ({ isLarge: false }),
}));
jest.mock("@/lib/hooks/useHaptics", () => ({
  useHaptics: (): Record<string, () => void> => ({
    light: jest.fn(),
    medium: jest.fn(),
  }),
}));

const MODELS: readonly CloudModel[] = Array.from({ length: 20 }, (_, i) => ({
  name: `model-${i}`,
}));
const LIST = buildCloudList({
  models: MODELS,
  details: new Map(),
  filters: [],
  query: "",
  inUseName: "model-0",
});
const onPick = jest.fn<void, [CloudModel]>();

// The view hands over fresh objects and callbacks every time it renders.
const results = (confirmingName: string | null): React.ReactElement => (
  <CloudResults
    list={LIST}
    target={{ activeName: "model-0", confirmingName, onPick }}
    needle=""
    filterLabels={[]}
    isDefaultMode={false}
    onClearFilters={(): void => undefined}
    onReset={(): void => undefined}
  />
);

describe("the cloud list", () => {
  it("draws again only the row that changed when the picker renders", () => {
    render(results(null));
    expect(mockLogo).toHaveBeenCalledTimes(MODELS.length);
    mockLogo.mockClear();
    screen.rerender(results(null));
    expect(mockLogo).toHaveBeenCalledTimes(0);
    screen.rerender(results("model-3"));
    expect(mockLogo).toHaveBeenCalledTimes(1);
  });

  it("picks the row that was tapped", () => {
    render(results(null));
    fireEvent.press(screen.getByTestId("model-row-model-7"));
    expect(onPick).toHaveBeenCalledWith(MODELS[7]);
  });
});
