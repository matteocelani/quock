import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { ScrollView } from "react-native";
import { ChatHistoryView } from "@/components/chat/ChatHistoryView";
import type { ChatSummary } from "@/lib/db/types";
import { asChatId } from "@/lib/types/ids";

// Every row reads this once a render, so it counts the rows that were drawn.
const mockRowDrawn = jest.fn<void, [string]>();
jest.mock("@/modules/chat/hooks/useIsStreaming", () => ({
  useIsStreaming: (id: string): boolean => {
    mockRowDrawn(id);
    return false;
  },
}));
jest.mock("lucide-react-native/icons/search", () => (): null => null);
jest.mock("@/components/chat/chatStates", () => ({
  chatsEmptyState: (): object => ({}),
  chatsFailedState: {},
}));
jest.mock("@/components/chat/ChatRowRails", () => ({
  DeleteRail: (): null => null,
  PinRail: (): null => null,
}));
let mockSetShown: (isShown: boolean) => void = () => undefined;
jest.mock("@/lib/stores/shell.store", () => ({
  useIsSidebarShown: (): boolean => {
    const [isShown, setIsShown] = jest
      .requireActual<typeof React>("react")
      .useState<boolean>(false);
    mockSetShown = setIsShown;
    return isShown;
  },
}));
jest.mock("@/components/patterns/Row", () => ({
  Row: ({ children }: { children: React.ReactNode }): React.ReactNode =>
    children,
}));
jest.mock("@/components/patterns/StateView", () => ({
  StateView: (): null => null,
}));
jest.mock("@/components/patterns/AsyncContent", () => ({
  AsyncContent: ({
    children,
  }: {
    children: () => React.ReactNode;
  }): React.ReactNode => children(),
}));
jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }): React.ReactNode =>
    children,
}));
jest.mock("react-native-keyboard-controller", () => ({
  useReanimatedKeyboardAnimation: (): object => ({ height: { value: 0 } }),
}));
let mockSearch: (query: string) => void = () => undefined;
jest.mock("@/components/chat/ChatDrawerHeader", () => ({
  ChatDrawerHeader: ({
    onQueryChange,
  }: {
    onQueryChange: (query: string) => void;
  }): null => {
    mockSearch = onQueryChange;
    return null;
  },
}));
jest.mock("@/components/chat/ChatDrawerProfile", () => ({
  ChatDrawerProfile: (): null => null,
}));
jest.mock("@/components/chat/ChatRowMenu", () => ({
  ChatRowMenu: (): null => null,
}));
jest.mock("@/components/chat/ChatRenameAlert", () => ({
  ChatRenameAlert: (): null => null,
}));
jest.mock("@/components/layout/Drawer", () => ({
  DrawerScroll: ({
    children,
  }: {
    children: React.ReactNode;
  }): React.ReactNode => children,
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): object => ({}),
}));
jest.mock("@/lib/device/DeviceProvider", () => ({
  // Ten rows of 44pt high.
  useDevice: (): object => ({
    window: { width: 400, height: 440 },
    insets: { top: 0, bottom: 0 },
  }),
}));

const NOW = Date.now();
const CHATS: readonly ChatSummary[] = Array.from({ length: 6 }, (_, index) => ({
  id: asChatId(`chat-${index}`),
  title: `Chat ${index}`,
  excerpt: "",
  updatedAt: NOW - index,
  sizeBytes: 0,
  isPinned: false,
  isUnread: false,
  parentChatId: null,
}));

const noop = (): void => undefined;
const onSelectChat = jest.fn();
const HITS = [] as const;
const view = (chats: readonly ChatSummary[]): React.ReactElement => (
  <ChatHistoryView
    status="ready"
    chats={[...chats]}
    messageHits={HITS}
    userName={undefined}
    userAvatarUri={undefined}
    userPlan={undefined}
    onQueryChange={noop}
    onSelectChat={onSelectChat}
    onNewChat={noop}
    onPin={noop}
    onDelete={noop}
    onRename={noop}
    onShare={noop}
    onRetry={noop}
    onOpenSettings={noop}
  />
);

