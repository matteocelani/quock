import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { MacSidebar, type MacSidebarProps } from "@/components/mac/MacSidebar";
import { placeTabStop } from "@/components/mac/tabOrder";
import { DOUBLE_CLICK_MS } from "@/lib/constants/magic-numbers";
import type { ChatSummary } from "@/lib/db/types";
import { macWindow } from "@/lib/design/tokens/components/mac";
import type { MacKey } from "@/lib/mac/MacKeys";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { asChatId, asMessageId, type ChatId } from "@/lib/types/ids";

interface ListKeys {
  keys: readonly MacKey[];
  onKey: (key: MacKey) => void;
  onFocusChange?: (isFocused: boolean) => void;
}

const mockRename = jest.fn();
let mockList: ListKeys;
const mockKeyed = (key: string, row: React.ReactElement): React.ReactElement => <React.Fragment key={key}>{row}</React.Fragment>;
jest.mock("lucide-react-native/icons/cpu", () => (): null => null);
jest.mock("lucide-react-native/icons/search", () => (): null => null);
jest.mock("lucide-react-native/icons/circle-x", () => (): null => null);
jest.mock("@shopify/flash-list", () => ({
  FlashList: ({ data, renderItem }: { data: { key: string }[]; renderItem: (row: object) => React.ReactElement }) =>
    data.map((item) => mockKeyed(item.key, renderItem({ item }))),
}));
jest.mock("@/lib/mac/MacKeys", () => ({
  MacKeys: ({ children, isFocusable, ...props }: ListKeys & { children: React.ReactNode; isFocusable?: boolean }) => {
    if (isFocusable === true) mockList = props;
    return children;
  },
}));
const mockAnswerSearch = jest.fn();
let mockSearchSignal = 0;
jest.mock("@/lib/stores/shell.store", () => ({
  useShellStore: (select: (state: object) => unknown): unknown =>
    select({ chatSearchFocusSignal: mockSearchSignal, answerChatSearch: mockAnswerSearch }),
}));
jest.mock("@/components/mac/MacOllamaStatus", () => ({ MacOllamaStatus: (): null => null }));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): object => ({ sidebar: { mode: "beside", inset: 8, width: 240 } }),
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): object => ({}),
}));
jest.mock("@/modules/chat/hooks/useIsStreaming", () => ({ useIsStreaming: (): boolean => false }));
jest.mock("@/modules/chat/hooks/useChatActions", () => ({
  useChatActions: (): object => ({ rename: mockRename, share: jest.fn(), setPinned: jest.fn() }),
}));
const mockChats = ["Rome", "Oslo"].map((title) => ({
  id: title,
  title,
  excerpt: "",
  isPinned: false,
  updatedAt: new Date(),
  createdAt: new Date(),
})) as unknown as ChatSummary[];
jest.mock("@/modules/chat/hooks/useChats", () => ({ useChats: (): object => ({ data: mockChats, isSuccess: true }) }));
const mockHits = [{ chatId: asChatId("Oslo"), messageId: asMessageId(4), content: "the fjord in spring", snippet: "the fjord in spring" }];
jest.mock("@/modules/chat/hooks/useListMessageHits", () => ({
  useListMessageHits: (term: string): object => ({ data: term.length > 0 ? mockHits : [] }),
}));

