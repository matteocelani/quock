import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import type { ChatSummary } from "@/lib/db/types";
import { asChatId, type ChatId } from "@/lib/types/ids";
import { useChatRowActions, type ChatRowHandlers } from "@/modules/chat/hooks/useChatRowActions";

const onPin = jest.fn<(id: ChatId, isPinned: boolean) => void>();
const onDelete = jest.fn<(id: ChatId) => void>();
const onRename = jest.fn<(id: ChatId, title: string) => void>();
const onShare = jest.fn<(id: ChatId) => void>();
const CHAT = { id: asChatId("chat-1"), title: "Kyoto trip", isPinned: false } as ChatSummary;
let rows: ChatSummary[] = [CHAT];
const HANDLERS: ChatRowHandlers = {
  onPin,
  onDelete,
  onRename,
  onShare,
  resolveChat: (id) => rows.find((c) => c.id === id),
};

function render(): ReturnType<typeof renderHook<ReturnType<typeof useChatRowActions<string>>, unknown>> {
  return renderHook(() => useChatRowActions<string>(HANDLERS));
}

describe("useChatRowActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    rows = [CHAT];
  });

  it("closes the menu before acting on its chat", () => {
    const { result } = render();
    act(() => result.current.menu.open(CHAT, "frame"));
    expect(result.current.menu.target).toEqual({ chatId: CHAT.id, anchor: "frame" });
    act(() => result.current.menu.pin());
    expect(result.current.menu.target).toBeNull();
    expect(onPin).toHaveBeenCalledWith(CHAT.id, true);
  });

  // A pin landing from elsewhere while the menu is up must not be undone by the stale long-pressed row.
  it("acts on the chat as it is when the item is picked", () => {
    const { result } = render();
    act(() => result.current.menu.open(CHAT, "frame"));
    rows = [{ ...CHAT, title: "Osaka trip", isPinned: true }];
    act(() => result.current.menu.pin());
    expect(onPin).toHaveBeenCalledWith(CHAT.id, false);
    act(() => result.current.menu.open(CHAT, "frame"));
    act(() => result.current.menu.rename());
    act(() => result.current.menu.onClosed());
    expect(result.current.rename.value).toBe("Osaka trip");
  });

  it("keeps the same open while the list and the menu change, so the rows hold", () => {
    const { result, rerender } = renderHook(
      ({ resolveChat }: Pick<ChatRowHandlers, "resolveChat">) => useChatRowActions<string>({ ...HANDLERS, resolveChat }),
      { initialProps: { resolveChat: HANDLERS.resolveChat } },
    );
    const { open } = result.current.menu;
    rerender({ resolveChat: () => CHAT });
    act(() => open(CHAT, "frame"));
    expect(result.current.menu.target).not.toBeNull();
    expect(result.current.menu.open).toBe(open);
  });

  it("does nothing from a menu that is already closed", () => {
    const { result } = render();
    act(() => result.current.menu.share());
    expect(onShare).not.toHaveBeenCalled();
  });

  it("renames with the trimmed title, and refuses an empty one", () => {
    const { result } = render();
    act(() => result.current.menu.open(CHAT, "frame"));
    act(() => result.current.menu.rename());
    expect(result.current.rename.isOpen).toBe(false);
    act(() => result.current.menu.onClosed());
    expect(result.current.rename).toMatchObject({ isOpen: true, value: "Kyoto trip" });
    act(() => result.current.rename.setValue("   "));
    expect(result.current.rename.isConfirmDisabled).toBe(true);
    act(() => result.current.rename.confirm());
    expect(onRename).not.toHaveBeenCalled();
    act(() => result.current.rename.setValue("  Osaka  "));
    act(() => result.current.rename.confirm());
    expect(onRename).toHaveBeenCalledWith(CHAT.id, "Osaka");
    expect(result.current.rename.isOpen).toBe(false);
  });

  it("keeps one swipe rail open: a rail that opens closes the one before it", () => {
    const { result } = render();
    const first = { close: jest.fn<() => void>() };
    const second = { close: jest.fn<() => void>() };
    act(() => result.current.onSwipeOpen(first));
    act(() => result.current.onSwipeOpen(second));
    expect(first.close).toHaveBeenCalledTimes(1);
    expect(second.close).not.toHaveBeenCalled();
  });

  // A forgotten rail is not closed again by the next swipe: the row it belonged to is gone or already shut.
  it.each(["delete", "rename confirm", "rename cancel"] as const)("forgets the open rail on %s", (step) => {
    const { result } = render();
    const opened = { close: jest.fn<() => void>() };
    const next = { close: jest.fn<() => void>() };
    act(() => result.current.onSwipeOpen(opened));
    act(() => result.current.rename.start(CHAT));
    act(() => {
      if (step === "delete") result.current.delete(CHAT.id);
      if (step === "rename confirm") result.current.rename.confirm();
      if (step === "rename cancel") result.current.rename.cancel();
    });
    act(() => result.current.onSwipeOpen(next));
    expect(opened.close).not.toHaveBeenCalled();
  });

  it("a delete passes the chat on", () => {
    const { result } = render();
    act(() => result.current.delete(CHAT.id));
    expect(onDelete).toHaveBeenCalledWith(CHAT.id);
  });
});
