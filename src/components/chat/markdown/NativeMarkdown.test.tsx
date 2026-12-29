import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { View } from "react-native";
import { NativeMarkdown } from "@/components/chat/markdown/NativeMarkdown";
import { SelectionActionsProvider } from "@/components/chat/SelectionActionsContext";
import { HoldOpeningContext } from "@/components/chat/useThreadOpening";
import { parseMarkdown } from "@/lib/markdown/parseMarkdown";

jest.mock("@/lib/native/NativeSelectableText", () => {
  const mockReact = jest.requireActual<typeof React>("react");
  const { View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    NativeSelectableText: (props: {
      payload: string;
      onContentSize?: unknown;
    }): React.ReactElement =>
      mockReact.createElement(
        MockView,
        { testID: "native-text", ...{ onContentSize: props.onContentSize } },
        props.payload,
      ),
  };
});

jest.mock("@/lib/theme/ThemeContext", () => ({
  useThemeColors: (): Record<string, string> =>
    new Proxy({}, { get: (): string => "#000000" }),
}));

interface NativePayload {
  blocks: { style: string }[];
}

function renderedStyles(source: string): string[][] {
  render(
    <SelectionActionsProvider value={null}>
      <NativeMarkdown
        blocks={parseMarkdown(source)}
        renderBlock={(_node, key): React.ReactElement => <View key={key} />}
        renderQuote={(children, key): React.ReactElement => (
          <View key={key}>{children}</View>
        )}
      />
    </SelectionActionsProvider>,
  );
  return screen.getAllByTestId("native-text").map((node) => {
    const payload = JSON.parse(String(node.props.children)) as NativePayload;
    return payload.blocks.map((block) => block.style);
  });
}

describe("NativeMarkdown ordered markers", () => {
  it("shares the wide style with quoted and separate lists in the reply", () => {
    expect(
      renderedStyles("1. top\n\n> 9. nested\n> 10. nested\n\n1. tail"),
    ).toEqual([
      ["orderedWide"],
      ["orderedWide", "orderedWide"],
      ["orderedWide"],
    ]);
  });

  it("keeps every ordered list narrow when none reaches 10", () => {
    expect(renderedStyles("1. top\n\n> 2. nested\n\n3. tail")).toEqual([
      ["ordered"],
      ["ordered"],
      ["ordered"],
    ]);
  });
});

describe("NativeMarkdown in an opening thread", () => {
  it("holds the thread until its text knows its height", () => {
    const release = jest.fn();
    const hold = jest.fn(() => release);
    render(
      <SelectionActionsProvider value={null}><HoldOpeningContext.Provider value={hold}>
        <NativeMarkdown
          blocks={parseMarkdown("A paragraph.")}
          renderBlock={(_node, key): React.ReactElement => <View key={key} />}
          renderQuote={(_children, key): React.ReactElement => (
            <View key={key} />
          )}
        />
      </HoldOpeningContext.Provider></SelectionActionsProvider>,
    );
    expect(hold).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();
    fireEvent(screen.getByTestId("native-text"), "contentSize", {
      nativeEvent: { height: 40 },
    });
    expect(release).toHaveBeenCalledTimes(1);
    expect(hold).toHaveBeenCalledTimes(1);
  });
});
