// The Mac's consent, word for word as the design sets it. A change of meaning here bumps MAC_AI_CONSENT_VERSION and
// goes into docs/PRIVACY.md with it.

export type MacPromiseKey = "mac" | "cloud" | "memory";

export interface MacPromiseWords {
  key: MacPromiseKey;
  title: string;
  text: string;
  link?: string;
}

export const MAC_PROMISES: readonly MacPromiseWords[] = [
  {
    key: "mac",
    title: "Your chats are stored on this Mac",
    text: "Quock has no servers and no tracking. Messages to models on this Mac never leave it.",
  },
  {
    key: "cloud",
    title: "Cloud replies come from Ollama Cloud",
    text: "Your text, attachments and web searches are sent there to make each reply.",
    link: "How Ollama Cloud works",
  },
  {
    key: "memory",
    title: "Memory, on your terms",
    text: "Quock remembers a few facts, like your name, and adds them to your messages.",
  },
];

export const MAC_AGREE = "Agree and Continue";
export const MAC_AGREE_SIGN_IN = "Agree and Sign In…";
export const MAC_ONLY = "Use This Mac Only";
