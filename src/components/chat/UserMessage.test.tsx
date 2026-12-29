import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import React from "react";
import { UserMessage } from "@/components/chat/UserMessage";
import type { DbMessage } from "@/lib/db/types";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { asChatId, asMessageId } from "@/lib/types/ids";

const mockToast = jest.fn<void, [ToastOptions]>();

// Reanimated's own mock has no Reduce Motion.
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual<object>("react-native-reanimated/mock"),
  useReducedMotion: (): boolean => false,
}));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): ((options: ToastOptions) => void) => mockToast }));
// Stand-ins: these import icons as ES modules, which Jest does not transform, or read the window.
jest.mock("lucide-react-native/icons/check", () => "Check");
jest.mock("lucide-react-native/icons/copy", () => "Copy");
jest.mock("lucide-react-native/icons/pencil", () => "Pencil");
jest.mock("@/components/chat/ReplyActions", () => ({ MessageAction: "MessageAction" }));
jest.mock("@/components/chat/MessageBubble", () => ({ MessageBubble: "MessageBubble" }));
jest.mock("@/components/chat/AttachmentChip", () => ({ AttachmentChip: "AttachmentChip" }));
jest.mock("@/lib/stores/overlay.store", () => ({ useOverlayStore: (): (() => void) => () => undefined }));

const MESSAGE: DbMessage = {
  id: asMessageId(1), chatId: asChatId("chat"), role: "user", content: "Kyoto hours", thinking: null, model: null,
  createdAt: 0, updatedAt: 0, thinkingTimeStart: null, thinkingTimeEnd: null, status: "complete", errorCode: null,
  webSearchFailed: false, sentWithThink: false, sentWithWebSearch: true, hasReadWeb: false, versionIndex: 0, versionCount: 1,
};

describe("UserMessage", () => {
  it("names the search as soon as the reply below runs one, though its own row has not changed", () => {
    const { rerender } = render(<UserMessage message={MESSAGE} hasReadWeb={false} />);
    expect(screen.queryByText("Web search")).toBeNull();
    rerender(<UserMessage message={MESSAGE} hasReadWeb />);
    expect(screen.getByText("Web search")).toBeTruthy();
  });

  it("says when Copy fails, and Try Again copies the same text", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const copy = jest.mocked(Clipboard.setStringAsync);
    copy.mockClear();
    copy.mockRejectedValueOnce(new Error("no clipboard"));
    render(<UserMessage message={MESSAGE} />);
    await act(async () => {
      fireEvent.press(screen.getByTestId("user-message-copy"));
    });
    const shown = mockToast.mock.calls[0]?.[0];
    expect(shown).toMatchObject({ title: "Couldn't copy the message.", tone: "error" });
    await act(async () => shown?.action?.onPress());
    expect(copy.mock.calls).toEqual([["Kyoto hours"], ["Kyoto hours"]]);
    expect(mockToast).toHaveBeenCalledTimes(1);
  });
});
