import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import React, { useState } from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { asChatId, asMessageId, type MessageId } from "@/lib/types/ids";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import { useEditTray, type EditTray } from "@/modules/chat/hooks/useEditTray";
import type { UiAttachment } from "@/modules/chat/types";

const CHAT = asChatId("chat");
const MESSAGE = asMessageId(1);
const KEPT = 6;

function file(id: string): UiAttachment {
  return { id, filename: id, uri: `file:///${id}`, sizeBytes: 1, status: "ready" };
}

function renderTray(): { current: EditTray; edit: (id: MessageId | null) => void } {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const own = Array.from({ length: KEPT }, () => ({ sizeBytes: 100, derivedFrom: null }));
  // A page drawn from a document was never attached by anyone.
  const rows = [...own, { sizeBytes: 100, derivedFrom: 1 }];
  client.setQueryData(queryKeys.chat(CHAT), { messages: [], attachmentsByMessage: new Map([[MESSAGE, rows]]) });
  const wrapper = ({ children }: React.PropsWithChildren): React.ReactElement => React.createElement(QueryClientProvider, { client }, children);
  const { result, rerender } = renderHook(
    ({ editingId }: { editingId: MessageId | null }) => {
      const [attachments, setAttachments] = useState<UiAttachment[]>([file("draft")]);
      const onAttach = React.useCallback((added: UiAttachment): boolean => {
        setAttachments((prev) => [...prev, added]);
        return true;
      }, []);
      return useEditTray({ chatId: CHAT, editingId, attachments, onAttach });
    },
    { wrapper, initialProps: { editingId: null as MessageId | null } },
  );
  return {
    get current(): EditTray {
      return result.current;
    },
    edit: (editingId): void => rerender({ editingId }),
  };
}

const idsOf = ({ tray }: EditTray): string[] => tray.map(({ id }) => id);

it("keeps the draft's own file out of an edit, and loses none when the edit is stopped", () => {
  const result = renderTray();
  expect(result.current).toMatchObject({ count: 1, keptBytes: 0 });
  result.edit(MESSAGE);
  expect(idsOf(result.current)).toEqual([]);
  act(() => void result.current.attach(file("added")));
  expect(idsOf(result.current)).toEqual(["added"]);
  result.edit(null);
  expect(idsOf(result.current)).toEqual(["draft", "added"]);
});

it("counts the files the message has already, two drops in a row included", () => {
  const result = renderTray();
  result.edit(MESSAGE);
  expect(result.current).toMatchObject({ count: KEPT, keptBytes: KEPT * 100 });
  const room = ATTACHMENT_SELECTION_LIMIT - KEPT;
  const answers: boolean[] = [];
  act(() => {
    for (let n = 0; n <= room; n += 1) answers.push(result.current.attach(file(`added-${n}`)));
  });
  expect(answers).toEqual([...Array<boolean>(room).fill(true), false]);
  expect(result.current.count).toBe(ATTACHMENT_SELECTION_LIMIT);
});
