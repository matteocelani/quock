import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { View } from "react-native";
import {
  Markdown,
  type MarkdownProps,
} from "@/components/chat/markdown/Markdown";
import { nativeText } from "@/lib/design/tokens";

// Every string drawn since the last clear, in order: a block that did not render again leaves nothing here.
const mockDrawn: string[] = [];

jest.mock("@/lib/native/NativeSelectableText", () => ({
  isNativeSelectionSupported: false,
  NativeSelectableText: null,
}));
jest.mock("@/components/ui/Text", () => {
  const mockReact = jest.requireActual<typeof React>("react");
  const actual = jest.requireActual<typeof import("@/components/ui/Text")>(
    "@/components/ui/Text",
  );
  return {
    ...actual,
    Text: (
      props: React.ComponentProps<typeof actual.Text>,
    ): React.ReactElement => {
      if (typeof props.children === "string") mockDrawn.push(props.children);
      return mockReact.createElement(actual.Text, props);
    },
  };
});
jest.mock("@/components/chat/markdown/CodeBlock", () => {
  const mockReact = jest.requireActual<typeof React>("react");
  const { Text: MockText } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    CodeBlock: ({ children }: { children: string }): React.ReactElement => {
      mockDrawn.push(children);
      return mockReact.createElement(MockText, null, children);
    },
  };
});
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): Record<string, string> =>
    new Proxy({}, { get: (): string => "#000000" }),
}));

const FINISHED = [
  "Opening words with **bold ones**",
  "- loose item\n- other item",
  "> quoted words",
  "## Section",
  "- item under it",
  "| head | side |\n| - | - |\n| cell | next |",
  "```\nconst a = 1;\n```",
].join("\n\n");
const anchorSpace = React.createRef<View>();
const renderHit = (children: React.ReactNode): React.ReactElement => (
  <View testID="hit">{children}</View>
);

function reply(
  source: string,
  props: Partial<MarkdownProps> = {},
): React.ReactElement {
  return (
    <Markdown
      source={source}
      anchorSpace={anchorSpace}
      highlightPrefix="7"
      {...props}
    />
  );
}

function drawnBy(step: () => void): string[] {
  mockDrawn.length = 0;
  step();
  return [...mockDrawn];
}

describe("Markdown while a reply is written", () => {
  it("draws the block being written, and none of the finished ones", () => {
    const { rerender } = render(reply(`${FINISHED}\n\nLast`));
    expect(mockDrawn).toEqual(
      expect.arrayContaining([
        "bold ones",
        "loose item",
        "quoted words",
        "Section",
        "item under it",
        "cell",
        "const a = 1;",
      ]),
    );
    expect(drawnBy(() => rerender(reply(`${FINISHED}\n\nLast words`)))).toEqual(
      ["Last words"],
    );
  });

  it("draws the new item of a list, and none of those before it", () => {
    const list = "## Steps\n\n- first\n- second";
    const { rerender } = render(reply(list));
    expect(drawnBy(() => rerender(reply(`${list}\n- third`)))).toEqual([
      "third",
    ]);
  });

  it("ends in the same tree as a reply drawn whole, at every step", () => {
    const source = `${FINISHED}\n\n9. nine\n10. ten\n\nLast words`;
    const cursor = <View testID="cursor" />;
    const streamed = render(reply("", { trailing: cursor }));
    for (let end = 1; end <= source.length; end += 3) {
      const text = source.slice(0, end);
      streamed.rerender(reply(text, { trailing: cursor }));
      const whole = render(reply(text, { trailing: cursor }));
      expect(JSON.stringify(streamed.toJSON())).toBe(
        JSON.stringify(whole.toJSON()),
      );
      whole.unmount();
    }
  });

  it("widens every marker of a list that reaches 10", () => {
    const { rerender } = render(reply("9. nine\n\nMore"));
    const markerWidth = (): unknown => screen.getByText("9.").props.style.width;
    const narrow = markerWidth();
    rerender(reply("9. nine\n10. ten\n\nMore"));
    expect(Number(markerWidth()) - Number(narrow)).toBe(
      nativeText.styles.orderedWide.markerWidth -
        nativeText.styles.ordered.markerWidth,
    );
  });

  it("keeps the search hit's wash, and does not draw the hit again", () => {
    const props = { hitTerm: "bold", renderHit };
    const { rerender } = render(reply(`${FINISHED}\n\nLast`, props));
    expect(
      drawnBy(() => rerender(reply(`${FINISHED}\n\nLast words`, props))),
    ).toEqual(["Last words"]);
    expect(screen.getAllByTestId("hit")).toHaveLength(1);
  });

  it("tints only the unit whose menu opens, and draws no text again", () => {
    const props = { onLongPressExcerpt: jest.fn() };
    const { rerender } = render(reply("First\n\nSecond", props));
    const drawn = drawnBy(() =>
      rerender(
        reply("First\n\nSecond", { ...props, activeHighlightKey: "7:b1" }),
      ),
    );
    expect(drawn).toEqual([]);
    expect(
      JSON.stringify(screen.toJSON()).match(/bg-fill-quaternary/g),
    ).toHaveLength(1);
  });

  it("opens the menu on the pressed unit, measured where it is now", () => {
    let top = 100;
    const measure = jest
      .spyOn(View.prototype, "measureInWindow")
      .mockImplementation((report) => report(10, top, 300, 40));
    const space = {
      current: {
        measureInWindow: (report: (x: number, y: number) => void) =>
          report(0, 20),
      } as unknown as View,
    };
    const onLongPressExcerpt = jest.fn();
    const props = { onLongPressExcerpt, anchorSpace: space };
    const { rerender } = render(reply("First\n\n- item\n\nLast", props));
    rerender(reply("First\n\n- item\n\nLast words", props));
    top = 200;
    act(() => void fireEvent(screen.getByText("item"), "longPress"));
    expect(onLongPressExcerpt).toHaveBeenCalledWith("7:b1i0", {
      left: 10,
      top: 180,
      bottom: 220,
      width: 300,
    });
    measure.mockRestore();
  });
});
