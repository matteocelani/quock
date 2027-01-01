import type { ComponentType, SVGProps } from "react";
import { EyeOffIcon, GlobeIcon, KeyIcon, LaptopIcon, LockIcon, MemoryIcon, PhoneIcon } from "@/components/ui/icons";

interface Principle {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  body: string;
}

export const PRIVACY_UPDATED = "2027-01-01";

export const PRIVACY_DESCRIPTION =
  "How Quock handles your data: local models that keep the chat on your device, cloud chats sent straight to Ollama Cloud, and no analytics.";

export const PRIVACY_LEAD =
  "Pick a local model and the conversation stays on your device. Pick a cloud model and it goes only to Ollama Cloud.";

// A plain-language digest of docs/PRIVACY.md; the policy itself stays the controlling text.
export const PRINCIPLES: readonly Principle[] = [
  {
    icon: LockIcon,
    title: "Local models keep it on your device.",
    body: "A chat with a local model is not sent anywhere while it stays on that model. The model file comes from Ollama's registry when you download it, with no message in the request, and then runs offline. Switching the chat to a cloud model sends its earlier turns along.",
  },
  {
    icon: PhoneIcon,
    title: "Your chats live on your device.",
    body: "Conversations are kept in a local database there, and you can clear them from Settings any time. If iCloud Backup is on, or Time Machine on a Mac, they are part of your own backup. The author runs no backend that receives, stores or processes your data.",
  },
  {
    icon: GlobeIcon,
    title: "Cloud chats go straight to Ollama Cloud.",
    body: "Each message to a cloud model travels with the earlier turns of that chat and, while memory is on, the facts Quock remembers about you, directly to Ollama Cloud over HTTPS. Ollama, Inc. handles it under its own privacy policy.",
  },
  {
    icon: LaptopIcon,
    title: "On a Mac, it works with your Ollama.",
    body: "Quock hands each chat to the Ollama installed on the same Mac. A local model answers there. A cloud chat goes on to Ollama Cloud with the account signed in to Ollama. Web search is off for local models until you turn it on; then the words of the search, and the addresses of the pages it opens, go to Ollama's servers. Without Ollama, Quock connects to Ollama Cloud itself, as on iPhone.",
  },
  {
    icon: KeyIcon,
    title: "No password, or no account.",
    body: "Local models need no account. For the cloud, Quock creates a key pair on your device and signs every request with it. The secret stays in the Keychain and is never sent anywhere. When Quock uses the Ollama on your Mac, the account signed in to Ollama is used instead.",
  },
  {
    icon: MemoryIcon,
    title: "Memory you control.",
    body: "You choose whether memory is on when you start. Remembered facts are stored on your device and travel with every message to a cloud model while it is on. See, edit or forget each one in Settings, or turn memory off. Delete All Data removes every chat and fact.",
  },
  {
    icon: EyeOffIcon,
    title: "Private by default.",
    body: "No analytics, no advertising identifiers, no crash reporters, no profiling for ads or analytics. This website sets no cookies and loads no trackers.",
  },
];

export const PRIVACY_NOTE =
  "This page is a summary. The full privacy policy is the controlling text, covering legal bases, retention and your rights under GDPR and similar laws. For the server side, read";

export const PRIVACY_LINK = "Ollama's privacy policy";
