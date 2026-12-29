import { act, render, screen } from "@testing-library/react-native";
import React from "react";
import type { AttachmentChipProps } from "@/components/chat/AttachmentChip";
import { UserMessage } from "@/components/chat/UserMessage";
import type { DbAttachment, DbMessage } from "@/lib/db/types";
import type { ViewedPhoto } from "@/lib/stores/overlay.store";
import { asAttachmentId, asChatId, asMessageId } from "@/lib/types/ids";

const LOST_URI = "file:///old/kyoto.jpg";
const mockDrawnUri = "file:///new/1.jpg";
const mockOpenedUri = "file:///new/1-again.jpg";
jest.mock("@/modules/chat/hooks/usePhotoUri", () => ({
  usePhotoUri: (): object => ({ uri: mockDrawnUri, withUri: (onUri: (uri: string) => void): void => onUri(mockOpenedUri) }),
}));
const mockOpenPhoto = jest.fn<void, [ViewedPhoto]>();
jest.mock("@/lib/stores/overlay.store", () => ({ useOverlayStore: (): typeof mockOpenPhoto => mockOpenPhoto }));
// Reanimated's own mock has no Reduce Motion.
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual<object>("react-native-reanimated/mock"),
  useReducedMotion: (): boolean => false,
}));
// Stand-ins: these import icons as ES modules, which Jest does not transform, or read the window.
jest.mock("lucide-react-native/icons/check", () => "Check");
jest.mock("lucide-react-native/icons/copy", () => "Copy");
jest.mock("lucide-react-native/icons/pencil", () => "Pencil");
jest.mock("@/components/chat/ReplyActions", () => ({ MessageAction: "MessageAction" }));
jest.mock("@/components/chat/MessageBubble", () => ({ MessageBubble: "MessageBubble" }));
jest.mock("@/components/chat/AttachmentChip", () => ({ AttachmentChip: "AttachmentChip" }));

const MESSAGE: DbMessage = {
  id: asMessageId(1), chatId: asChatId("chat"), role: "user", content: "Where is this?", thinking: null, model: null,
  createdAt: 5, updatedAt: 5, thinkingTimeStart: null, thinkingTimeEnd: null, status: "complete", errorCode: null,
  webSearchFailed: false, sentWithThink: false, sentWithWebSearch: false, hasReadWeb: false, versionIndex: 0, versionCount: 1,
};
const PHOTO: DbAttachment = {
  id: asAttachmentId(1), messageId: MESSAGE.id, filename: "kyoto.jpg", mimeType: "image/jpeg", data: new Uint8Array(), uri: LOST_URI,
  sizeBytes: 3, textContent: null, derivedFrom: null, isTextTrimmed: false,
};

describe("UserMessage's photo", () => {
  it("is drawn and opened from where it can be drawn now, not from its stored path", () => {
    render(<UserMessage message={MESSAGE} attachments={[PHOTO]} />);
    const chip = screen.UNSAFE_getByType("AttachmentChip" as unknown as React.ComponentType<AttachmentChipProps>).props;
    expect(chip.uri).toBe(mockDrawnUri);
    act(() => chip.onOpen?.());
    expect(mockOpenPhoto).toHaveBeenCalledWith({ uri: mockOpenedUri, filename: "kyoto.jpg", sentAt: 5 });
  });
});
