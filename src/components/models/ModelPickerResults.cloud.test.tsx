import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { CloudResults } from "@/components/models/ModelPickerResults";
import type { CloudModel, ModelDetails } from "@/modules/models/api/models";
import { FIRST_SCREEN_MS, FIRST_SCREEN_ROWS } from "@/modules/models/constants";
import { buildCloudList, type CloudList } from "@/modules/models/lib/cloudList";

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
const listWith = (details: ReadonlyMap<string, ModelDetails>): CloudList =>
  buildCloudList({
    models: MODELS,
    details,
    filters: [],
    query: "",
    inUseName: "model-0",
  });
const LIST = listWith(new Map());
const onPick = jest.fn<void, [CloudModel]>();

// The view hands over fresh objects and callbacks every time it renders.
const results = (
  confirmingName: string | null,
  list: CloudList = LIST,
): React.ReactElement => (
  <CloudResults
    list={list}
    target={{ activeName: "model-0", confirmingName, onPick }}
    needle=""
    filterLabels={[]}
    isDefaultMode={false}
    onClearFilters={(): void => undefined}
    onReset={(): void => undefined}
  />
);

// The rest of the rows come once the sheet has come to rest.
const comeToRest = (): void =>
  act(() => jest.advanceTimersByTime(FIRST_SCREEN_MS));

describe("the cloud list", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockLogo.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it("draws one screenful while the sheet rises, then every row", () => {
    render(results(null));
    // The row in use sits above the list.
    expect(mockLogo).toHaveBeenCalledTimes(FIRST_SCREEN_ROWS + 1);
    comeToRest();
    expect(mockLogo).toHaveBeenCalledTimes(MODELS.length);
  });

  it("draws again only the row whose details arrived", () => {
    render(results(null));
    comeToRest();
    mockLogo.mockClear();
    screen.rerender(
      results(
        null,
        listWith(
          new Map([
            ["model-3", { capabilities: ["vision"], contextLength: 1000 }],
          ]),
        ),
      ),
    );
    expect(mockLogo).toHaveBeenCalledTimes(1);
  });

  it("draws again only the row that changed when the picker renders", () => {
    render(results(null));
    comeToRest();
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
