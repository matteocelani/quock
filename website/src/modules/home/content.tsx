import type { ComponentType, ReactNode, SVGProps } from "react";
import {
  CameraIcon,
  CloudIcon,
  CodeIcon,
  DocumentIcon,
  GlobeIcon,
  HandIcon,
  ImageIcon,
  KeyIcon,
  LaptopIcon,
  LockIcon,
  OfflineIcon,
  PhoneIcon,
  PinIcon,
  SparkIcon,
  TableIcon,
  TabletIcon,
  ThinkIcon,
} from "@/components/ui/icons";
import type { ScreenName } from "@/modules/home/screens";
import { SITE } from "@/lib/site";

// The icon is already rendered: a server page cannot hand a component function to a client one.
interface ShowcaseTab {
  icon: ReactNode;
  lead: string;
  body: string;
  screen: ScreenName;
}

export interface Showcase {
  id: string;
  eyebrow: string;
  title: string;
  // A word that gets the thinking sheen after the title, as the app's thinking label does.
  shimmerWord?: string;
  lead: string;
  tabs: readonly ShowcaseTab[];
  footnote?: string;
}

export const MODELS_SHOWCASE: Showcase = {
  id: "models",
  eyebrow: "Open models",
  title: "Local or cloud. One tap.",
  lead: "Run a small model on your device, or pick any model on Ollama Cloud.",
  tabs: [
    {
      icon: <PhoneIcon />,
      lead: "On your device.",
      body: "Qwen, Gemma, LFM and Bonsai run offline, beside Apple Intelligence.",
      screen: "local",
    },
    {
      icon: <CloudIcon />,
      lead: "On Ollama Cloud.",
      body: "Need more? Every model it hosts, each with a line that says what it is good at.",
      screen: "cloud",
    },
    {
      icon: <HandIcon />,
      lead: "Three taps.",
      body: "Open the app, tap the model at the top, pick one and type.",
      screen: "home",
    },
  ],
};

export const THINKING_SHOWCASE: Showcase = {
  id: "thinking",
  eyebrow: "Reasoning",
  title: "Watch it",
  shimmerWord: "think.",
  lead: "Follow the reasoning step by step, right above the answer.",
  footnote: "Photos, Thinking and Search need a model that supports them.",
  tabs: [
    {
      icon: <ThinkIcon />,
      lead: "Open the reasoning.",
      body: "Thinking models show their work in a fold you can open or ignore.",
      screen: "thinking",
    },
    {
      icon: <DocumentIcon />,
      lead: "Bring your files.",
      body: "Attach photos and PDFs, turn on Thinking and ask what they add up to.",
      screen: "files",
    },
    {
      icon: <GlobeIcon />,
      lead: "See the sources.",
      body: "Keep Search on and the answer lists the pages it used.",
      screen: "search",
    },
  ],
};

// An icon, a bold lead-in and a muted line: the tiles under privacy and under the Mac.
export interface HomePoint {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  lead: string;
  body: string;
}

export const HOME_PRIVACY = {
  eyebrow: "Privacy",
  // The second part carries the headline's one highlighter stroke.
  title: ["Your chats stay", "yours."],
  lead: "Pick a local model and the whole conversation stays on your device.",
  link: "How Quock handles your data",
} as const;

export const HOME_PRIVACY_POINTS: readonly HomePoint[] = [
  { icon: PhoneIcon, lead: "Runs on your device.", body: "The model reads and answers right there." },
  { icon: OfflineIcon, lead: "Works offline.", body: "Download a model once, then chat in airplane mode." },
  { icon: KeyIcon, lead: "No account needed.", body: "Skip the sign-in, download a model and type." },
];

export const MAC_SECTION = {
  eyebrow: "On the Mac",
  title: "The models you already have.",
  lead: "Quock works with the Ollama installed on your Mac. Same models, same account, nothing installed twice.",
  footnote: `macOS ${SITE.minimumMacos} or later. Ollama is a separate app, version ${SITE.minimumOllama} or later.`,
} as const;

export const MAC_POINTS: readonly HomePoint[] = [
  {
    icon: TableIcon,
    lead: "Every model in one table.",
    body: "Run, download and delete the ones on your Mac, and see how much memory the running ones use.",
  },
  {
    icon: LaptopIcon,
    lead: "Built for the Mac.",
    body: "A sidebar, a full menu bar, keyboard shortcuts, and files you drop right into the chat.",
  },
  {
    icon: CloudIcon,
    lead: "No Ollama? Still works.",
    body: "Sign in to Ollama Cloud from Quock, or use Apple Intelligence where your Mac has it.",
  },
];

export const HERO = {
  // Two lines; the second carries the headline's one highlighter stroke.
  headline: ["Open. Type.", "That’s it."],
  aside: "Psst… it’s interactive!",
  facts: [
    { label: "Private and offline", value: "On your device" },
    { label: "Every model on", value: "Ollama Cloud" },
  ],
} as const;

export const HOW_IT_WORKS = { eyebrow: "How it works", title: "Ready in minutes." } as const;

