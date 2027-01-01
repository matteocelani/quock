// The Mac's Ollama tells its cloud models by name alone, so the name a chat stores also says where the chat runs.

import { isMac } from "@/lib/device/idiom";
import { isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import { isOnDeviceModelName } from "@/lib/onDevice/onDeviceLLM";

// `gemma4:cloud`, `gpt-oss:120b-cloud`, `gpt-oss:120b:cloud`. A `-cloud` outside the tag is part of a local name.
const CLOUD_NAME = /:(?:[^:]*-)?cloud$/i;

export function isCloudSpelledName(name: string): boolean {
  return CLOUD_NAME.test(name);
}

// A model whose messages stay on this device, whichever program runs it.
export function isLocalModelName(name: string): boolean {
  if (!isMac()) return isOnDeviceModelName(name);
  return isAppleIntelligenceModel(name) || !isCloudSpelledName(name);
}

// A model on this Mac that Ollama runs, not Quock itself.
export function isOllamaLocalModelName(name: string): boolean {
  return isMac() && !isAppleIntelligenceModel(name) && !isCloudSpelledName(name);
}

// Ollama reads a name without a tag as `:latest`, and its lists always write it out.
export function withTag(name: string): string {
  const trimmed = name.trim();
  return trimmed.slice(trimmed.lastIndexOf("/") + 1).includes(":") ? trimmed : `${trimmed}:latest`;
}

const COPIED_COMMAND = /^ollama\s+(?:run|pull)(?:\s+|$)/i;
const COPIED_ADDRESS = /^(?:https?:\/\/)?(?:www\.)?ollama\.com(?:\/(?:library(?:\/|$))?|$)/i;

// What a person pastes from ollama.com, a command or the address of a model's page, down to the name in it, or to
// nothing when they hold none.
export function pastedModelName(text: string): string {
  const trimmed = text.trim();
  const command = trimmed.replace(COPIED_COMMAND, "");
  if (command !== trimmed) return command.split(/\s+/).find((word) => !word.startsWith("-")) ?? "";
  const path = trimmed.replace(COPIED_ADDRESS, "");
  return path === trimmed ? trimmed : (path.split(/[?#]/)[0] ?? "").replace(/(?:\/tags)?\/?$/, "");
}
