export type ScreenName =
  | "home"
  | "local"
  | "cloud"
  | "chat"
  | "thinking"
  | "search"
  | "files"
  | "chats"
  // The hero's own: the model pill and the toggles are left out, and components/home/hero/phone-live.tsx draws them.
  | "stage_home"
  | "stage_chat"
  | "stage_thinking"
  | "stage_search";

// Size of the framed captures. compose-assets.py reads the width and stops if the height no longer matches.
export const SHOT_WIDTH = 840;
export const SHOT_HEIGHT = 1714;
// The bezel in full pixels, and where its screen starts: compose-assets.py places the capture there, phone-live the pills.
export const FRAME = { width: 1470, screenX: 75, screenY: 66 } as const;

export function screenSrc(screen: ScreenName): string {
  return `/screens/${screen}-${SHOT_WIDTH}.webp`;
}

// The Mac windows, cut out of docs/store/mac/2.png by compose-assets.py, which reads the size from here.
export const MAC_WINDOW = {
  src: "/screens/mac-models.webp",
  width: 2064,
  height: 1290,
  alt: "Quock on a Mac: a chat, and in front of it a window with the models on this Mac, their size and memory",
} as const;

// Alt text lives with the screen, so every place that shows a capture describes it the same way.
export const SCREEN_ALT: Record<ScreenName, string> = {
  home: "Quock's home screen with a local model chosen at the top and a message field at the bottom",
  local: "Quock's model picker on its Local tab: Apple Intelligence, Qwen, Gemma, LFM and Bonsai on the iPhone",
  cloud: "Quock's model picker on its Cloud tab, listing Ollama Cloud models",
  chat: "A chat with a local model, helping to ask for a raise",
  thinking: "A chat showing the model's thinking in three timed steps above its answer",
  search: "A chat answering from the web, with its sources listed under the reply",
  files: "A chat about two photos and a PDF of invoices",
  chats: "The chats drawer in dark mode with pinned chats and a search field",
  stage_home: "Quock's home screen, with the chosen model at the top and a message field at the bottom",
  stage_chat: "A chat helping to ask for a raise",
  stage_thinking: "A chat showing the model's thinking in three timed steps above its answer",
  stage_search: "A chat answering from the web, with its sources listed under the reply",
};

// Names as the two picker captures show them. On the phone every one can think; only cloud ones can search.
export const MODELS = [
  { name: "qwen3.5:2b", isLocal: true },
  { name: "gemma4:e2b", isLocal: true },
  { name: "lfm3:1.7b", isLocal: true },
  { name: "bonsai-2:4b", isLocal: true },
  { name: "glm-5.3", isLocal: false },
  { name: "kimi-k3.1-pro", isLocal: false },
  { name: "gemma4:31b", isLocal: false },
] as const;

export type ModelName = (typeof MODELS)[number]["name"];

// The model the hero stage opens on.
export const PICKED_MODEL = "qwen3.5:2b" satisfies ModelName;
