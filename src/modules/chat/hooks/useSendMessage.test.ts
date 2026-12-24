import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react-native";
import React from "react";
import { asChatId, asMessageId } from "@/lib/types/ids";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";

const mockAppend = jest.fn();
const mockList = jest.fn();
const mockSetModelIfUnset = jest.fn();
const mockDb = {
  chats: { setModelIfUnset: mockSetModelIfUnset },
  messages: { append: mockAppend, listByChat: mockList },
};

jest.mock("@/lib/contexts/ApiContext", () => ({
  useApi: (): object => ({ client: {} }),
}));
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));
jest.mock("@/lib/hooks/useToast", () => ({
  useToast: (): (() => void) => () => undefined,
}));
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => ({
  useChatComposerModes: (): object => ({
    thinkEnabled: false,
    webSearchEnabled: false,
  }),
}));
jest.mock("@/modules/chat/hooks/useUpdateReplyUnread", () => ({
  useUpdateReplyUnread: (): (() => void) => () => undefined,
}));
jest.mock("@/modules/chat/hooks/useUpdateChatAutoTitle", () => ({
  useUpdateChatAutoTitle: (): object => ({}),
}));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({
  useHasConfirmedToolsCapability: (): boolean => false,
  useHasThinkingCapability: (): boolean => false,
  useHasToolsCapability: (): boolean => false,
  useHasVisionCapability: (): boolean => false,
}));
// What the hook answers before the chat's pin is read: the default, here a cloud model.
jest.mock("@/modules/models/hooks/useChatModel", () => ({
  useChatModel: (): object => ({
    model: { name: "glm-5.2" },
    sendModel: null,
  }),
}));

describe("useSendMessage before the chat's own model is read", () => {
  it("refuses to send, retry, continue or edit instead of using the default", async () => {
    const client = new QueryClient();
    const wrapper = ({
      children,
    }: {
      children: React.ReactNode;
    }): React.ReactElement =>
      React.createElement(QueryClientProvider, { client }, children);
    const { result } = renderHook(() => useSendMessage(asChatId("chat-1")), {
      wrapper,
    });
    const { send, retry, continueTurn, editAndResend } = result.current;
    const id = asMessageId(1);
    await expect(send({ text: "private" })).rejects.toThrow(
      "No model selected",
    );
    await expect(retry(id)).rejects.toThrow("No model selected");
    await expect(continueTurn(id)).rejects.toThrow("No model selected");
    await expect(editAndResend(id, "private")).rejects.toThrow(
      "No model selected",
    );
    expect(mockSetModelIfUnset).not.toHaveBeenCalled();
    expect(mockAppend).not.toHaveBeenCalled();
    expect(mockList).not.toHaveBeenCalled();
  });
});
