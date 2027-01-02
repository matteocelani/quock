import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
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
const mockResultDrawn = jest.fn<void, []>();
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
  useShellStoreApi: (): object => ({ getState: (): object => ({ isSidebarOpen: false }) }),
}));
jest.mock("@/components/patterns/Row", () => ({
  Row: ({ children }: { children: React.ReactNode }): React.ReactNode => {
    mockResultDrawn();
    return children;
  },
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
    let idleTask: (() => void) | null = null;
    const runIdle = (): void => {
      const task = idleTask;
      idleTask = null;
      act(() => task?.());
    };
    const original = {
      requestIdleCallback: globalThis.requestIdleCallback,
      cancelIdleCallback: globalThis.cancelIdleCallback,
    };
    beforeEach(() => {
      idleTask = null;
      Object.assign(globalThis, {
        requestIdleCallback: (task: () => void): number => {
          idleTask = task;
          return 1;
        },
        cancelIdleCallback: (): void => {
          idleTask = null;
        },
      });
    });
    afterEach(() => {
      Object.assign(globalThis, original);
    });

    it("draws one screenful, then every other chat in idle steps", () => {
      screen.rerender(view(LONG));
      expect(drawnCount()).toBe(10);
      mockRowDrawn.mockClear();
      runIdle();
      // Only the new rows: the ones already there are left alone.
      expect(drawnRows()).toEqual(LONG.slice(10, 20).map(({ id }) => id));
      while (idleTask !== null) runIdle();
      expect(drawnCount()).toBe(35);
      expect(screen.getAllByTestId(/^chat-row-long-/)).toHaveLength(45);
    });

    it("draws nothing ahead when a screenful is all there is", () => {
      screen.rerender(view(LONG.slice(0, 10)));
      expect(idleTask).toBeNull();
    });

    it("goes on by itself when more chats arrive later", () => {
      screen.rerender(view(LONG.slice(0, 15)));
      while (idleTask !== null) runIdle();
      screen.rerender(view(LONG));
      while (idleTask !== null) runIdle();
      expect(screen.getAllByTestId(/^chat-row-long-/)).toHaveLength(45);
    });

    it("draws search results the same way", () => {
      screen.rerender(view(LONG));
      act(() => mockSearch("Long"));
      expect(screen.getAllByText("Long")).toHaveLength(10);
      mockResultDrawn.mockClear();
      runIdle();
      expect(mockResultDrawn).toHaveBeenCalledTimes(10);
      while (idleTask !== null) runIdle();
      expect(screen.getAllByText("Long")).toHaveLength(45);
    });

    it("stops drawing ahead once the list is gone", () => {
      screen.rerender(view(LONG));
      screen.unmount();
      expect(idleTask).toBeNull();
    });
  });
});
