import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import { CloudAPIError, ContextTooLongError, markSaidOnReply, OnDeviceModelError } from "@/lib/api/errors";
import type { DbMessage } from "@/lib/db/types";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { asChatId, asMessageId, type ChatId, type MessageId } from "@/lib/types/ids";
import { useConversationActions } from "@/modules/chat/hooks/useConversationActions";
import type { RewriteOptions, SendMessageInput } from "@/modules/chat/hooks/useSendMessage";
import { useBranchResumeStore } from "@/modules/chat/stores/branchResume.store";
import { useChatBusyStore } from "@/modules/chat/stores/chatBusy.store";
import { usePausedReplyStore } from "@/modules/chat/stores/pausedReply.store";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import type { AddedFiles, EditFiles, UiAttachment } from "@/modules/chat/types";

const mockSend = jest.fn<(input: SendMessageInput) => Promise<void>>();
const mockRetry = jest.fn<(id: MessageId, options?: RewriteOptions) => Promise<void>>();
const mockContinue = jest.fn<(id: MessageId) => Promise<void>>();
const mockEditAndResend = jest.fn<(id: MessageId, content: string, files?: EditFiles) => Promise<void>>();
const mockAbort = jest.fn<() => void>();
const mockCreateFork = jest.fn<(input: { sourceId: ChatId; upToMessageId: MessageId }) => Promise<{ id: ChatId; title: string }>>();
const mockReplace = jest.fn<(href: string) => void>();
const mockToast = jest.fn<(options: ToastOptions) => void>();
const mockResolveExcerpt = jest.fn<(messages: unknown, key: string) => string>();
let mockIsStreaming = false;
let mockIsWebSearchOn = false;
let mockSendModel: object | null = { name: "glm-5.3" };
let mockRemovedName: string | null = null;

jest.mock("expo-router", () => ({
  useRouter: (): { replace: (href: string) => void } => ({ replace: mockReplace }),
}));
jest.mock("@/lib/hooks/useToast", () => ({
  useToast: (): ((options: ToastOptions) => void) => mockToast,
}));
jest.mock("@/lib/stores/settings.store", () => ({
  useSettingsStore: <T,>(select: (s: { deepDiveInstruction: string | null; webSearchInstruction: string | null }) => T): T =>
    select({ deepDiveInstruction: null, webSearchInstruction: "Look it up:" }),
}));
jest.mock("@/modules/chat/hooks/useIsStreaming", () => ({
  useIsStreaming: (): boolean => mockIsStreaming,
}));
jest.mock("@/modules/chat/hooks/useSendMessage", () => ({
  useSendMessage: (): object => ({
    send: mockSend,
    retry: mockRetry,
    continueTurn: mockContinue,
    editAndResend: mockEditAndResend,
    abort: mockAbort,
    isStreaming: false,
  }),
}));
jest.mock("@/modules/chat/hooks/useCreateFork", () => ({
  useCreateFork: (): object => ({ mutateAsync: mockCreateFork }),
}));
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => ({
  useChatComposerModes: (): object => ({ webSearchEnabled: mockIsWebSearchOn }),
}));
jest.mock("@/modules/chat/lib/excerptSelection", () => ({
  resolveExcerpt: (messages: unknown, key: string): string => mockResolveExcerpt(messages, key),
}));
jest.mock("@/modules/models/hooks/useChatModel", () => ({
  useChatModel: (): object => ({
    model: { name: "glm-5.3" },
    sendModel: mockSendModel,
    removedName: mockRemovedName,
  }),
}));
jest.mock("@/modules/chat/hooks/useSendBlock", () => ({ useCanSearchWeb: (): boolean => true }));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({
}));

const CHAT = asChatId("chat-7");
const BRANCH = asChatId("chat-8");

function message(id: number, role: "user" | "assistant", content = `m${id}`): DbMessage {
  return {
    id: asMessageId(id),
    chatId: CHAT,
    role,
    content,
    thinking: null,
    model: null,
    createdAt: id,
    updatedAt: id,
    thinkingTimeStart: null,
    thinkingTimeEnd: null,
    status: "complete",
    errorCode: null,
    webSearchFailed: false,
    sentWithThink: false,
    sentWithWebSearch: false,
    hasReadWeb: false,
    versionIndex: 0,
    versionCount: 1,
  };
}

// Two turns: the first is "older" (a later turn follows it), the second is the last.
const THREAD: DbMessage[] = [
  message(1, "user", "first prompt"),
  message(2, "assistant"),
  message(3, "user", "second prompt"),
  message(4, "assistant"),
];