describe("the Mac's sidebar", () => {
  const onOpenChat = jest.fn<void, Parameters<MacSidebarProps["onOpenChat"]>>();
  const onDeleteChat = jest.fn<void, [ChatId, (() => void) | undefined]>();
  const show = (currentChatId: string | null): void =>
    void render(
      <MacSidebar
        currentChatId={currentChatId === null ? null : asChatId(currentChatId)}
        onOpenChat={onOpenChat}
        onNewChat={jest.fn()}
        onDeleteChat={onDeleteChat}
      />,
    );
  const search = (text: string): void => fireEvent.changeText(screen.getByTestId("sidebar-search"), text);

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useMacWindowStore.setState({ renamingId: null });
    mockSearchSignal = 0;
  });
  afterEach(() => jest.useRealTimers());

  it("clears a search that hides the row, and edits the title there", () => {
    show("Oslo");
    search("fjord");
    expect(screen.queryByTestId("sidebar-chat-Rome")).toBeNull();
    act(() => useMacWindowStore.getState().setRenaming(asChatId("Oslo")));
    expect(screen.getByTestId("sidebar-search").props.value).toBe("");
    fireEvent(screen.getByTestId("sidebar-rename"), "submitEditing", { nativeEvent: { text: "Bergen" } });
    expect(mockRename).toHaveBeenCalledWith("Oslo", "Bergen");
    expect(mockList.keys).not.toHaveLength(0);
  });

  it("renames the open chat on a second click, never on the end of a double click", () => {
    show("Rome");
    const click = (id: string): void => void fireEvent.press(screen.getByTestId(`sidebar-chat-${id}`));
    click("Oslo");
    screen.rerender(
      <MacSidebar
        currentChatId={asChatId("Oslo")}
        onOpenChat={onOpenChat}
        onNewChat={jest.fn()}
        onDeleteChat={onDeleteChat}
      />,
    );
    click("Oslo");
    expect(useMacWindowStore.getState().renamingId).toBeNull();
    expect(onOpenChat).toHaveBeenCalledTimes(1);
    act(() => void jest.advanceTimersByTime(DOUBLE_CLICK_MS));
    click("Oslo");
    expect(useMacWindowStore.getState().renamingId).toBe("Oslo");
  });

  it("keeps the list's keys when the chat to rename is not there", () => {
    show(null);
    act(() => useMacWindowStore.getState().setRenaming(asChatId("gone")));
    expect(useMacWindowStore.getState().renamingId).toBeNull();
    expect(mockList.keys).not.toHaveLength(0);
  });

  it("takes the keyboard for a search once, not each time it comes back", () => {
    show("Rome");
    expect(mockAnswerSearch).not.toHaveBeenCalled();
    screen.unmount();
    mockSearchSignal = 1;
    show("Rome");
    expect(mockAnswerSearch).toHaveBeenCalledTimes(1);
  });

  it("opens nothing once the list has lost the keyboard", () => {
    show("Rome");
    act(() => mockList.onKey("down"));
    act(() => mockList.onFocusChange?.(false));
    act(() => void jest.advanceTimersByTime(macWindow.selectRestMs * 2));
    expect(onOpenChat).not.toHaveBeenCalled();
  });

  it("opens the row just chosen before the keyboard goes to the composer", () => {
    show("Rome");
    for (const key of ["right", "escape"] as const) {
      onOpenChat.mockClear();
      const { composerFocus } = useMacWindowStore.getState();
      act(() => mockList.onKey("down"));
      act(() => mockList.onKey(key));
      act(() => mockList.onFocusChange?.(false));
      act(() => void jest.advanceTimersByTime(macWindow.selectRestMs * 2));
      expect(onOpenChat.mock.calls).toEqual([["Oslo", { isQuiet: false }]]);
      expect(useMacWindowStore.getState().composerFocus).toBe(composerFocus + 1);
    }
    // With nothing waiting, it only leaves the list.
    onOpenChat.mockClear();
    act(() => mockList.onKey("right"));
    expect(onOpenChat).not.toHaveBeenCalled();
  });

  it("opens one chat, once, in place of the open one it deletes", () => {
    show("Oslo");
    act(() => mockList.onKey("delete"));
    onDeleteChat.mock.calls[0]?.[1]?.();
    act(() => void jest.advanceTimersByTime(macWindow.selectRestMs * 2));
    expect(onOpenChat).toHaveBeenCalledTimes(1);
    expect(onOpenChat.mock.calls[0]).toEqual(["Rome", { isQuiet: true }]);
  });

  it("moves the keyboard from the list with Tab, and opens the row it rested on first", () => {
    const composer = jest.fn();
    const removeComposer = placeTabStop("composer", composer);
    show("Rome");
    act(() => mockList.onFocusChange?.(true));
    // A quiet row leaves the keyboard where it is, and here the composer of the new chat has to take it.
    act(() => mockList.onKey("down"));
    act(() => mockList.onKey("tab"));
    expect(onOpenChat.mock.calls).toEqual([["Oslo", { isQuiet: false }]]);
    expect(composer).toHaveBeenCalledTimes(1);
    act(() => mockList.onFocusChange?.(false));
    act(() => mockList.onKey("down"));
    act(() => mockList.onKey("shiftTab"));
    expect(onOpenChat).toHaveBeenLastCalledWith("Oslo", { isQuiet: true });
    expect(composer).toHaveBeenCalledTimes(1);
    removeComposer();
  });
});
