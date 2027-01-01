// One non-streaming completion for a chat's title, from the model the chat runs on: the cloud's `/api/chat`, or the
// on-device engine when the chat is local, so a local chat never sends a word to the cloud for its title.

import type { ApiClient } from "@/lib/api/client";
import { OLLAMA_ROUTES } from "@/lib/api/config";
import type { WireChatMessage } from "@/modules/chat/api/chat";
import { ReplyPausedError, sendOnDeviceChatMessage } from "@/modules/chat/api/onDeviceChat";
import { endTitle, startTitle } from "@/modules/chat/lib/runningTitles";
import { assertCloudAllowed } from "@/lib/ollama/cloudAccess";
import { isOllamaLocalModelName } from "@/lib/ollama/modelNames";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";

interface ChatCompletionResponse {
  message?: { content?: string };
}

// Ollama on this Mac serves one request per model at a time, so a reply stops the title here too. Reasoning is turned
// off where the model allows it: a title is not worth minutes of it.
async function requestLocalTitle(
  client: ApiClient,
  model: string,
  messages: WireChatMessage[],
  canStopThinking: boolean,
): Promise<string | null> {
  const controller = startTitle();
  const { signal } = controller;
  try {
    const body = { model, messages, stream: false, ...(canStopThinking ? { think: false } : {}) };
    const reply = await client.json<ChatCompletionResponse>(OLLAMA_ROUTES.chat, {
      method: "POST",
      body: JSON.stringify(body),
      signal,
    });
    return reply.message?.content ?? "";
  } catch (err) {
    if (signal.aborted) return null;
    throw err;
  } finally {
    endTitle(controller);
  }
}

// Null only when a reply or leaving the app stopped the title: an empty string is what the model answered.
export async function requestChatTitle(
  client: ApiClient,
  model: string,
  messages: WireChatMessage[],
  canStopThinking = false,
): Promise<string | null> {
  if (isOllamaLocalModelName(model)) return requestLocalTitle(client, model, messages, canStopThinking);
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
  assertCloudAllowed();
  // No `think` flag and no tools: the server applies the model's default, and the reasoning stays out of `content`.
  const body = await client.json<ChatCompletionResponse>(OLLAMA_ROUTES.chat, {
    method: "POST",
    body: JSON.stringify({ model, messages, stream: false }),
  });
  return body.message?.content ?? "";
}