// The same thread as a pause leaves it: its last reply cut short.
const PAUSED_THREAD: DbMessage[] = [...THREAD.slice(0, -1), { ...message(4, "assistant"), status: "interrupted" }];

const NOTES: UiAttachment = { id: "att-1", filename: "notes.txt", uri: "file:///notes.txt", sizeBytes: 5, status: "ready" };

// The mounted composer: Try Again goes through it, so what the field holds is what leaves.
function registerField(content: string, send: (content: string) => void): void {
  useComposerRestoreStore.getState().registerSender({ chatId: CHAT, send: () => send(content), take: () => [] });
}

interface Props {
  chatId: ChatId;
  messages: readonly DbMessage[];
}

function render(messages: readonly DbMessage[] = THREAD): ReturnType<typeof renderHook<ReturnType<typeof useConversationActions>, Props>> {
  return renderHook((props: Props) => useConversationActions(props), { initialProps: { chatId: CHAT, messages } });
}

// A promise the test settles by hand, to hold an action "in flight".
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (err: unknown) => void } {
  let resolve: (value: T) => void = () => undefined;
  let reject: (err: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function lastToast(): ToastOptions {
  const call = mockToast.mock.calls.at(-1);
  if (call === undefined) throw new Error("no toast");
  return call[0];
}

describe("useConversationActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    AppState.currentState = "active";
    mockIsStreaming = false;
    mockIsWebSearchOn = false;
    mockSendModel = { name: "glm-5.3" };
    mockRemovedName = null;
    mockSend.mockResolvedValue(undefined);
    mockRetry.mockResolvedValue(undefined);
    mockContinue.mockResolvedValue(undefined);
    mockEditAndResend.mockResolvedValue(undefined);
    mockCreateFork.mockResolvedValue({ id: BRANCH, title: "Branch · Trip" });
    mockResolveExcerpt.mockReturnValue("the passage");
    useBranchResumeStore.setState({ pending: null });
    useEditMessageStore.setState({ editing: null });
    useComposerRestoreStore.setState({ sender: null });
    // A Continue or branch a test leaves in flight must not hold the next test's chat.
    usePausedReplyStore.setState(usePausedReplyStore.getInitialState());
    useChatBusyStore.setState(useChatBusyStore.getInitialState());
  });

  describe("retry", () => {
    it("retries the last reply straight away", () => {
      const { result } = render();
      act(() => result.current.rewrite.requestRetry(asMessageId(4)));
      expect(mockRetry).toHaveBeenCalledWith(asMessageId(4), undefined);
      expect(result.current.rewrite.kind).toBeNull();
    });

    it("asks first on an older reply, and Delete Later Replies retries it with the later turns dropped", () => {
      const { result } = render();
      act(() => result.current.rewrite.requestRetry(asMessageId(2)));
      expect(mockRetry).not.toHaveBeenCalled();
      expect(result.current.rewrite.kind).toBe("retry");
      act(() => result.current.rewrite.confirmDeleteLater());
      expect(mockRetry).toHaveBeenCalledWith(asMessageId(2), { shouldDeleteLater: true });
      expect(result.current.rewrite.kind).toBeNull();
    });

    it("cancel closes the question and runs nothing", () => {
      const { result } = render();
      act(() => result.current.rewrite.requestRetry(asMessageId(2)));
      act(() => result.current.rewrite.cancel());
      expect(result.current.rewrite.kind).toBeNull();
      expect(mockRetry).not.toHaveBeenCalled();
      expect(mockCreateFork).not.toHaveBeenCalled();
    });

    it("toasts a failed retry, whose Try Again retries the same reply", async () => {
      mockRetry.mockRejectedValueOnce(new Error("offline"));
      const { result } = render();
      act(() => result.current.rewrite.requestRetry(asMessageId(4)));
      await flush();
      expect(lastToast().title).toBe("Couldn't retry this reply.");
      lastToast().action?.onPress();
      expect(mockRetry).toHaveBeenCalledTimes(2);
      expect(mockRetry).toHaveBeenLastCalledWith(asMessageId(4), undefined);
    });
  });

  describe("branch", () => {
    it("Retry in a Branch copies the chat up to the prompt, opens the branch and hands it the prompt to send", async () => {
      const { result } = render();
      act(() => result.current.rewrite.requestRetry(asMessageId(2)));
      act(() => result.current.rewrite.confirmBranch());
      expect(mockCreateFork).toHaveBeenCalledWith({ sourceId: CHAT, upToMessageId: asMessageId(1) });
      expect(result.current.isForking).toBe(true);
      await flush();
      expect(useBranchResumeStore.getState().pending).toEqual({ chatId: BRANCH, content: "first prompt" });
      expect(mockReplace).toHaveBeenCalledWith(`/c/${BRANCH}`);
      expect(lastToast()).toMatchObject({ title: "Branch ready", description: "Branch · Trip" });
      lastToast().action?.onPress();
      expect(mockReplace).toHaveBeenLastCalledWith(`/c/${CHAT}`);
      expect(result.current.isForking).toBe(false);
    });

    it("Send in a Branch ends the edit and hands the edited text to the branch", async () => {
      useEditMessageStore.setState({ editing: { chatId: CHAT, messageId: asMessageId(1), content: "first prompt" } });
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(1), "reworded"));
      expect(result.current.rewrite.kind).toBe("edit");
      expect(useEditMessageStore.getState().editing).not.toBeNull();
      act(() => result.current.rewrite.confirmBranch());
      expect(useEditMessageStore.getState().editing).toBeNull();
      expect(mockCreateFork).toHaveBeenCalledWith({ sourceId: CHAT, upToMessageId: asMessageId(1) });
      await flush();
      expect(useBranchResumeStore.getState().pending).toEqual({ chatId: BRANCH, content: "reworded" });
      expect(mockEditAndResend).not.toHaveBeenCalled();
    });

    it.each(["streaming", "continuing"] as const)(
      "Send in a Branch refused while %s keeps the edit in the composer",
      (busy) => {
        useEditMessageStore.setState({ editing: { chatId: CHAT, messageId: asMessageId(1), content: "first prompt" } });
        if (busy === "continuing") mockContinue.mockReturnValueOnce(deferred<void>().promise);
        mockIsStreaming = busy === "streaming";
        const { result } = render();
        if (busy === "continuing") act(() => result.current.continueTurn(asMessageId(4)));
        act(() => result.current.rewrite.requestEdit(asMessageId(1), "reworded"));
        expect(result.current.rewrite.kind).toBe("edit");
        act(() => result.current.rewrite.confirmBranch());
        expect(mockCreateFork).not.toHaveBeenCalled();
        expect(useEditMessageStore.getState().editing).not.toBeNull();
      },
    );

    it("Branch from a reply copies up to it and sends nothing on arrival", async () => {
      const { result } = render();
      act(() => result.current.fork(asMessageId(2)));
      expect(mockCreateFork).toHaveBeenCalledWith({ sourceId: CHAT, upToMessageId: asMessageId(2) });
      await flush();
      expect(useBranchResumeStore.getState().pending).toBeNull();
      expect(mockReplace).toHaveBeenCalledWith(`/c/${BRANCH}`);
    });

    it("a branch that lands after the screen left does not navigate, and its toast opens it", async () => {
      const fork = deferred<{ id: ChatId; title: string }>();
      mockCreateFork.mockReturnValueOnce(fork.promise);
      const { result, unmount } = render();
      act(() => result.current.fork(asMessageId(2)));
      unmount();
      fork.resolve({ id: BRANCH, title: "Branch · Trip" });
      await flush();
      expect(mockReplace).not.toHaveBeenCalled();
      expect(lastToast()).toMatchObject({ title: "Branch ready", description: "It's at the top of your chats." });
      lastToast().action?.onPress();
      expect(mockReplace).toHaveBeenCalledWith(`/c/${BRANCH}`);
    });

    it("toasts a failed branch, whose Try Again makes the same branch", async () => {
      mockCreateFork.mockRejectedValueOnce(new Error("disk full"));
      const { result } = render();
      act(() => result.current.rewrite.requestRetry(asMessageId(2)));
      act(() => result.current.rewrite.confirmBranch());
      await flush();
      expect(lastToast().title).toBe("Couldn't create the branch.");
      expect(result.current.isForking).toBe(false);
      act(() => lastToast().action?.onPress());
      expect(mockCreateFork).toHaveBeenCalledTimes(2);
      await flush();
      expect(useBranchResumeStore.getState().pending).toEqual({ chatId: BRANCH, content: "first prompt" });
    });

    it("a branch that arrives holding a prompt sends it once, as an edit of its last turn", () => {
      useBranchResumeStore.setState({ pending: { chatId: CHAT, content: "first prompt" } });
      const { rerender } = render([message(1, "user", "first prompt")]);
      expect(mockEditAndResend).toHaveBeenCalledWith(asMessageId(1), "first prompt");
      expect(useBranchResumeStore.getState().pending).toBeNull();
      rerender({ chatId: CHAT, messages: [message(1, "user", "first prompt")] });
      expect(mockEditAndResend).toHaveBeenCalledTimes(1);
    });

    it("a resume waits while the branch has no model to send to, and is not used up", () => {
      mockSendModel = null;
      useBranchResumeStore.setState({
        pending: { chatId: CHAT, content: "first prompt" },
      });
      const { rerender } = render([message(1, "user", "first prompt")]);
      expect(mockEditAndResend).not.toHaveBeenCalled();
      expect(useBranchResumeStore.getState().pending).not.toBeNull();
      mockSendModel = { name: "qwen3.5:0.8b" };
      rerender({
        chatId: CHAT,
        messages: [message(1, "user", "first prompt")],
      });
      expect(mockEditAndResend).toHaveBeenCalledTimes(1);
    });

    it.each([
      { picked: { name: "glm-5.3" }, sends: 0 },
      { picked: { name: "qwen3.5:2b", isOnDevice: true }, sends: 1 },
    ])(
      "once its local model was removed, picking $picked.name sends the prompt $sends times",
      ({ picked, sends }) => {
        mockSendModel = null;
        mockRemovedName = "qwen3.5:0.8b";
        useBranchResumeStore.setState({
          pending: { chatId: CHAT, content: "first prompt" },
        });
        const messages = [message(1, "user", "first prompt")];
        const { rerender } = render(messages);
        mockSendModel = picked;
        mockRemovedName = null;
        rerender({ chatId: CHAT, messages });
        expect(mockEditAndResend).toHaveBeenCalledTimes(sends);
      },
    );

    it("a resume meant for another chat stays put", () => {
      useBranchResumeStore.setState({ pending: { chatId: BRANCH, content: "first prompt" } });
      render([message(1, "user", "first prompt")]);
      expect(mockEditAndResend).not.toHaveBeenCalled();
      expect(useBranchResumeStore.getState().pending).not.toBeNull();
    });
  });

  describe("edit", () => {
    it("an edit of the last turn ends editing and resends straight away", () => {
      useEditMessageStore.setState({ editing: { chatId: CHAT, messageId: asMessageId(3), content: "second prompt" } });
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(3), "reworded"));
      expect(useEditMessageStore.getState().editing).toBeNull();
      expect(mockEditAndResend).toHaveBeenCalledWith(asMessageId(3), "reworded");
      expect(mockAbort).not.toHaveBeenCalled();
    });

    it("an edit of an older message asks first and keeps the edit in the composer until confirmed", () => {
      useEditMessageStore.setState({ editing: { chatId: CHAT, messageId: asMessageId(1), content: "first prompt" } });
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(1), "reworded"));
      expect(mockEditAndResend).not.toHaveBeenCalled();
      expect(useEditMessageStore.getState().editing).not.toBeNull();
      act(() => result.current.rewrite.confirmDeleteLater());
      expect(useEditMessageStore.getState().editing).toBeNull();
      expect(mockEditAndResend).toHaveBeenCalledWith(asMessageId(1), "reworded");
    });

    it("puts an edit that was not sent back in the composer, whose Try Again sends what the field holds now", async () => {
      mockEditAndResend.mockRejectedValueOnce(new Error("no row was written"));
      useEditMessageStore.setState({ editing: { chatId: CHAT, messageId: asMessageId(3), content: "second prompt" } });
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(3), "reworded"));
      await flush();
      expect(useEditMessageStore.getState().editing).toEqual({ chatId: CHAT, messageId: asMessageId(3), content: "reworded" });
      expect(lastToast().title).toBe("Couldn't send your edit.");
      expect(lastToast().description).toContain("back in the composer");
      registerField("corrected", (content) => result.current.rewrite.requestEdit(asMessageId(3), content));
      act(() => lastToast().action?.onPress());
      expect(mockEditAndResend).toHaveBeenCalledTimes(2);
      expect(mockEditAndResend).toHaveBeenLastCalledWith(asMessageId(3), "corrected");
      expect(useEditMessageStore.getState().editing).toBeNull();
    });

    it("Try Again after the edit was stopped sends the edit, not the draft in the field", async () => {
      mockEditAndResend.mockRejectedValueOnce(new Error("no row was written"));
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(3), "reworded"));
      await flush();
      act(() => useEditMessageStore.getState().stopEdit());
      const sendDraft = jest.fn<(content: string) => void>();
      registerField("a new draft", sendDraft);
      act(() => lastToast().action?.onPress());
      expect(sendDraft).not.toHaveBeenCalled();
      expect(mockEditAndResend).toHaveBeenLastCalledWith(asMessageId(3), "reworded");
    });

    it("leaves another message's open edit alone when one fails and is tried again", async () => {
      const sending = deferred<void>();
      mockEditAndResend.mockReturnValueOnce(sending.promise);
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(3), "reworded"));
      const other = { chatId: CHAT, messageId: asMessageId(1), content: "first prompt" };
      act(() => useEditMessageStore.getState().startEdit(other));
      sending.reject(new Error("no row was written"));
      await flush();
      expect(useEditMessageStore.getState().editing).toEqual(other);
      expect(lastToast().description).not.toContain("composer");
      act(() => lastToast().action?.onPress());
      expect(mockEditAndResend).toHaveBeenLastCalledWith(asMessageId(3), "reworded");
      expect(useEditMessageStore.getState().editing).toEqual(other);
    });

    it("does not say an edit is back in a composer that is no longer there", async () => {
      mockEditAndResend.mockRejectedValueOnce(new Error("no row was written"));
      const { result, unmount } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(3), "reworded"));
      unmount();
      await flush();
      expect(useEditMessageStore.getState().editing).toBeNull();
      expect(lastToast().description).not.toContain("composer");
    });
  });

  describe("a failure the reply's own card shows", () => {
    it.each([429, 500])("a %i says nothing twice, whatever was being done", async (status) => {
      const err = markSaidOnReply(new CloudAPIError(status));
      for (const mock of [mockRetry, mockEditAndResend, mockContinue]) mock.mockRejectedValueOnce(err);
      mockSend.mockRejectedValue(err);
      const { result } = render();
      for (const act_ of [
        (): void => result.current.rewrite.requestRetry(asMessageId(4)),
        (): void => result.current.rewrite.requestEdit(asMessageId(3), "reworded"),
        (): void => result.current.continueTurn(asMessageId(4)),
        (): void => void result.current.deepDive("the passage"),
        (): void => void result.current.webSearch("the passage"),
      ]) {
        act(act_);
        await flush();
      }
      expect(mockEditAndResend).toHaveBeenCalledTimes(1);
      expect(mockContinue).toHaveBeenCalledTimes(1);
      expect(mockSend).toHaveBeenCalledTimes(2);
      expect(mockToast).not.toHaveBeenCalled();
      expect(useEditMessageStore.getState().editing).toBeNull();
    });
  });

  describe("an edit with files added to it", () => {
    let tray: readonly UiAttachment[] = [];
    const added: AddedFiles = {
      take: () => {
        const taken = tray;
        tray = [];
        return taken;
      },
      giveBack: (files) => {
        tray = [...files, ...tray];
      },
    };
    beforeEach(() => {
      tray = [NOTES];
    });

    it("sends them with an older turn once Delete Later Replies is chosen, and until then leaves them in the tray", () => {
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(1), "reworded", added));
      act(() => result.current.rewrite.cancel());
      expect(tray).toEqual([NOTES]);
      act(() => result.current.rewrite.requestEdit(asMessageId(1), "reworded", added));
      act(() => result.current.rewrite.confirmDeleteLater());
      expect(mockEditAndResend).toHaveBeenCalledWith(asMessageId(1), "reworded", expect.objectContaining({ attachments: [NOTES] }));
      expect(tray).toEqual([]);
    });

    it("hands them to the branch, and back to the tray when there is none", async () => {
      mockCreateFork.mockRejectedValueOnce(new Error("disk full"));
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(1), "reworded", added));
      act(() => result.current.rewrite.confirmBranch());
      expect(tray).toEqual([]);
      await flush();
      expect(tray).toEqual([NOTES]);
      act(() => lastToast().action?.onPress());
      await flush();
      expect(tray).toEqual([]);
      expect(useBranchResumeStore.getState().pending).toEqual({ chatId: BRANCH, content: "reworded", attachments: [NOTES] });
    });

    it("sends what the branch arrived with", () => {
      useBranchResumeStore.setState({ pending: { chatId: CHAT, content: "reworded", attachments: [NOTES] } });
      render([message(1, "user", "first prompt")]);
      expect(mockEditAndResend).toHaveBeenCalledWith(asMessageId(1), "reworded", expect.objectContaining({ attachments: [NOTES] }));
    });

    it.each([
      ["before they are stored", false],
      ["after they are stored", true],
    ])("Try Again on an edit that failed %s gives them to the message once", async (_when, isStored) => {
      mockEditAndResend.mockImplementationOnce(async (_id, _content, files) => {
        if (isStored) files?.onStored();
        throw new Error("offline");
      });
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(3), "reworded", added));
      expect(tray).toEqual([]);
      await flush();
      expect(tray).toEqual(isStored ? [] : [NOTES]);
      registerField("reworded", (content) => result.current.rewrite.requestEdit(asMessageId(3), content, added));
      act(() => lastToast().action?.onPress());
      expect(mockEditAndResend.mock.calls[1]?.[2]?.attachments).toEqual(isStored ? undefined : [NOTES]);
      expect(tray).toEqual([]);
    });

    it("Try Again leaves out a file sent or removed since", async () => {
      mockEditAndResend.mockRejectedValueOnce(new Error("offline"));
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(3), "reworded", added));
      await flush();
      tray = [];
      act(() => useEditMessageStore.getState().stopEdit());
      act(() => lastToast().action?.onPress());
      expect(mockEditAndResend).toHaveBeenLastCalledWith(asMessageId(3), "reworded");
    });

    it("come back once the edit is open again, and go with it though it was stopped meanwhile", async () => {
      mockEditAndResend.mockRejectedValueOnce(new Error("offline"));
      const giveBack = jest.spyOn(added, "giveBack").mockImplementation((files, editedId) => {
        expect(useEditMessageStore.getState().editing?.messageId).toBe(editedId);
        tray = files;
      });
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(3), "reworded", added));
      await flush();
      expect(giveBack).toHaveBeenCalledWith([NOTES], asMessageId(3));
      act(() => useEditMessageStore.getState().stopEdit());
      act(() => lastToast().action?.onPress());
      expect(mockEditAndResend).toHaveBeenLastCalledWith(asMessageId(3), "reworded", expect.objectContaining({ attachments: [NOTES] }));
      giveBack.mockRestore();
    });
  });

  describe("stop", () => {
    it("an edit sent while a reply streams stops that reply first, then resends", () => {
      mockIsStreaming = true;
      const { result } = render();
      act(() => result.current.rewrite.requestEdit(asMessageId(3), "reworded"));
      expect(mockAbort).toHaveBeenCalledTimes(1);
      expect(mockEditAndResend).toHaveBeenCalledWith(asMessageId(3), "reworded");
      expect(mockAbort.mock.invocationCallOrder[0]).toBeLessThan(mockEditAndResend.mock.invocationCallOrder[0] ?? 0);
    });

    it("an edit replaces a continued reply too, once that reply is being written", () => {
      const { promise } = deferred<void>();
      mockContinue.mockReturnValue(promise);
      const { result, rerender } = render();
      act(() => result.current.continueTurn(asMessageId(4)));
      mockIsStreaming = true;
      rerender({ chatId: CHAT, messages: THREAD });

      act(() => result.current.rewrite.requestEdit(asMessageId(3), "reworded"));

      expect(mockAbort).toHaveBeenCalledTimes(1);
      expect(mockEditAndResend).toHaveBeenCalledWith(asMessageId(3), "reworded");
    });

    it("once the reply has stopped, the refused actions run again", () => {
      mockIsStreaming = true;
      const { result, rerender } = render();
      act(() => result.current.rewrite.requestRetry(asMessageId(4)));
      expect(mockRetry).not.toHaveBeenCalled();
      mockIsStreaming = false;
      rerender({ chatId: CHAT, messages: THREAD });
      act(() => result.current.rewrite.requestRetry(asMessageId(4)));
      expect(mockRetry).toHaveBeenCalledTimes(1);
    });
  });

  describe("continue", () => {
    it("continues the reply once, however often it is tapped before it starts", async () => {
      const run = deferred<void>();
      mockContinue.mockReturnValueOnce(run.promise);
      const { result } = render();
      act(() => {
        result.current.continueTurn(asMessageId(4));
        result.current.continueTurn(asMessageId(4));
      });
      expect(mockContinue).toHaveBeenCalledTimes(1);
      run.resolve();
      await flush();
      act(() => result.current.continueTurn(asMessageId(4)));
      expect(mockContinue).toHaveBeenCalledTimes(2);
    });

    it("resumes a paused reply once nothing else runs and an on-device model can take it", () => {
      const pause = (hasText: boolean): void =>
        act(() => usePausedReplyStore.getState().set(CHAT, { id: asMessageId(4), hasText }));
      mockContinue.mockResolvedValue(undefined);
      mockRetry.mockResolvedValue(undefined);
      act(() => useChatBusyStore.getState().begin("continue", CHAT));
      mockSendModel = null;
      const { rerender } = render(PAUSED_THREAD);
      pause(true);
      act(() => useChatBusyStore.getState().end("continue", CHAT));
      expect(mockContinue).not.toHaveBeenCalled();
      mockSendModel = { name: "glm-5.3" };
      rerender({ chatId: CHAT, messages: PAUSED_THREAD });
      expect(mockContinue).not.toHaveBeenCalled();
      mockSendModel = { name: "qwen3.5:2b", isOnDevice: true };
      rerender({ chatId: CHAT, messages: PAUSED_THREAD });
      expect(mockContinue).toHaveBeenCalledWith(asMessageId(4));
      expect(mockRetry).not.toHaveBeenCalled();
    });

    it("starts a reply over when it was paused before its first word", () => {
      mockRetry.mockResolvedValue(undefined);
      mockSendModel = { name: "qwen3.5:2b", isOnDevice: true };
      render(PAUSED_THREAD);
      act(() => usePausedReplyStore.getState().set(CHAT, { id: asMessageId(4), hasText: false }));
      expect(mockRetry).toHaveBeenCalledWith(asMessageId(4), undefined);
    });

    it.each([true, false])("leaves alone a paused reply that a cloud model has finished (had text: %s)", (hasText) => {
      const { rerender } = render(PAUSED_THREAD);
      act(() => usePausedReplyStore.getState().set(CHAT, { id: asMessageId(4), hasText }));
      mockSendModel = { name: "qwen3.5:2b", isOnDevice: true };
      rerender({ chatId: CHAT, messages: THREAD });
      expect(mockContinue).not.toHaveBeenCalled();
      expect(mockRetry).not.toHaveBeenCalled();
    });

    it("toasts a failed continue, whose Try Again continues the same reply", async () => {
      mockContinue.mockRejectedValueOnce(new Error("offline"));
      const { result } = render();
      act(() => result.current.continueTurn(asMessageId(4)));
      await flush();
      expect(lastToast().title).toBe("Couldn't continue this reply.");
      lastToast().action?.onPress();
      expect(mockContinue).toHaveBeenLastCalledWith(asMessageId(4));
    });

    it("leaves a retry or an edit too long for the model to the reply's own card", async () => {
      mockRetry.mockRejectedValueOnce(markSaidOnReply(new ContextTooLongError()));
      mockEditAndResend.mockRejectedValueOnce(markSaidOnReply(new ContextTooLongError()));
      const { result } = render();
      act(() => result.current.rewrite.requestRetry(asMessageId(4)));
      act(() => result.current.rewrite.requestEdit(asMessageId(3), "long"));
      await flush();
      expect(mockRetry).toHaveBeenCalled();
      expect(mockEditAndResend).toHaveBeenCalled();
      expect(mockToast).not.toHaveBeenCalled();
    });

    it("never blames the connection for a reply too long for the model", async () => {
      mockContinue.mockRejectedValueOnce(new ContextTooLongError());
      const { result } = render();
      act(() => result.current.continueTurn(asMessageId(4)));
      await flush();
      expect(lastToast().description).not.toContain("connection");
      expect(lastToast().action).toBeUndefined();
    });

    it("says why an on-device model could not go on, and offers Try Again only when it can help", async () => {
      const { result } = render();
      for (const [reason, words, hasAction] of [
        ["modelDamaged", "damaged", false],
        ["declined", "declined", false],
        ["lowMemory", "memory", true],
      ] as const) {
        mockContinue.mockRejectedValueOnce(new OnDeviceModelError(reason));
        act(() => result.current.continueTurn(asMessageId(4)));
        await flush();
        expect(lastToast().description).toContain(words);
        expect(lastToast().action !== undefined).toBe(hasAction);
      }
    });

    it("leaves an on-device failure with a card of its own out of the toasts", async () => {
      mockRetry.mockRejectedValueOnce(markSaidOnReply(new OnDeviceModelError("lowMemory")));
      const { result } = render();
      act(() => result.current.rewrite.requestRetry(asMessageId(4)));
      await flush();
      expect(mockRetry).toHaveBeenCalled();
      expect(mockToast).not.toHaveBeenCalled();
    });
  });

  describe("excerpt send", () => {
    it("Deep Dive sends the default instruction with the passage and the chat's search setting", () => {
      mockIsWebSearchOn = true;
      const { result } = render();
      let isSent = false;
      act(() => {
        isSent = result.current.deepDive("the passage");
      });
      expect(isSent).toBe(true);
      expect(mockSend).toHaveBeenCalledWith({
        text: "Expand on this in depth — detail, reasoning, examples, caveats:\n\n“the passage”",
        webSearch: true,
      });
    });

    it("Search the Web sends the reworded instruction and always grants search", () => {
      const { result } = render();
      act(() => {
        result.current.webSearch("the passage");
      });
      expect(mockSend).toHaveBeenCalledWith({ text: "Look it up:\n\n“the passage”", webSearch: true });
    });

    it("the unit menu resolves its key to text first, and an unknown key sends nothing", () => {
      const { result } = render();
      act(() => {
        expect(result.current.deepDiveUnit("2:p0")).toBe(true);
      });
      expect(mockResolveExcerpt).toHaveBeenCalledWith(THREAD, "2:p0");
      mockResolveExcerpt.mockReturnValueOnce("");
      act(() => {
        expect(result.current.webSearchUnit("2:p9")).toBe(false);
      });
      expect(mockSend).toHaveBeenCalledTimes(1);
    });

    it("leaves a passage too long for the model to the reply's own card", async () => {
      mockSend.mockRejectedValue(markSaidOnReply(new ContextTooLongError()));
      const { result } = render();
      act(() => {
        result.current.deepDive("the passage");
      });
      act(() => {
        result.current.webSearch("the passage");
      });
      await flush();
      expect(mockToast).not.toHaveBeenCalled();
    });

    it("toasts a failed excerpt send, whose Try Again sends the same passage", async () => {
      mockSend.mockRejectedValueOnce(new Error("offline"));
      const { result } = render();
      act(() => {
        result.current.webSearch("the passage");
      });
      await flush();
      expect(lastToast().title).toBe("Couldn't send.");
      act(() => lastToast().action?.onPress());
      expect(mockSend).toHaveBeenCalledTimes(2);
      expect(mockSend).toHaveBeenLastCalledWith({ text: "Look it up:\n\n“the passage”", webSearch: true });
    });
  });

  // The "busy" rule: what each action does while a reply streams, a Continue is starting, or a branch is being copied.
  describe("busy guard", () => {
    type Action = "retry" | "branch" | "continue" | "edit" | "deepDive" | "webSearch";
    const ACTIONS: Action[] = ["retry", "branch", "continue", "edit", "deepDive", "webSearch"];

    function runAction(actions: ReturnType<typeof useConversationActions>, action: Action): void {
      act(() => {
        if (action === "retry") actions.rewrite.requestRetry(asMessageId(4));
        if (action === "branch") actions.fork(asMessageId(4));
        if (action === "continue") actions.continueTurn(asMessageId(4));
        if (action === "edit") actions.rewrite.requestEdit(asMessageId(3), "reworded");
        if (action === "deepDive") actions.deepDive("the passage");
        if (action === "webSearch") actions.webSearch("the passage");
      });
    }

    function didRun(action: Action, before: { fork: number; continue: number }): boolean {
      if (action === "retry") return mockRetry.mock.calls.length > 0;
      if (action === "branch") return mockCreateFork.mock.calls.length > before.fork;
      if (action === "continue") return mockContinue.mock.calls.length > before.continue;
      if (action === "edit") return mockEditAndResend.mock.calls.length > 0;
      return mockSend.mock.calls.length > 0;
    }

    const STREAMING: Record<Action, boolean> = { retry: false, branch: false, continue: false, edit: true, deepDive: false, webSearch: false };
    const CONTINUING: Record<Action, boolean> = { retry: false, branch: false, continue: false, edit: false, deepDive: false, webSearch: false };
    const FORKING: Record<Action, boolean> = { retry: false, branch: false, continue: false, edit: false, deepDive: false, webSearch: false };

    it.each(ACTIONS)("while a reply streams: %s", (action) => {
      mockIsStreaming = true;
      const { result } = render();
      runAction(result.current, action);
      expect(didRun(action, { fork: 0, continue: 0 })).toBe(STREAMING[action]);
    });

    it.each(ACTIONS)("while a Continue is starting: %s", (action) => {
      mockContinue.mockReturnValueOnce(deferred<void>().promise);
      const { result } = render();
      runAction(result.current, "continue");
      runAction(result.current, action);
      expect(didRun(action, { fork: 0, continue: 1 })).toBe(CONTINUING[action]);
    });

    it.each(ACTIONS)("while a branch is being copied: %s", (action) => {
      mockCreateFork.mockReturnValueOnce(deferred<{ id: ChatId; title: string }>().promise);
      const { result } = render();
      runAction(result.current, "branch");
      expect(result.current.isForking).toBe(true);
      runAction(result.current, action);
      expect(didRun(action, { fork: 1, continue: 0 })).toBe(FORKING[action]);
    });

    it("a refused excerpt send reports it, so the menu stays up", () => {
      mockIsStreaming = true;
      const { result } = render();
      let isSent = true;
      act(() => {
        isSent = result.current.deepDive("the passage");
      });
      expect(isSent).toBe(false);
      act(() => {
        isSent = result.current.webSearchUnit("2:p0");
      });
      expect(isSent).toBe(false);
    });

    it("idle, every action runs", () => {
      for (const action of ACTIONS) {
        jest.clearAllMocks();
        // The previous action's branch or Continue settles only after this loop moves on.
        useChatBusyStore.setState(useChatBusyStore.getInitialState());
        const { result, unmount } = render();
        runAction(result.current, action);
        expect(didRun(action, { fork: 0, continue: 0 })).toBe(true);
        unmount();
      }
    });
  });
});
