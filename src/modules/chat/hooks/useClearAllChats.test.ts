import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { createElement, type ReactElement, type ReactNode } from "react";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useClearAllChats } from "@/modules/chat/hooks/useClearAllChats";
import { newChatDraftKey, useChatDraftsStore } from "@/modules/chat/stores/chatDrafts.store";

jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
jest.mock("@/modules/chat/lib/attachmentFiles", () => ({
  holdFiles: jest.fn(),
  releaseFiles: jest.fn(),
  sweepAttachmentFiles: (): Promise<void> => Promise.resolve(),
}));
const mockChats = {
  list: (): Promise<object[]> => Promise.resolve([{ id: "one" }]),
  delete: (): Promise<void> => Promise.resolve(),
  reclaimSpace: (): Promise<void> => Promise.resolve(),
};
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => ({ chats: mockChats }) }));

it("takes the account's drafts with its chats, the one of a new chat too, and no other account's", async () => {
  const [mine, other] = [newChatDraftKey("me"), newChatDraftKey("other")];
  useOllamaPrefsStore.setState({ lastAccountId: "me" });
  for (const key of ["one", mine, other]) useChatDraftsStore.getState().keep(key, "unsent", []);
  const queryClient = new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  const { result } = renderHook(() => useClearAllChats(), { wrapper });
  await act(async () => result.current.clearAll());
  expect(useChatDraftsStore.getState().texts).toEqual({ [other]: "unsent" });
});
