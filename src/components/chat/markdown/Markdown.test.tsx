import { act, render, screen } from "@testing-library/react-native";
import React from "react";
import type { View } from "react-native";
import { Markdown } from "@/components/chat/markdown/Markdown";
import { SelectionActionsProvider } from "@/components/chat/SelectionActionsContext";
import { nativeText } from "@/lib/design/tokens";

interface MockTextProps {
  payload: string;
  style: { marginTop?: number };
  onContentSize: (event: { nativeEvent: { height: number } }) => void;
}

const mockViews: MockTextProps[] = [];

jest.mock("@/lib/native/NativeSelectableText", () => {
  const mockReact = jest.requireActual<typeof React>("react");
  const { View: MockView } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    isNativeSelectionSupported: true,
    NativeSelectableText: (props: MockTextProps): React.ReactElement => {
      mockReact.useEffect(() => {
        mockViews.push(props);
      }, []);
      return mockReact.createElement(MockView, { testID: "native-text" });
    },
  };
});
jest.mock("@/components/chat/markdown/CodeBlock", () => {
  const mockReact = jest.requireActual<typeof React>("react");
  const { Text: MockText } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    CodeBlock: ({ children }: { children: string }): React.ReactElement =>
      mockReact.createElement(MockText, null, children),
  };
});
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): Record<string, string> =>
    new Proxy({}, { get: (): string => "#000000" }),
}));

const anchorSpace = React.createRef<View>();
// The quote sits between two texts, so the reply is three native views.
const SOURCE = "First words\n\n> Quoted words\n\nLast words";

function markdown(isLanded: boolean, source: string = SOURCE): React.ReactElement {
  return (
    <SelectionActionsProvider value={null}>
      <Markdown
        source={source}
        anchorSpace={anchorSpace}
        isSelectable={isLanded}
      />
    </SelectionActionsProvider>
  );
}

function measure(index: number): void {
  act(() =>
    mockViews[index].onContentSize({
      nativeEvent: { height: nativeText.blockGap },
    }),
  );
}

function nativeClasses(): string {
  const { props } = screen.getByTestId("native-reply", {
    includeHiddenElements: true,
  });
  return String(props.className);
}

describe("Markdown as a reply lands", () => {
  beforeEach(() => {
    mockViews.length = 0;
  });

  it("keeps the streamed text until every native view has its height", () => {
    const { rerender } = render(markdown(false));
    expect(screen.queryByText("First words")).toBeTruthy();
    rerender(markdown(true));
    expect(mockViews).toHaveLength(3);
    measure(0);
    measure(1);
    expect(screen.queryByText("First words")).toBeTruthy();
    // Out of the flow and unseen, or the row would be twice as tall and the text drawn double.
    expect(nativeClasses()).toMatch(/absolute.*opacity-0/);
    measure(2);
    expect(screen.queryByText("First words")).toBeNull();
    expect(nativeClasses()).not.toMatch(/absolute|opacity-0/);
    expect(mockViews).toHaveLength(3);
  });

  it("keeps the space over a heading that opens a text view, as the streamed heading had it", () => {
    render(markdown(true, "# Title\n\nWords\n\n```js\nx\n```\n\nMore words"));
    expect(mockViews.map(({ style }) => style.marginTop ?? 0)).toEqual([nativeText.headingTop, 0]);
  });

  it("draws a reply that was already there natively at once", () => {
    render(markdown(true));
    expect(screen.queryByText("First words")).toBeNull();
  });

  it("waits again after a reply that went on", () => {
    const { rerender } = render(markdown(true));
    rerender(markdown(false));
    expect(screen.queryByText("First words")).toBeTruthy();
    rerender(markdown(true));
    expect(screen.queryByText("First words")).toBeTruthy();
    [3, 4, 5].forEach(measure);
    expect(screen.queryByText("First words")).toBeNull();
  });

  it("has nothing to wait for in a reply that is all code", () => {
    const code = "```\nconst a = 1;\n```";
    const { rerender } = render(markdown(false, code));
    rerender(markdown(true, code));
    expect(screen.getAllByText(/const/)).toHaveLength(1);
  });
});