const drawnRows = (): string[] => mockRowDrawn.mock.calls.map(([id]) => id);

describe("ChatHistoryView", () => {
  beforeEach(() => {
    render(view(CHATS));
    mockRowDrawn.mockClear();
  });

  it("draws again only the chat that changed", () => {
    screen.rerender(
      view(
        CHATS.map((chat, index) =>
          index === 2 ? { ...chat, title: "Kyoto trip" } : chat,
        ),
      ),
    );
    expect(drawnRows()).toEqual(["chat-2"]);
  });

  it("draws again only the chat that moved to the top, in a list read afresh", () => {
    const [first, second, third, ...rest] = CHATS.map((chat) => ({ ...chat }));
    screen.rerender(
      view([{ ...third, updatedAt: NOW + 1 }, first, second, ...rest]),
    );
    expect(drawnRows()).toEqual(["chat-2"]);
  });

  it("still opens the chat that was tapped", () => {
    fireEvent.press(screen.getByTestId("chat-row-chat-4"));
    expect(onSelectChat).toHaveBeenCalledWith(asChatId("chat-4"));
  });

  it("draws no chat again when the drawer opens", () => {
    act(() => mockSetShown(true));
    expect(drawnRows()).toEqual([]);
  });

  it("dates the results of a kept search afresh when the drawer opens on a later day", () => {
    const written = new Date(2026, 0, 14, 9);
    jest.useFakeTimers({ now: written });
    try {
      screen.rerender(view([{ ...CHATS[0], updatedAt: written.getTime() }]));
      act(() => mockSearch("Chat"));
      expect(screen.getByText("Today")).toBeTruthy();
      jest.setSystemTime(new Date(2026, 0, 15, 9));
      act(() => mockSetShown(true));
      expect(screen.getByText("Yesterday")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  describe("with a long history", () => {
    const LONG: readonly ChatSummary[] = Array.from(
      { length: 45 },
      (_, index) => ({
        ...CHATS[0],
        id: asChatId(`long-${index}`),
        title: `Long ${index}`,
        updatedAt: NOW - index,
      }),
    );
    const drawnCount = (): number => new Set(drawnRows()).size;
    const scrollTo = (y: number, height: number): void => {
      fireEvent.scroll(screen.UNSAFE_getByType(ScrollView), {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { width: 300, height },
          layoutMeasurement: { width: 300, height: 400 },
        },
      });
    };
    const layOut = (height: number): void => {
      fireEvent(
        screen.UNSAFE_getByType(ScrollView),
        "contentSizeChange",
        300,
        height,
      );
    };

    it("draws one screenful, and the next only when the scroll nears its end", () => {
      screen.rerender(view(LONG));
      expect(drawnCount()).toBe(10);
      layOut(1200);
      scrollTo(100, 1200);
      expect(drawnCount()).toBe(10);
      scrollTo(500, 1200);
      expect(drawnCount()).toBe(20);
      // Still the old height: the rows just added are not laid out yet.
      scrollTo(520, 1200);
      expect(drawnCount()).toBe(20);
    });

    it("reaches the last chat, and goes on when more arrive after that", () => {
      screen.rerender(view(LONG.slice(0, 15)));
      layOut(440);
      scrollTo(40, 440);
      expect(drawnCount()).toBe(15);
      layOut(660);
      screen.rerender(view(LONG));
      expect(drawnCount()).toBe(20);
      scrollTo(480, 880);
      expect(drawnCount()).toBe(30);
      layOut(1320);
      scrollTo(920, 1320);
      layOut(1760);
      scrollTo(1360, 1760);
      expect(drawnCount()).toBe(45);
      expect(screen.UNSAFE_getByType(ScrollView).props.onScroll).toBe(undefined);
    });

    it("draws search results the same way", () => {
      screen.rerender(view(LONG));
      act(() => mockSearch("Long"));
      expect(screen.getAllByText("Long")).toHaveLength(10);
      scrollTo(40, 440);
      expect(screen.getAllByText("Long")).toHaveLength(20);
    });
  });
});
