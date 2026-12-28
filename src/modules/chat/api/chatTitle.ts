// One non-streaming completion for a chat's title, from the model the chat runs on: the cloud's `/api/chat`, or the
// on-device engine when the chat is local, so a local chat never sends a word to the cloud for its title.

import type { ApiClient } from "@/lib/api/client";
import type { WireChatMessage } from "@/modules/chat/api/chat";
import { ReplyPausedError, sendOnDeviceChatMessage } from "@/modules/chat/api/onDeviceChat";
import { endTitle, startTitle } from "@/modules/chat/lib/runningTitles";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";

interface ChatCompletionResponse {
  message?: { content?: string };
}

// Null only when a reply or leaving the app stopped the title: an empty string is what the model answered.
export async function requestChatTitle(
  client: ApiClient,
  model: string,
  messages: WireChatMessage[],
): Promise<string | null> {
  if (isOnDeviceModelName(model)) {
    let text = "";
    const controller = startTitle();
    const { signal } = controller;
    try {
      const reply = sendOnDeviceChatMessage({
        messages,
        model,
        signal,
        isAside: true,
      });
      for await (const event of reply) {
        if (event.eventName === "chat") text += event.content;
      }
      return text;
    } catch (err) {
      // Stopped: no title, so the chat keeps the one it has. Half a title would be worse.
      if (signal.aborted || err instanceof ReplyPausedError) return null;
      throw err;
    } finally {
      endTitle(controller);
    }
  }
  // No `think` flag and no tools: the server applies the model's default, and the reasoning stays out of `content`.
  const body = await client.json<ChatCompletionResponse>("/api/chat", {
    method: "POST",
    body: JSON.stringify({ model, messages, stream: false }),
  });
  return body.message?.content ?? "";
}
