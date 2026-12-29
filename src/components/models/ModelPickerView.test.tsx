import { act, render, screen } from "@testing-library/react-native";
import React from "react";
import {
  ModelPickerView,
  type ModelPickerViewProps,
} from "@/components/models/ModelPickerView";
import { buildCloudList } from "@/modules/models/lib/cloudList";
import { APPLE_INTELLIGENCE_CLOUD_MODEL } from "@/modules/models/lib/appleIntelligenceModel";
import { partitionModels, type PickerTab } from "@/modules/models/lib/modelPicker";
import type { CloudModel } from "@/modules/models/api/models";

let mockSetAtRest: (isAtRest: boolean) => void = () => undefined;
const mockCloudResults = jest.fn<void, [boolean]>();
const mockSearch = jest.fn<void, [string[], boolean]>();

jest.mock("@/components/layout/Sheet", () => ({
  Sheet: ({
    onRestChange,
    children,
  }: {
    onRestChange: (isAtRest: boolean) => void;
    children: React.ReactNode;
  }): React.ReactNode => {
    mockSetAtRest = onRestChange;
    return children;
  },
}));
jest.mock("@/components/models/ModelPickerResults", () => ({
  CloudResults: ({ isSheetAtRest }: { isSheetAtRest: boolean }): null => {
    mockCloudResults(isSheetAtRest);
    return null;
  },
  SearchResults: (props: { localMatches: CloudModel[]; hasAppleMatch: boolean }): null => {
    mockSearch(props.localMatches.map((m) => m.name), props.hasAppleMatch);
    return null;
  },
}));
jest.mock("@/components/layout/SheetPage", () => ({
  SheetPage: ({ children }: { children: React.ReactNode }): React.ReactNode =>
    children,
}));
jest.mock("@/components/patterns/AsyncContent", () => ({
  AsyncContent: ({
    data,
    children,
  }: {
    data: unknown;
    children: (data: unknown) => React.ReactNode;
  }): React.ReactNode => children(data),
}));
jest.mock("@/components/patterns/StateView", () => ({
  StateView: (): null => null,
}));
jest.mock("@/components/models/ChipMenu", () => ({
  ChipMenu: (): null => null,
  useChipMenu: (): object => ({ menu: null }),
}));
jest.mock("@/components/models/FilterChips", () => ({
  filterLabel: (): string => "",
}));
jest.mock("@/components/models/LocalModels", () => ({
  LocalModels: (): null => null,
}));
jest.mock("@/components/models/ModelPickerChrome", () => ({
  PickerControls: (): null => null,
  PickerHeader: (): null => null,
}));
jest.mock("@/components/models/OnDeviceDownloadSection", () => ({
  OnDeviceLibrary: (): null => null,
}));
jest.mock("@/components/models/PickerStates", () => ({
  cloudFailedState: (): object => ({}),
  noCloudModelsState: (): object => ({}),
  signedOutState: (): object => ({}),
}));
jest.mock("@/components/models/PickerDialogs", () => ({
  PickerDialogs: (): null => null,
}));
jest.mock("@/components/ui/SearchInput", () => ({
  SearchInput: (): null => null,
}));
jest.mock("@/lib/design/sheetMetrics", () => ({
  useSheetMetrics: (): object => ({ listGap: 0 }),
}));
jest.mock("@/lib/device/textScale", () => ({
  useTextScale: (): object => ({ isLarge: false }),
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): object => ({}),
}));

const noop = (): void => undefined;
const picker = (tab: PickerTab, query = "", installed: CloudModel[] = []): React.ReactElement => {
  const props: ModelPickerViewProps = {
    isOpen: true,
    onClose: noop,
    page: "list",
    onPageChange: noop,
    isDefaultMode: false,
    tab,
    onTabChange: noop,
    query,
    onQueryChange: noop,
    libraryQuery: "",
    onLibraryQueryChange: noop,
    isOnDeviceEnabled: true,
    isLibraryEnabled: true,
    canUseLocalModel: true,
    activeName: undefined,
    confirmingName: null,
    cloud: {
      isSignedIn: true,
      status: "ready",
      error: null,
      list: buildCloudList({
        models: [],
        details: new Map(),
        filters: [],
        query,
        inUseName: undefined,
      }),
      filters: [],
      onToggleFilter: noop,
      onClearFilters: noop,
      onRetry: noop,
      onSignIn: noop,
    },
    onPickCloud: noop,
    local: {
      installed,
      downloads: new Map(),
      preparingName: null,
      removedName: null,
      freeBytes: null,
      appleState: "available",
      actions: {} as ModelPickerViewProps["local"]["actions"],
    },
    library: {} as ModelPickerViewProps["library"],
    dialog: null,
    onDialogConfirm: noop,
    onDialogDismiss: noop,
  };
  return <ModelPickerView {...props} />;
};

describe("ModelPickerView", () => {
  beforeEach(() => mockCloudResults.mockClear());

  it("holds the cloud list to a screenful until the sheet arrives, once per opening", () => {
    render(picker("cloud"));
    expect(mockCloudResults).toHaveBeenLastCalledWith(false);
    act(() => mockSetAtRest(true));
    expect(mockCloudResults).toHaveBeenLastCalledWith(true);
    act(() => mockSetAtRest(false));
    expect(mockCloudResults).toHaveBeenLastCalledWith(false);
  });

  it.each([
    ["the Local tab", picker("local")],
    ["a search", picker("cloud", "glm")],
  ])("draws the whole cloud list at once after %s", (_name, other) => {
    render(picker("cloud"));
    act(() => mockSetAtRest(true));
    screen.rerender(other);
    mockCloudResults.mockClear();
    screen.rerender(picker("cloud"));
    expect(mockCloudResults.mock.calls).toEqual([[true]]);
  });

  it("finds Apple Intelligence once, beside the models this phone holds", () => {
    const qwen: CloudModel = { name: "qwen3.5:2b-mlx-bf16", isOnDevice: true };
    const held = (...models: CloudModel[]): CloudModel[] => partitionModels(models).local;
    render(picker("cloud", "apple", held(APPLE_INTELLIGENCE_CLOUD_MODEL, qwen)));
    expect(mockSearch).toHaveBeenLastCalledWith([], true);
    render(picker("cloud", "qwen", held(APPLE_INTELLIGENCE_CLOUD_MODEL, qwen)));
    expect(mockSearch).toHaveBeenLastCalledWith([qwen.name], false);
  });
});
