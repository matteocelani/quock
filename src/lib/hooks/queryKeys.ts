// Centralised TanStack Query keys. Use these accessors instead of literal arrays so renames and typos are caught at compile time.

import type { AttachmentId, ChatId } from "@/lib/types/ids";

export const queryKeys = {
  user: () => ["user"] as const,
  chats: () => ["chats"] as const,
  // Device-wide chat storage total (all accounts), for the "clear all data on this device" confirm.
  deviceStorage: () => ["deviceStorage"] as const,
  // Message-text matches for the drawer search, keyed by the trimmed term.
  messageSearch: (term: string) => ["chats", "messageSearch", term] as const,
  chat: (id: ChatId) => ["chat", id] as const,
  // Pinned model NAME for a chat, kept separate from the heavy `chat(id)` entry so the
  // model badge + composer subscribe to it without re-rendering on every streamed token.
  chatModel: (id: ChatId) => ["chat", id, "model"] as const,
  // Per-chat sticky composer toggles (think + web search), kept off the heavy `chat(id)` entry
  // so the composer subscribes without re-rendering on every streamed token.
  chatComposerModes: (id: ChatId) => ["chat", id, "modes"] as const,
  // Sources, memory changes and run facts of every reply in a chat, read apart from the heavy `chat(id)` entry.
  messageExtras: (id: ChatId | null) => ["chat", id, "extras"] as const,
  // The chat a branch came from (id + title), read once for the "Branched from" line.
  chatParent: (id: ChatId) => ["chat", id, "parent"] as const,
  // A sent photo written out again from its stored bytes, once its own file is gone.
  photoFile: (id: AttachmentId) => ["photoFile", id] as const,
  // Prefix key for matching every per-chat cache entry at once (e.g. bulk removeQueries).
  chatRoot: () => ["chat"] as const,
  cloudModels: () => ["models", "cloud"] as const,
  // Models already downloaded to this phone (read from disk), and the ones Ollama offers to download (from ollama.com).
  onDeviceInstalled: () => ["models", "onDevice", "installed"] as const,
  onDeviceCatalog: () => ["models", "onDevice", "catalog"] as const,
  modelDetails: (name: string) => ["modelDetails", name] as const,
  // The Ollama on this Mac. Its names carry where a model runs, so a cloud model and its local twin never share an entry.
  ollamaRoot: () => ["ollama"] as const,
  ollamaInstalled: () => ["ollama", "installed"] as const,
  ollamaLoaded: () => ["ollama", "loaded"] as const,
  ollamaSuggestions: () => ["ollama", "suggestions"] as const,
  ollamaDetails: (name: string) => ["ollama", "details", name] as const,
  // The Memory page's remembered facts, read from SQLite; every writer of the memory table invalidates it.
  memoryFacts: () => ["memoryFacts"] as const,
} as const;
