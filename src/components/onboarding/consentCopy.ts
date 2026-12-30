// The words of the Consent screen, in one place so the frames, the screen and the tests agree.

import { deviceNoun } from "@/lib/device/idiom";

const DEVICE_NOUN = deviceNoun();

export type PromiseKey = "device" | "cloud" | "memory";

export interface PromiseDetails {
  body: string;
  // Only the cloud promise points at Ollama's own docs.
  link?: { label: string };
}

export interface PromiseCopy {
  key: PromiseKey;
  title: string;
  summary: string;
  details?: PromiseDetails;
}

export const CONSENT_TITLE_LEAD = "Your chats stay ";
export const CONSENT_TITLE_EMPHASIS = "yours";
export const CONSENT_SUBTITLE_LEAD = "Quock is an open-source app for";
export const CONSENT_SUBTITLE_LINK = "Ollama Cloud";
export const CONSENT_SUBTITLE_TAIL = ". Here’s the short version.";
export const CONSENT_SUBTITLE_FULL =
  "Quock is an open-source app for Ollama Cloud. Here’s the short version.";

export const CONSENT_PROMISES: readonly PromiseCopy[] = [
  {
    key: "device",
    title: `Your chat history stays on this ${DEVICE_NOUN}`,
    // Visible without opening Details: the notice PRIVACY.md §10 promises for a new recipient.
    summary:
      "Quock has no servers and no tracking. Model downloads contact Ollama’s registry, which sees your IP address, never your chats.",
    details: {
      body: `Your chats are stored only on this ${DEVICE_NOUN}. Quock runs no servers of its own and collects no analytics or tracking.`,
    },
  },
  {
    key: "cloud",
    title: "Cloud replies come from Ollama Cloud",
    summary: "Your text and attachments are sent there to generate each reply.",
    details: {
      body: "When you message a cloud model, your text and any attachments are sent to Ollama Cloud, a third-party service, to generate the reply. On-device models never send your chats.",
      link: { label: "How Ollama Cloud works" },
    },
  },
  {
    key: "memory",
    title: "Memory, on your terms",
    summary:
      "When it’s on, Quock remembers a few facts, like your name, and sends them with your messages.",
  },
];

export const CONSENT_AGREE = "Agree & Sign In";
export const CONSENT_AGREE_SIGNED_IN = "Agree & Continue";
export const CONSENT_OPENING = "Opening sign-in…";
export const CONSENT_ON_DEVICE = "Use On-Device Only";
