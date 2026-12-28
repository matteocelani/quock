import type { ApiClient } from "@/lib/api/client";
import { requestChatTitle } from "@/modules/chat/api/chatTitle";
import type { OnDeviceSendOptions } from "@/modules/chat/api/onDeviceChat";

const mockSend = jest.fn<void, [OnDeviceSendOptions]>();

jest.mock("@/modules/chat/api/onDeviceChat", () => ({
  sendOnDeviceChatMessage: (options: OnDeviceSendOptions): unknown[] => {
    mockSend(options);
    return [
      { eventName: "chat", content: "Sea " },
      { eventName: "thinking", thinking: "hm" },
      { eventName: "chat", content: "trip" },
    ];
  },
}));

jest.mock("@/lib/onDevice/onDeviceLLM", () => ({
  isOnDeviceModelName: (name: string): boolean => name.endsWith("-mlx"),
}));

describe("requestChatTitle", () => {
  it("asks a local model beside the chat, never the cloud", async () => {
    const json = jest.fn();
    const messages = [{ role: "user" as const, content: "hi" }];
    await expect(
      requestChatTitle({ json } as unknown as ApiClient, "a:1-mlx", messages),
    ).resolves.toBe("Sea trip");
    expect(mockSend).toHaveBeenCalledWith({
      messages,
      model: "a:1-mlx",
      isAside: true,
      signal: expect.any(AbortSignal),
    });
    expect(json).not.toHaveBeenCalled();
  });
});