export const FINAL_CTA = { account: "No account needed" } as const;

export type BentoMock = "attach" | "notification" | "memory" | "dataFlow" | "continue" | "menu";

interface BentoCell {
  mock: BentoMock;
  lead: string;
  body: string;
}

export const BENTO_TITLE = "Every corner, covered.";

export const BENTO_CELLS: readonly BentoCell[] = [
  {
    mock: "attach",
    lead: "Attach anything.",
    body: "Photos, screenshots and PDFs. Quock reads a document's text, or runs OCR on your device when there is none.",
  },
  {
    mock: "notification",
    lead: "Keeps going in the background.",
    body: "Leave mid-answer and a cloud model keeps streaming for a while; Quock can tell you when it is ready.",
  },
  {
    mock: "memory",
    lead: "Remembers what matters.",
    body: "A few facts you share, stored on your device. Cloud models get them with your messages while memory is on. See, edit or forget each one in Settings.",
  },
  {
    mock: "dataFlow",
    lead: "See where it goes.",
    body: "A local chat is answered on your device. Cloud chats go to Ollama Cloud, with no Quock server between.",
  },
  { mock: "continue", lead: "Never lose an answer.", body: "A reply cut short continues where it stopped, instead of starting over." },
  {
    mock: "menu",
    lead: "Act on any part.",
    body: "Select text for a Deep Dive or, with a cloud model, a web search. Branch the chat from any reply.",
  },
];

interface Feature {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: readonly [string, string];
}

// The app's headline capabilities: the icon grid shows them, the JSON-LD and llms.txt list them.
export const FEATURES: readonly Feature[] = [
  { icon: LockIcon, title: ["Private local", "models"] },
  { icon: CloudIcon, title: ["Every cloud", "model"] },
  { icon: ThinkIcon, title: ["Thinking", "on demand"] },
  { icon: GlobeIcon, title: ["Live web", "search"] },
  { icon: DocumentIcon, title: ["On-device", "PDF reading"] },
  { icon: PinIcon, title: ["Pinned chats", "and branches"] },
  { icon: TabletIcon, title: ["Made for iPad,", "Duo and Mac"] },
  { icon: CodeIcon, title: [`${SITE.priceLabel} and`, "open source"] },
];

// The grid's capabilities plus the ones too long for a two-line title.
export const APP_FEATURES: readonly string[] = [
  ...FEATURES.map((feature) => feature.title.join(" ")),
  "Local models that work offline, with no account",
  "Apple Intelligence as a model, on devices that support it",
  "On iPad, a sidebar beside the chat in landscape, a window you can resize and keyboard shortcuts",
  "On iPhone Duo, a layout for the outer screen, the inner one and both half-open poses",
  "On the Mac, the models of the Ollama installed there: run, download and delete them without installing anything twice",
  "On the Mac, a sidebar, a full menu bar, keyboard shortcuts, a Settings window and files you can drop into a chat",
  "Replies that stream in word by word",
  "Images and screenshots for vision models",
  "Memory stored on your device, sent to cloud models with your messages only while it is on",
  "Cloud answers that keep streaming for a while in the background",
  "Chats stored on your device, no analytics",
  "Light and dark themes",
];

// Sample content inside the bento mocks: what each mock shows, kept beside the tiles that hold them.
export const MOCK_COPY = {
  attachActions: [
    { label: "Camera", icon: CameraIcon },
    { label: "Photos", icon: ImageIcon },
    { label: "Files", icon: DocumentIcon },
  ],
  pdfTag: "PDF",
  pdfName: "lease-agreement.pdf",
  pdfNote: "Text read on this device",
  notification: "Your answer is ready.",
  notificationTime: "now",
  memoryLabel: "Memory",
  memoryNote: "A few facts, kept on this device",
  dataFlowTitle: "Where your data goes",
  dataFlowColumns: { where: "Place", what: "What", when: "When" },
  continueText: "The quickest route is the coastal road, then the ferry from Anacortes. Leave before nine and you\u2026",
  continueAction: "Continue",
  continueStatus: "Interrupted",
  excerptMarked: "Setting it up algebraically, where x is the ball\u2019s price",
  excerptRest: ", the bat costs x + $1.00 and together they cost $1.10.",
  excerptActions: [
    { label: "Deep Dive", icon: SparkIcon },
    { label: "Search the Web", icon: GlobeIcon },
  ],
} as const;

// The device itself, then the recipients of docs/PRIVACY.md section 4 (Ollama split in two), drawn as the bento's data table.
export const DATA_FLOW = [
  { where: "Your device", what: "Chats, memory, local models", when: "Always", isNothing: false },
  { where: "Ollama Cloud", what: "Cloud chats and web searches you send, with memory while it is on", when: "On send", isNothing: false },
  { where: "Ollama's registry", what: "The name of a model you download", when: "On download", isNothing: false },
  { where: "Apple", what: "The telemetry its system collects for every app", when: "Per your settings", isNothing: false },
  { where: "Quock's author", what: "Nothing", when: "Never", isNothing: true },
] as const;
