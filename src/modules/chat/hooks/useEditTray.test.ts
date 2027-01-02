import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { asChatId, asMessageId, type MessageId } from "@/lib/types/ids";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import { type AttachmentDraft, useAttachmentDraft } from "@/modules/chat/hooks/useAttachmentDraft";
import { useEditTray, type EditTray } from "@/modules/chat/hooks/useEditTray";
import type { UiAttachment } from "@/modules/chat/types";

jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): (() => void) => () => undefined }));
jest.mock("@/lib/contexts/DbContext", () => ({
  useDb: (): object => ({ attachments: { listFiles: (): Promise<never[]> => Promise.resolve([]) } }),
}));

const CHAT = asChatId("chat");
const [A, B] = [asMessageId(1), asMessageId(2)];
const KEPT = 6;
const FULL = Array.from({ length: ATTACHMENT_SELECTION_LIMIT }, (_, n) => `draft-${n}`);

function file(id: string): UiAttachment {
  return { id, filename: id, uri: `file:///${id}`, sizeBytes: 1, status: "ready" };
}

interface Shown {
  draft: AttachmentDraft;
  tray: EditTray;
}

// Message A has six files already, B none.
function renderTray(draftIds: readonly string[]): { now: () => Shown; edit: (id: MessageId | null) => void } {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const own = Array.from({ length: KEPT }, () => ({ sizeBytes: 100, derivedFrom: null }));
  // A page drawn from a document was never attached by anyone.
  const rows = [...own, { sizeBytes: 100, derivedFrom: 1 }];
  client.setQueryData(queryKeys.chat(CHAT), { messages: [], attachmentsByMessage: new Map([[A, rows]]) });
  const wrapper = ({ children }: React.PropsWithChildren): React.ReactElement => React.createElement(QueryClientProvider, { client }, children);
  const { result, rerender } = renderHook(
    ({ editingId }: { editingId: MessageId | null }) => {
      const draft = useAttachmentDraft();
      const { attachments, add, remove } = draft;
      return { draft, tray: useEditTray({ chatId: CHAT, editingId, attachments, onAttach: add, onRemoveAttachment: remove }) };
    },
    { wrapper, initialProps: { editingId: null as MessageId | null } },
  );
  act(() => draftIds.forEach((id) => result.current.draft.add(file(id))));
  return { now: () => result.current, edit: (editingId): void => rerender({ editingId }) };
}

const idsOf = (files: readonly UiAttachment[]): string[] => files.map(({ id }) => id);

it("neither shows nor counts the draft's files in an edit, and loses none when the edit is stopped", () => {
  const { now, edit } = renderTray(FULL);
  edit(B);
  expect(now().tray).toMatchObject({ tray: [], count: 0, keptBytes: 0 });
  const added = Array.from({ length: ATTACHMENT_SELECTION_LIMIT }, (_, n) => `added-${n}`);
  act(() => added.forEach((id) => expect(now().tray.attach(file(id))).toBe(true)));
  expect(idsOf(now().tray.tray)).toEqual(added);
  act(() => now().tray.remove("added-0"));
  edit(null);
  expect(idsOf(now().tray.tray)).toEqual([...FULL, ...added.slice(1)]);
});

it("counts the files the message has already, two drops in a row included", () => {
  const { now, edit } = renderTray(["draft"]);
  edit(A);
  expect(now().tray).toMatchObject({ count: KEPT, keptBytes: KEPT * 100 });
  const room = ATTACHMENT_SELECTION_LIMIT - KEPT;
  const answers: boolean[] = [];
  act(() => {
    for (let n = 0; n <= room; n += 1) answers.push(now().tray.attach(file(`added-${n}`)));
  });
  expect(answers).toEqual([...Array<boolean>(room).fill(true), false]);
  expect(now().tray.count).toBe(ATTACHMENT_SELECTION_LIMIT);
});

it("gives what was added to one message to the draft when another is edited instead", () => {
  const { now, edit } = renderTray(["draft"]);
  edit(B);
  act(() => void now().tray.attach(file("added")));
  edit(A);
  expect(now().tray).toMatchObject({ tray: [], count: KEPT });
  expect(idsOf(now().draft.attachments)).toEqual(["draft", "added"]);
});

it("takes the files of a sent edit out for good, and those of a failed one out of the draft", () => {
  const { now, edit } = renderTray(["draft"]);
  edit(B);
  act(() => void now().tray.attach(file("added")));
  const ids = new Set(["added"]);
  act(() => expect(idsOf(now().tray.take(ids))).toEqual(["added"]));
  edit(null);
  expect(idsOf(now().tray.tray)).toEqual(["draft"]);
  act(() => void now().draft.add(file("added"), true));
  act(() => expect(idsOf(now().tray.take(ids))).toEqual(["added"]));
  act(() => expect(now().tray.take(ids)).toEqual([]));
  expect(idsOf(now().tray.tray)).toEqual(["draft"]);
});

it("keeps the files of a failed edit that is open again, and gives them to the draft when it is stopped", () => {
  const { now, edit } = renderTray(["draft"]);
  edit(B);
  act(() => void now().tray.attach(file("added")));
  act(() => void now().tray.take(new Set(["added"])));
  edit(null);
  edit(B);
  act(() => expect(now().tray.attach(file("added"), true)).toBe(true));
  expect(idsOf(now().tray.tray)).toEqual(["added"]);
  edit(null);
  expect(idsOf(now().tray.tray)).toEqual(["draft", "added"]);
});

it("gives the draft a picture that arrives once its edit is over, whatever is edited by then", () => {
  const { now, edit } = renderTray(["draft"]);
  edit(B);
  // The system's picker closes first and hands the pictures over later.
  const { attach } = now().tray;
  edit(null);
  act(() => expect(attach(file("after-stop"))).toBe(true));
  expect(idsOf(now().tray.tray)).toEqual(["draft", "after-stop"]);
  edit(A);
  act(() => expect(attach(file("under-another"))).toBe(true));
  expect(now().tray.tray).toEqual([]);
  expect(idsOf(now().draft.attachments)).toEqual(["draft", "after-stop", "under-another"]);
});
