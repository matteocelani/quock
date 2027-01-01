import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import type { KeyCommand } from "@/modules/chat/lib/composerIntake";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { attachLimitToast } from "@/lib/hooks/toastCatalog";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { useDismissable } from "@/lib/hooks/useDismissable";
import { asChatId, asMessageId, type MessageId } from "@/lib/types/ids";
import { ATTACHMENT_MAX_TOTAL_BYTES, ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import { useComposerSend, type UseComposerSendArgs } from "@/modules/chat/hooks/useComposerSend";
import type { SendMessageInput } from "@/modules/chat/hooks/useSendMessage";
import { useChatBusyStore, type PendingRewrite } from "@/modules/chat/stores/chatBusy.store";
import { useChatDraftsStore } from "@/modules/chat/stores/chatDrafts.store";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import type { AddedFiles, UiAttachment } from "@/modules/chat/types";

const mockSend = jest.fn<(input: SendMessageInput) => Promise<void>>();
const mockAbort = jest.fn<() => void>();
const mockSetText = jest.fn<(text: string) => void>();
const mockEditSend = jest.fn<(id: MessageId, content: string, added?: AddedFiles) => void>();
const mockClear = jest.fn<() => void>();
const mockTake = jest.fn<(ids: ReadonlySet<string>) => UiAttachment[]>();
let mockIsStreaming = false;
let mockKeyListener: ((command: KeyCommand) => void) | null = null;

const mockKeep = jest.fn<(work: Promise<unknown>) => void>();
let mockIsOnScreen = true;
jest.mock("expo-router", () => ({ useIsFocused: (): boolean => mockIsOnScreen }));
jest.mock("@/modules/chat/lib/attachmentFiles", () => ({
  keepFilesWhile: (work: Promise<unknown>): Promise<unknown> => {
    mockKeep(work);
    work.catch(() => undefined);
    return work;
  },
  holdFiles: (): void => undefined,
  releaseFiles: (): void => undefined,
}));
jest.mock("@/modules/chat/hooks/useIsStreaming", () => ({
  useIsStreaming: (): boolean => mockIsStreaming,
}));
jest.mock("@/modules/chat/hooks/useSendMessage", () => ({
  useSendMessage: (): object => ({ send: mockSend, abort: mockAbort }),
}));
const mockToast = jest.fn<(options: ToastOptions) => void>();
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): ((options: ToastOptions) => void) => mockToast }));
jest.mock("@/lib/hooks/useHaptics", () => ({
  useHaptics: (): object => ({ light: (): void => undefined, medium: (): void => undefined }),
}));
jest.mock("@/modules/chat/lib/composerIntake", () => ({
  onKeyCommand: (listener: (command: KeyCommand) => void): (() => void) => {
    mockKeyListener = listener;
    return (): void => {
      mockKeyListener = null;
    };
  },
}));

const CHAT = asChatId("chat-1");

function attachment(id: string, status: UiAttachment["status"]): UiAttachment {
  return { id, filename: `${id}.jpg`, uri: `file://${id}.jpg`, sizeBytes: 10, status };
}

function args(overrides: Partial<UseComposerSendArgs> = {}): UseComposerSendArgs {
  return {
    chatId: CHAT,
    text: "  hello  ",
    setText: mockSetText,
    editingId: null,
    hasModel: true,
    attachments: [],
    isWebSearchOn: false,
    onEditSend: mockEditSend,
    onClearAttachments: mockClear,
    onTakeAttachments: mockTake,
    ...overrides,
  };
}

function render(initial: UseComposerSendArgs = args()): ReturnType<typeof renderHook<ReturnType<typeof useComposerSend>, UseComposerSendArgs>> {
  return renderHook((props: UseComposerSendArgs) => useComposerSend(props), { initialProps: initial });
}

function lastInput(): SendMessageInput {
  const call = mockSend.mock.calls.at(-1);
  if (call === undefined) throw new Error("nothing sent");
  return call[0];
}

