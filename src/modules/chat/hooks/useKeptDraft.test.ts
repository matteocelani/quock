import { act, renderHook } from "@testing-library/react-native";
import { useState } from "react";
import { asMessageId } from "@/lib/types/ids";
import { useKeptDraft } from "@/modules/chat/hooks/useKeptDraft";
import { buildAttachment } from "@/modules/chat/lib/attachmentDraft";
import { newChatDraftKey, useChatDraftsStore } from "@/modules/chat/stores/chatDrafts.store";
import type { UiAttachment } from "@/modules/chat/types";

jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
jest.mock("@/lib/stores/mmkv-storage", () => ({
  mmkvStorage: { getItem: (): null => null, setItem: jest.fn(), removeItem: jest.fn() },
}));

interface FakeComposerProps {
  draftKey: string | undefined;
  editing?: ReturnType<typeof asMessageId>;
}

interface FakeComposer {
  text: string;
  setText: (text: string) => void;
  attachments: UiAttachment[];
  attach: (file: UiAttachment) => boolean;
}

function useFakeComposer({ draftKey, editing }: FakeComposerProps): FakeComposer {
  const [text, setText] = useState<string>("");
  const [attachments, setAttachments] = useState<UiAttachment[]>([]);
  const [attach] = useState(() => (file: UiAttachment): boolean => {
    setAttachments((prev) => [...prev, file]);
    return true;
  });
  const [clear] = useState(() => (): void => setAttachments([]));
  useKeptDraft({ draftKey, text, setText, attachments, onAttach: attach, onClearAttachments: clear, isEditing: editing !== undefined });
  return { text, setText, attachments, attach };
}

const NOTE = buildAttachment({ filename: "a.txt", uri: "file:///a.txt", mimeType: "text/plain", data: new Uint8Array([104]) }, 1);

beforeEach(() => useChatDraftsStore.getState().forgetAll());

it("gives a chat its words and files back after another was open", () => {
  const first = renderHook(useFakeComposer, { initialProps: { draftKey: "one" } });
  act(() => first.result.current.setText("half a question"));
  act(() => void first.result.current.attach(NOTE));
  first.unmount();
  const other = renderHook(useFakeComposer, { initialProps: { draftKey: "two" } });
  expect(other.result.current.text).toBe("");
  other.unmount();
  const back = renderHook(useFakeComposer, { initialProps: { draftKey: "one" } });
  expect(back.result.current.text).toBe("half a question");
  expect(back.result.current.attachments).toEqual([NOTE]);
});

it("waits for the chat to load, and forgets what was sent", () => {
  useChatDraftsStore.getState().keep("one", "hello", []);
  const initialProps: FakeComposerProps = { draftKey: undefined };
  const { result, rerender } = renderHook(useFakeComposer, { initialProps });
  expect(result.current.text).toBe("");
  rerender({ draftKey: "one" });
  expect(result.current.text).toBe("hello");
  act(() => result.current.setText(""));
  expect(useChatDraftsStore.getState().texts).toEqual({});
});

it("adds what is typed before the chat has loaded to the draft left there", () => {
  useChatDraftsStore.getState().keep("one", "hello", [NOTE]);
  const initialProps: FakeComposerProps = { draftKey: undefined };
  const { result, rerender } = renderHook(useFakeComposer, { initialProps });
  act(() => result.current.setText("h"));
  rerender({ draftKey: "one" });
  expect(result.current.text).toBe("hello\nh");
  expect(result.current.attachments).toEqual([NOTE]);
  expect(useChatDraftsStore.getState()).toMatchObject({ texts: { one: "hello\nh" }, files: { one: [NOTE] } });
});

it("keeps what is typed before the chat has loaded when nothing was left there", () => {
  const initialProps: FakeComposerProps = { draftKey: undefined };
  const { result, rerender } = renderHook(useFakeComposer, { initialProps });
  act(() => result.current.setText("h"));
  rerender({ draftKey: "one" });
  expect(useChatDraftsStore.getState().texts).toEqual({ one: "h" });
});

it("leaves the next new chat empty once the first message made this one a chat", () => {
  const key = newChatDraftKey("me");
  const { result, rerender } = renderHook(useFakeComposer, { initialProps: { draftKey: key } });
  act(() => result.current.setText("first message"));
  expect(useChatDraftsStore.getState().texts).toEqual({ [key]: "first message" });
  rerender({ draftKey: "one" });
  expect(useChatDraftsStore.getState().texts[key]).toBeUndefined();
  expect(result.current.text).toBe("first message");
});

it("does not take a message being edited for the draft", () => {
  const initialProps: FakeComposerProps = { draftKey: "one" };
  const { result, rerender } = renderHook(useFakeComposer, { initialProps });
  act(() => result.current.setText("draft"));
  rerender({ draftKey: "one", editing: asMessageId(1) });
  act(() => result.current.setText("an old message"));
  expect(useChatDraftsStore.getState().texts).toEqual({ one: "draft" });
});

it("takes a new chat's draft along on a first sign-in, after what the account had left", () => {
  const mine = newChatDraftKey("me");
  useChatDraftsStore.getState().keep(mine, "from before", []);
  const { result, rerender } = renderHook(useFakeComposer, { initialProps: { draftKey: newChatDraftKey(null) } });
  act(() => result.current.setText("half a question"));
  act(() => void result.current.attach(NOTE));
  rerender({ draftKey: mine });
  expect(result.current.text).toBe("from before\nhalf a question");
  expect(result.current.attachments).toEqual([NOTE]);
  expect(useChatDraftsStore.getState().texts).toEqual({ [mine]: "from before\nhalf a question" });
  expect(useChatDraftsStore.getState().files[mine]).toEqual([NOTE]);
});

it("leaves each account its own new chat's draft", () => {
  const [mine, other] = [newChatDraftKey("me"), newChatDraftKey("other")];
  const { result, rerender } = renderHook(useFakeComposer, { initialProps: { draftKey: mine } });
  act(() => result.current.setText("half a question"));
  act(() => void result.current.attach(NOTE));
  rerender({ draftKey: other });
  expect(result.current.text).toBe("");
  expect(result.current.attachments).toEqual([]);
  rerender({ draftKey: mine });
  expect(result.current.text).toBe("half a question");
  expect(result.current.attachments).toEqual([NOTE]);
});
