import { act, render, renderHook, waitFor } from "@testing-library/react-native";
import { createElement, useEffect } from "react";
import { asChatId } from "@/lib/types/ids";
import { useAttachmentDraft } from "@/modules/chat/hooks/useAttachmentDraft";
import { useComposerSend } from "@/modules/chat/hooks/useComposerSend";
import { buildAttachment } from "@/modules/chat/lib/attachmentDraft";
import { disk } from "@/modules/chat/lib/testFileSystem";
import { useChatDraftsStore } from "@/modules/chat/stores/chatDrafts.store";
import type { UiAttachment } from "@/modules/chat/types";

const mockSend = jest.fn((): Promise<void> => Promise.resolve());
const mockToast = jest.fn();
let mockFail = (): void => undefined;
let mockFinish = (_uri: string): void => undefined;
jest.mock("@/lib/contexts/DbContext", () => ({
  useDb: (): object => ({ attachments: { listFiles: (): Promise<never[]> => Promise.resolve([]) } }),
}));
const mockMacBuild = { IS_MAC_BUILD: true };
jest.mock("@/lib/device/macBuild", () => ({
  get IS_MAC_BUILD(): boolean {
    return mockMacBuild.IS_MAC_BUILD;
  },
}));
jest.mock("expo-router", () => ({ useIsFocused: (): boolean => true }));
jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
jest.mock("@/modules/chat/lib/imageUpload", () => ({
  materializeImageAttachment: (file: object): Promise<object> =>
    new Promise((resolve, reject) => {
      mockFinish = (uri): void => resolve({ ...file, uri });
      mockFail = (): void => reject(new Error("no such image"));
    }),
}));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): jest.Mock => mockToast }));
jest.mock("@/lib/hooks/useHaptics", () => ({ useHaptics: (): object => ({ light: jest.fn() }) }));
jest.mock("@/modules/chat/hooks/useIsStreaming", () => ({ useIsStreaming: (): boolean => false }));
jest.mock("@/modules/chat/hooks/useSendMessage", () => ({ useSendMessage: (): object => ({ send: mockSend, abort: jest.fn() }) }));

function useComposer(): { draft: ReturnType<typeof useAttachmentDraft>; composer: ReturnType<typeof useComposerSend> } {
  const draft = useAttachmentDraft();
  const composer = useComposerSend({
    chatId: asChatId("chat"),
    text: "What is this?",
    setText: jest.fn(),
    editingId: null,
    hasModel: true,
    attachments: draft.attachments,
    isWebSearchOn: false,
    onEditSend: jest.fn(),
    onClearAttachments: draft.clear,
    onTakeAttachments: () => [],
  });
  return { draft, composer };
}

it("keeps a photo that could not be prepared as a bad tile, so the send waiting for it does not go without it", async () => {
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  const { result } = renderHook(useComposer);
  const photo = buildAttachment({ filename: "a.heic", uri: "file:///a.heic", mimeType: "image/heic" }, 1);
  act(() => result.current.draft.add(photo));
  act(() => result.current.composer.send());
  await act(async () => mockFail());
  await waitFor(() => expect(mockToast).toHaveBeenCalledTimes(1));
  expect(mockSend).not.toHaveBeenCalled();
  expect(result.current.draft.attachments).toEqual([{ ...photo, status: "invalid", invalidReason: "unsupported_type" }]);
  expect(result.current.composer.isSendEnabled).toBe(false);
  // Removing it frees the button, but the send has to be asked for again.
  act(() => result.current.draft.remove(photo.id));
  expect(result.current.composer.isSendEnabled).toBe(true);
  expect(mockSend).not.toHaveBeenCalled();
});

it("deletes the full-size photo once the kept draft has taken its resized copy", async () => {
  const folder = "file:///var/APP/Library/Caches";
  const [picked, small] = [`${folder}/DocumentPicker/picked.jpg`, `${folder}/ImageManipulator/small.jpg`];
  disk.set(picked, new Uint8Array([1]));
  disk.set(small, new Uint8Array([1]));
  let latest: ReturnType<typeof useAttachmentDraft> | undefined;
  function Keeper({ files }: { files: readonly UiAttachment[] }): null {
    useEffect(() => useChatDraftsStore.getState().keep("chat", "", files), [files]);
    return null;
  }
  function Home(): React.ReactElement {
    latest = useAttachmentDraft();
    return createElement(Keeper, { files: latest.attachments });
  }
  render(createElement(Home));
  const photo = buildAttachment({ filename: "a.jpg", uri: picked, mimeType: "image/jpeg" }, 1);
  act(() => void latest?.add(photo));
  await act(async () => mockFinish(small));
  expect([disk.has(picked), disk.has(small)]).toEqual([false, true]);
});

it("deletes the files of a composer that goes, unless the chat's draft still keeps them", async () => {
  const uri = "file:///var/APP/Library/Caches/DocumentPicker/0F8FAD5B-D9CB-469F-A165-70867728950E.txt";
  const note = buildAttachment({ filename: "a.txt", uri, mimeType: "text/plain" }, 1);
  const leave = async (): Promise<boolean> => {
    disk.set(uri, new Uint8Array([1]));
    const { result, unmount } = renderHook(useAttachmentDraft);
    act(() => void result.current.add(note));
    unmount();
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
    return disk.has(uri);
  };
  useChatDraftsStore.getState().keep("chat", "", [note]);
  expect(await leave()).toBe(true);
  useChatDraftsStore.getState().forgetAll();
  expect(await leave()).toBe(false);
  // A phone leaves them to the sweep after an update.
  mockMacBuild.IS_MAC_BUILD = false;
  expect(await leave()).toBe(true);
  mockMacBuild.IS_MAC_BUILD = true;
});
