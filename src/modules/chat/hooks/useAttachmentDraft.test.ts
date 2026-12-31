import { act, renderHook, waitFor } from "@testing-library/react-native";
import { asChatId } from "@/lib/types/ids";
import { useAttachmentDraft } from "@/modules/chat/hooks/useAttachmentDraft";
import { useComposerSend } from "@/modules/chat/hooks/useComposerSend";
import { buildAttachment } from "@/modules/chat/lib/attachmentDraft";

const mockSend = jest.fn((): Promise<void> => Promise.resolve());
const mockToast = jest.fn();
let mockFail = (): void => undefined;
jest.mock("expo-router", () => ({ useIsFocused: (): boolean => true }));
jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
jest.mock("@/modules/chat/lib/imageUpload", () => ({
  materializeImageAttachment: (): Promise<never> =>
    new Promise((_resolve, reject) => {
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
