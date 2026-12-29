import { act, renderHook } from "@testing-library/react-native";
import { asChatId } from "@/lib/types/ids";
import { firstPerChat, type QueuedReply } from "@/modules/chat/hooks/useNotificationReplyQueue";
import { useSendNotificationReply } from "@/modules/chat/hooks/useSendNotificationReply";
import { useChatBusyStore } from "@/modules/chat/stores/chatBusy.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

const mockSend = jest.fn().mockResolvedValue(undefined);
const mockModel = { name: "glm-5.2" };

jest.mock("@/modules/chat/hooks/useSendMessage", () => ({
  useSendMessage: (): object => ({ send: mockSend }),
}));
jest.mock("@/modules/models/hooks/useChatModel", () => ({
  useChatModel: (): object => ({ model: mockModel, isResolved: true }),
}));
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => ({
  useChatComposerModes: (): object => ({ webSearchEnabled: true, isLoaded: true }),
}));

const CHAT = asChatId("chat-1");

function queued(key: number, chatId = CHAT): QueuedReply {
  return { key, chatId, text: `reply ${key}` };
}

describe("a Reply typed on a banner", () => {
  it("waits for the reply its chat is writing, then for a turn that is starting, and goes once", async () => {
    const running = new AbortController();
    act(() => useStreamingStore.getState().startStream(CHAT, running));
    renderHook(() => useSendNotificationReply(queued(1), jest.fn()));
    expect(mockSend).not.toHaveBeenCalled();

    act(() => {
      useChatBusyStore.getState().begin("start", CHAT);
      useStreamingStore.getState().endStream(CHAT, running);
    });
    expect(mockSend).not.toHaveBeenCalled();

    await act(async () => useChatBusyStore.getState().end("start", CHAT));
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockSend).toHaveBeenCalledWith({ text: "reply 1", webSearch: true });
  });

  it("goes after the one typed before it in the same chat, beside those of other chats", () => {
    const other = asChatId("chat-2");
    const queue = [queued(1), queued(2), queued(3, other)];
    expect(firstPerChat(queue).map((reply) => reply.key)).toEqual([1, 3]);
    expect(firstPerChat(queue.slice(1)).map((reply) => reply.key)).toEqual([2, 3]);
  });
});