describe("useComposerSend", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockIsStreaming = false;
    mockSend.mockResolvedValue(undefined);
    useChatBusyStore.setState(useChatBusyStore.getInitialState());
  });

  describe("send", () => {
    it("sends what the field holds on Return, the letter React has not drawn yet included", () => {
      const { result } = render(args({ text: "hell" }));
      act(() => result.current.submit("  "));
      expect(mockSend).not.toHaveBeenCalled();
      act(() => result.current.submit("hello"));
      expect(lastInput().text).toBe("hello");
    });

    it("holds the files until the turn is stored, the chat left meanwhile or not, and no longer", async () => {
      mockSend.mockReturnValue(new Promise(() => undefined));
      const { result, unmount } = render(args({ attachments: [attachment("a", "ready")] }));
      act(() => result.current.send());
      let isOver = false;
      void mockKeep.mock.calls[0]?.[0].then(() => {
        isOver = true;
      });
      unmount();
      await act(async () => undefined);
      expect(isOver).toBe(false);
      lastInput().onPersisted?.();
      await act(async () => undefined);
      expect(isOver).toBe(true);
    });

    it("takes the draft of a chat left while its turn is being stored, and returns it when that fails", async () => {
      const drafts = (): object => useChatDraftsStore.getState().texts;
      const leaveWhileSending = async (): Promise<(error: Error) => void> => {
        let fail: (error: Error) => void = () => undefined;
        mockSend.mockReturnValueOnce(new Promise<void>((_resolve, reject) => (fail = reject)));
        useChatDraftsStore.getState().keep("new:me", "  hello  ", []);
        const { result, unmount } = render(args({ draftKey: "new:me" }));
        act(() => result.current.send());
        expect(drafts()).toEqual({ "new:me": "  hello  " });
        unmount();
        expect(drafts()).toEqual({});
        return fail;
      };
      (await leaveWhileSending())(new Error("disk full"));
      await act(async () => undefined);
      expect(drafts()).toEqual({ "new:me": "  hello  " });
      // What was written there meanwhile follows it.
      const fail = await leaveWhileSending();
      useChatDraftsStore.getState().keep("new:me", "another", []);
      fail(new Error("disk full"));
      await act(async () => undefined);
      expect(drafts()).toEqual({ "new:me": "  hello  \nanother" });
      useChatDraftsStore.getState().forgetAll();
    });

    it("hands a failed send to the composer that shows its draft by then, and Try Again sends from there", async () => {
      let fail: (error: Error) => void = () => undefined;
      mockSend.mockReturnValueOnce(new Promise<void>((_resolve, reject) => (fail = reject)));
      const files = [attachment("a", "ready")];
      const left = render(args({ draftKey: "new:me", attachments: files }));
      act(() => left.result.current.send());
      left.unmount();
      const opened = asChatId("chat-2");
      const { unmount } = render(args({ chatId: opened, draftKey: "new:me", text: "  hello  " }));
      fail(new Error("disk full"));
      await act(async () => undefined);
      expect(useChatDraftsStore.getState().texts).toEqual({});
      expect(useComposerRestoreStore.getState().take(opened)).toEqual({ chatId: opened, text: "  hello  ", attachments: files });
      mockSend.mockClear();
      act(() => useComposerRestoreStore.getState().sendAgain(CHAT));
      expect(mockSend).not.toHaveBeenCalled();
      act(() => useComposerRestoreStore.getState().sendAgain(CHAT, "new:me"));
      expect(lastInput().text).toBe("hello");
      unmount();
    });

    it("leaves what is written after the turn is stored to the chat's draft", () => {
      mockSend.mockReturnValue(new Promise(() => undefined));
      const { result, unmount } = render(args({ draftKey: "one" }));
      act(() => result.current.send());
      act(() => lastInput().onPersisted?.());
      useChatDraftsStore.getState().keep("one", "next question", []);
      unmount();
      expect(useChatDraftsStore.getState().texts).toEqual({ one: "next question" });
      useChatDraftsStore.getState().forgetAll();
    });

    it("sends the trimmed draft with its ready files and the search flag", () => {
      const { result } = render(args({ attachments: [attachment("a", "ready")], isWebSearchOn: true }));
      act(() => result.current.send());
      expect(mockSend).toHaveBeenCalledTimes(1);
      expect(lastInput()).toMatchObject({ text: "hello", webSearch: true, attachments: [attachment("a", "ready")] });
    });

    it("clears the field and the files only once the turn is persisted", () => {
      const { result } = render();
      act(() => result.current.send());
      expect(mockSetText).not.toHaveBeenCalled();
      act(() => lastInput().onPersisted?.());
      expect(mockSetText).toHaveBeenCalledWith("");
      expect(mockClear).toHaveBeenCalledTimes(1);
    });

    it("sends once, however often it is tapped before the send settles", async () => {
      let settle: () => void = () => undefined;
      mockSend.mockReturnValueOnce(new Promise<void>((resolve) => (settle = resolve)));
      const { result } = render();
      act(() => {
        result.current.send();
        result.current.send();
      });
      expect(mockSend).toHaveBeenCalledTimes(1);
      await act(async () => settle());
      act(() => result.current.send());
      expect(mockSend).toHaveBeenCalledTimes(2);
    });

    it("refuses an empty draft, a missing model, an invalid file or files that overflow the request", () => {
      const cases: Partial<UseComposerSendArgs>[] = [
        { text: "   " },
        { hasModel: false },
        { attachments: [attachment("a", "invalid")] },
        { attachments: [{ ...attachment("a", "ready"), sizeBytes: Number.MAX_SAFE_INTEGER }] },
      ];
      for (const overrides of cases) {
        const { result } = render(args(overrides));
        expect(result.current.isSendEnabled).toBe(false);
        act(() => result.current.send());
      }
      expect(mockSend).not.toHaveBeenCalled();
    });

    it("waits for a photo being prepared, then sends once it is ready", () => {
      const { result, rerender } = render(args({ attachments: [attachment("a", "preparing")] }));
      expect(result.current.isSendEnabled).toBe(true);
      act(() => result.current.send());
      expect(mockSend).not.toHaveBeenCalled();
      rerender(args({ attachments: [attachment("a", "ready")] }));
      expect(mockSend).toHaveBeenCalledTimes(1);
    });

    it("drops a queued send when the chat changes", () => {
      const { result, rerender } = render(args({ attachments: [attachment("a", "preparing")] }));
      act(() => result.current.send());
      rerender(args({ chatId: asChatId("chat-2"), attachments: [attachment("a", "preparing")] }));
      rerender(args({ chatId: asChatId("chat-2"), attachments: [attachment("a", "ready")] }));
      expect(mockSend).not.toHaveBeenCalled();
    });

    it("sends an edit to its owner instead of a new turn", () => {
      const { result } = render(args({ editingId: asMessageId(3), text: " reworded " }));
      act(() => result.current.send());
      expect(mockEditSend).toHaveBeenCalledWith(asMessageId(3), "reworded");
      expect(mockSend).not.toHaveBeenCalled();
    });

    it("sends an edit with the files added to it, which leave the tray while it is on its way", () => {
      const files = [attachment("a", "ready")];
      mockTake.mockReturnValue(files);
      const { result, unmount } = render(args({ editingId: asMessageId(3), attachments: files, draftKey: "one" }));
      act(() => result.current.send());
      const added = mockEditSend.mock.calls[0]?.[2];
      expect(mockEditSend).toHaveBeenCalledWith(asMessageId(3), "hello", added);
      expect(added?.take()).toEqual(files);
      expect(mockTake).toHaveBeenCalledWith(new Set(["a"]));
      // A failed edit gives them back to the tray on screen.
      added?.giveBack(files);
      expect(useComposerRestoreStore.getState().take(CHAT)).toEqual({ chatId: CHAT, text: "", attachments: files });
      unmount();
      expect(mockClear).not.toHaveBeenCalled();
    });

    it("returns the files of an edit that failed after its chat was left to that chat's draft, and Try Again takes them from there once", () => {
      const files = [attachment("a", "ready")];
      const draft = attachment("b", "ready");
      const { result, unmount } = render(args({ editingId: asMessageId(3), attachments: files, draftKey: "one" }));
      act(() => result.current.send());
      unmount();
      const added = mockEditSend.mock.calls[0]?.[2];
      useChatDraftsStore.getState().keep("one", "next question", [draft]);
      added?.giveBack(files);
      expect(useChatDraftsStore.getState().files).toEqual({ one: [...files, draft] });
      expect(added?.take()).toEqual(files);
      expect(added?.take()).toEqual([]);
      expect(useChatDraftsStore.getState().files).toEqual({ one: [draft] });
      expect(useChatDraftsStore.getState().texts).toEqual({ one: "next question" });
      useChatDraftsStore.getState().forgetAll();
    });

    it("keeps them for Try Again where no draft is kept once the chat is left", () => {
      const files = [attachment("a", "ready")];
      const { result, unmount } = render(args({ editingId: asMessageId(3), attachments: files }));
      act(() => result.current.send());
      unmount();
      const added = mockEditSend.mock.calls[0]?.[2];
      added?.giveBack(files);
      expect(added?.take()).toEqual(files);
      expect(added?.take()).toEqual([]);
    });

    it("says so instead of sending more files than a message carries, and drops none", () => {
      const attachments = Array.from({ length: ATTACHMENT_SELECTION_LIMIT + 1 }, (_, n) => attachment(`f${n}`, "ready"));
      const { result } = render(args({ attachments }));
      act(() => result.current.send());
      expect(mockSend).not.toHaveBeenCalled();
      expect(mockToast).toHaveBeenCalledWith(attachLimitToast("files", ATTACHMENT_SELECTION_LIMIT));
    });

    it("holds an edit back for a bad file, and for files too large beside those the message has", () => {
      const half = { ...attachment("a", "ready"), sizeBytes: ATTACHMENT_MAX_TOTAL_BYTES / 2 };
      const cases: [Partial<UseComposerSendArgs>, boolean][] = [
        [{ attachments: [attachment("a", "invalid")] }, false],
        [{ attachments: [half], keptBytes: ATTACHMENT_MAX_TOTAL_BYTES / 2 + 1 }, false],
        [{ attachments: [half], keptBytes: ATTACHMENT_MAX_TOTAL_BYTES / 2 }, true],
        // Nothing added: the words alone can always be changed.
        [{ keptBytes: ATTACHMENT_MAX_TOTAL_BYTES + 1 }, true],
      ];
      for (const [overrides, isAllowed] of cases) {
        mockEditSend.mockClear();
        const { result } = render(args({ editingId: asMessageId(3), ...overrides }));
        expect(result.current.isSendEnabled).toBe(isAllowed);
        act(() => result.current.send());
        expect(mockEditSend).toHaveBeenCalledTimes(isAllowed ? 1 : 0);
      }
    });

    it("waits for a photo added to an edit, and forgets the wait when the edit is stopped", () => {
      const editing = (status: UiAttachment["status"]): UseComposerSendArgs => args({ editingId: asMessageId(3), attachments: [attachment("a", status)] });
      const { result, rerender } = render(editing("preparing"));
      act(() => result.current.send());
      expect(mockEditSend).not.toHaveBeenCalled();
      rerender(editing("ready"));
      expect(mockEditSend).toHaveBeenCalledTimes(1);
      rerender(editing("preparing"));
      act(() => result.current.send());
      rerender(args({ attachments: [attachment("a", "ready")] }));
      expect(mockEditSend).toHaveBeenCalledTimes(1);
      expect(mockSend).not.toHaveBeenCalled();
    });

    it("does not send an edit begun while the draft's send waits for its photo", () => {
      const { result, rerender } = render(args({ attachments: [attachment("a", "preparing")] }));
      act(() => result.current.send());
      rerender(args({ editingId: asMessageId(3) }));
      expect(mockEditSend).not.toHaveBeenCalled();
    });
  });

  // The conversation's busy rule: a running reply turns the button into stop; a starting Continue or a branch being
  // copied holds every new turn back.
  describe("busy", () => {
    it.each(["continue", "fork"] as const)("refuses a send while a %s is pending in this chat", (kind: PendingRewrite) => {
      act(() => useChatBusyStore.getState().begin(kind, CHAT));
      const { result } = render();
      act(() => result.current.send());
      act(() => result.current.submit());
      expect(mockSend).not.toHaveBeenCalled();
      expect(mockSetText).not.toHaveBeenCalled();
      act(() => useChatBusyStore.getState().end(kind, CHAT));
      act(() => result.current.send());
      expect(mockSend).toHaveBeenCalledTimes(1);
    });

    it("a pending rewrite in another chat holds nothing back", () => {
      act(() => useChatBusyStore.getState().begin("continue", asChatId("chat-2")));
      const { result } = render();
      act(() => result.current.send());
      expect(mockSend).toHaveBeenCalledTimes(1);
    });

    it("a send queued behind a photo waits out a reply or a Continue that started meanwhile, then goes", () => {
      const { result, rerender } = render(args({ attachments: [attachment("a", "preparing")] }));
      act(() => result.current.send());
      mockIsStreaming = true;
      rerender(args({ attachments: [attachment("a", "ready")] }));
      expect(mockAbort).not.toHaveBeenCalled();
      expect(mockSend).not.toHaveBeenCalled();
      mockIsStreaming = false;
      act(() => useChatBusyStore.getState().begin("continue", CHAT));
      rerender(args({ attachments: [attachment("a", "ready")] }));
      expect(mockSend).not.toHaveBeenCalled();
      act(() => useChatBusyStore.getState().end("continue", CHAT));
      expect(mockSend).toHaveBeenCalledTimes(1);
    });
  });

  describe("stop", () => {
    it("stops the running reply from the button, never from Return", () => {
      mockIsStreaming = true;
      const { result } = render();
      expect(result.current.isStopMode).toBe(true);
      act(() => result.current.submit());
      expect(mockAbort).not.toHaveBeenCalled();
      act(() => result.current.send());
      expect(mockAbort).toHaveBeenCalledTimes(1);
      expect(mockSend).not.toHaveBeenCalled();
    });

    it("stops from the hardware keyboard only while a reply runs", () => {
      const { rerender } = render();
      act(() => mockKeyListener?.("stopReply"));
      expect(mockAbort).not.toHaveBeenCalled();
      mockIsStreaming = true;
      rerender(args());
      act(() => mockKeyListener?.("stopReply"));
      expect(mockAbort).toHaveBeenCalledTimes(1);
    });

    it("lets Esc close a sheet over the chat before it stops the reply", () => {
      mockIsStreaming = true;
      const onDismiss = jest.fn<() => void>();
      const sheet = renderHook(() => useDismissable(true, onDismiss));
      render();
      act(() => mockKeyListener?.("stopReply"));
      expect(onDismiss).toHaveBeenCalledTimes(1);
      expect(mockAbort).not.toHaveBeenCalled();
      sheet.unmount();
      act(() => mockKeyListener?.("stopReply"));
      expect(mockAbort).toHaveBeenCalledTimes(1);
    });

    it("leaves Esc to Settings while it is open over the chat", () => {
      mockIsStreaming = true;
      mockIsOnScreen = false;
      render();
      act(() => mockKeyListener?.("stopReply"));
      mockIsOnScreen = true;
      expect(mockAbort).not.toHaveBeenCalled();
    });

    it("lets the reply go on when Esc is pressed in another window of the Mac", () => {
      mockIsStreaming = true;
      render();
      act(() => useMacWindowStore.getState().setFrontWindow("models"));
      act(() => mockKeyListener?.("stopReply"));
      expect(mockAbort).not.toHaveBeenCalled();
      act(() => useMacWindowStore.getState().setFrontWindow("main"));
      act(() => mockKeyListener?.("stopReply"));
      expect(mockAbort).toHaveBeenCalledTimes(1);
    });

    it("lets an edit replace the running reply instead of stopping it", () => {
      mockIsStreaming = true;
      const { result } = render(args({ editingId: asMessageId(3) }));
      expect(result.current.isStopMode).toBe(false);
      act(() => result.current.send());
      expect(mockAbort).not.toHaveBeenCalled();
      expect(mockEditSend).toHaveBeenCalledTimes(1);
    });
  });

  it("gives the failed-send toast a Try Again that sends what the field holds now", () => {
    const { rerender } = render(args({ text: "first" }));
    rerender(args({ text: "second" }));
    act(() => useComposerRestoreStore.getState().sendAgain(CHAT));
    expect(lastInput().text).toBe("second");
  });
});
