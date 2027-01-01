import { render, screen } from "@testing-library/react-native";
import React from "react";
import { StyleSheet } from "react-native";
import { MacModelDetails } from "@/components/mac/models/MacModelDetails";
import type { OllamaModel } from "@/modules/models/api/ollamaModels";

jest.mock("@/components/layout/Presenter", () => ({ Presenter: ({ children }: { children: React.ReactNode }) => children }));
jest.mock("@/components/mac/models/MacMakerMark", () => ({ MacMakerMark: () => null }));
jest.mock("@/lib/device/DeviceProvider", () => ({ useDevice: () => ({ window: { width: 760, height: 560 } }) }));
jest.mock("@/lib/mac/MacKeys", () => ({ MacKeys: ({ children }: { children: React.ReactNode }) => children }));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: () => ({ resolved: "light" }),
  useThemeColors: () => ({ macContent: "white" }),
}));
jest.mock("@/modules/models/hooks/useOllamaModels", () => ({ useGetOllamaModel: () => ({ data: undefined }) }));

const MODEL = { model: "gemma4:12b", digest: "6114515d63c1", modifiedAt: 0, capabilities: [] as string[] } as OllamaModel;

function topOf(): number | undefined {
  let node = screen.getByText("gemma4:12b").parent;
  while (node !== null) {
    const top = StyleSheet.flatten(node.props.style)?.top;
    if (typeof top === "number") return top;
    node = node.parent;
  }
  return undefined;
}

describe("MacModelDetails", () => {
  it("hangs from the row, clear of the name it points at", async () => {
    // The name's line stands in the middle of a row that ends at 190.
    await render(<MacModelDetails model={MODEL} anchor={{ x: 20, y: 166, width: 254, height: 16 }} onClose={jest.fn()} />);
    expect(topOf()).toBe(195);
  });
});
