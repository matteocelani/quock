import { SITE } from "@/lib/site";

export interface GuideItem {
  title: string;
  body: string;
}

export const GUIDE_TITLE = "How to use Ollama Cloud on iPhone, iPad and Mac";
export const GUIDE_HEADLINE = "Ollama Cloud on iPhone, iPad and Mac";
export const GUIDE_UPDATED = "2027-01-01";
// How long setup takes; the intro says it and the HowTo JSON-LD declares it.
export const GUIDE_MINUTES = 3;

// The page's step ids and the HowTo step URLs share this, so the links can never break.
export function stepAnchor(index: number): string {
  return `step-${index + 1}`;
}

export const GUIDE_INTRO = `Quock brings the open models on Ollama Cloud, from Gemma and GPT-OSS to DeepSeek, Kimi and GLM, to your device in about ${GUIDE_MINUTES} minutes, and runs small ones right on it.`;

// One source for the home page's "How it works", this guide, its HowTo JSON-LD and llms.txt.
export const GUIDE_STEPS: readonly GuideItem[] = [
  {
    title: "Download Quock.",
    body: `Quock is ${SITE.priceLabel.toLowerCase()} on the App Store for ${SITE.devices}, on ${SITE.requirements}.`,
  },
  {
    title: "Sign in once.",
    body: "Tap Agree & Sign In and approve Quock with your ollama.com account to use cloud models. Or tap Use On-Device Only and start with no account. On a Mac with Ollama, Quock uses the account signed in there.",
  },
  {
    title: "Pick a model.",
    body: "Tap the model at the top, or beside Send on a Mac. Choose any one in Cloud, or download a small one in Local and keep the chat on your device.",
  },
  {
    title: "Type.",
    body: "The reply streams in word by word, and every chat is stored on your device.",
  },
];

export const GUIDE_MAC_TITLE = "On your Mac.";

export const GUIDE_MAC: readonly GuideItem[] = [
  {
    title: "Start with Ollama, or without it.",
    body: `If Ollama ${SITE.minimumOllama} or later is installed, open it and its models appear in Quock. It is a separate app that you install yourself. Without it, sign in to Ollama Cloud from Quock, or use Apple Intelligence where your Mac has it.`,
  },
  {
    title: "Manage your models.",
    body: "Press ⌘2 for the table of models on this Mac. Download one by name, see its size and the memory it uses, or delete it. The changes are made in Ollama, so other apps that use it see them too.",
  },
  {
    title: "Keep your hands on the keyboard.",
    body: "⌘N starts a chat, ⌘F searches your chats, ⇧⌘M opens the model menu and ⌘. stops a reply. Every command is in the menu bar.",
  },
  {
    title: "Drop in a file.",
    body: "Drag an image or a document anywhere in the window and it lands beside your message.",
  },
  {
    title: "Search when you choose to.",
    body: "Search works with local models that can use tools, and starts off. Turn it on and the words of the search go to Ollama's servers, while the model still answers on your Mac.",
  },
];

export const GUIDE_TIPS_TITLE = "Make the most of it.";

export const GUIDE_TIPS: readonly GuideItem[] = [
  {
    title: "Let it think.",
    body: "Tap + and turn on Thinking. Models that reason show their work in a fold above the answer.",
  },
  {
    title: "Search the web mid-answer.",
    body: "With a cloud model, Search is on for questions that need fresh facts, and the answer lists its sources. Tap it under the message field to turn it off.",
  },
  {
    title: "Ask about a PDF or a photo.",
    body: "Attach a document and Quock reads its text, or runs OCR on your device when there is none. Photos need a vision model.",
  },
  {
    title: "Dig into one part.",
    body: "Select text in a reply to send just that piece to a Deep Dive or, with a cloud model, a web search.",
  },
  {
    title: "Set a default model.",
    body: "Pick the model every new chat starts with in Settings, along with the theme and haptics.",
  },
  {
    title: "Let it remember you.",
    body: "Memory keeps a few facts you share on your device and sends them to cloud models with your messages while it is on, so new chats start warm. Edit or forget each one in Settings.",
  },
];

export const GUIDE_CHATS: GuideItem = {
  title: "Where your chats live.",
  body: "On your device, in a local database, with no Quock server and no analytics. With a local model, nothing you write is sent, unless you turn on web search on a Mac. When you send a message to a cloud model, it goes to Ollama Cloud with the earlier turns of that chat and, while memory is on, the facts Quock remembers about you.",
};

const STEP_SUMMARY = GUIDE_STEPS.map((step) => {
  const title = step.title.replace(/\.$/, "");
  return title.charAt(0).toLowerCase() + title.slice(1);
}).join(", ");

// Built from the steps, so adding or renaming one keeps the search snippet true.
export const GUIDE_DESCRIPTION = `Use Ollama Cloud models on your iPhone, iPad or Mac in ${GUIDE_STEPS.length} steps: ${STEP_SUMMARY}.`;
