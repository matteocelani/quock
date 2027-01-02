// What differs on the Mac when a reply is drawn through the native text view.

import { render } from "@testing-library/react-native";
import React from "react";
import { NativeMarkdown } from "@/components/chat/markdown/NativeMarkdown";
import { nativeText } from "@/lib/design/tokens";
import { parseMarkdown } from "@/lib/markdown/parseMarkdown";

jest.mock("@/lib/device/macBuild", () => ({ IS_MAC_BUILD: true }));
jest.mock("@/components/chat/SelectionActionsContext", () => ({ useSelectionActions: (): null => null }));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): jest.Mock => jest.fn() }));
jest.mock("@/lib/theme/ThemeContext", () => ({ useThemeColors: (): object => ({}) }));
const mockTops: unknown[] = [];
jest.mock("@/lib/native/NativeSelectableText", () => ({
  NativeSelectableText: ({ style }: { style: { marginTop: number } }): null => {
    mockTops.push(style.marginTop);
    return null;
  },
}));

it("sets a heading at the very top of a reply, and keeps the space over one under a code block", () => {
  const blocks = parseMarkdown("# Title\n\nWords\n\n```js\nx\n```\n\n## Next");
  render(<NativeMarkdown blocks={blocks} renderBlock={(_, key) => <React.Fragment key={key} />} renderQuote={() => <></>} />);
  expect(mockTops).toEqual([0, nativeText.headingTop]);
});
