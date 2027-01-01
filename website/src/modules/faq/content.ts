import { SITE } from "@/lib/site";

interface FaqItem {
  question: string;
  answer: string;
  isPrivacy?: boolean;
}

export const FAQ_UPDATED = "2027-01-01";

export const FAQ_DESCRIPTION =
  "Answers about Quock, the independent iPhone, iPad and Mac app for local models and Ollama Cloud: what you need, which models work, and where chats are stored.";

// Plain text on purpose: the same strings feed the page, the FAQPage JSON-LD and llms.txt.
export const FAQ: readonly FaqItem[] = [
  {
    question: "What is Quock?",
    answer:
      "Quock is a native iPhone, iPad and Mac app for chatting with open AI models. Small ones run on the device itself, offline and with no account. Larger ones run on Ollama Cloud with your ollama.com account. On a Mac, Quock uses the models of the Ollama installed there. Pick a model and type.",
  },
  {
    question: "Who makes Quock?",
    answer: `Quock is an independent, open-source app by ${SITE.author}. It runs local models on your device and connects to Ollama Cloud with your own ollama.com account. ${SITE.disclaimer}`,
  },
  {
    question: "What do I need to use it?",
    answer: `${SITE.devices} are all supported, on ${SITE.requirements}. Local models need some free storage and no account; cloud models need an ollama.com account. Ollama sets the usage limits and any paid plan on ollama.com.`,
  },
  {
    question: "What changes on iPad and iPhone Duo?",
    answer:
      "The layout follows the screen. On iPad, your chats sit in a sidebar beside the conversation in landscape, the window can be resized, and a hardware keyboard has shortcuts to start a chat, search your chats and stop a reply. On iPhone Duo, Quock fits the outer screen and the inner one, and keeps its controls clear of the fold when it is half open, like a book or on a table.",
  },
  {
    question: "What is the Mac app like?",
    answer:
      "It is a real Mac app with its own design, not the iPad one in a window. Your chats sit in a sidebar, every command is in the menu bar, most have a keyboard shortcut, and settings open in their own window. Models have a table where you can sort, download and delete them, and files and images can be dropped into a chat.",
  },
  {
    question: "Do I need Ollama on my Mac?",
    answer:
      `Only for the models you run on the Mac. Quock lists, runs, downloads and deletes them through the Ollama installed there, so nothing is installed or run twice. Ollama is a separate app that you install yourself, version ${SITE.minimumOllama} or later. Without it, Quock can connect to Ollama Cloud with its own sign-in, or use Apple Intelligence where your Mac has it.`,
  },
  {
    question: "Is it the same account on the Mac?",
    answer:
      "On a Mac with Ollama, Quock uses the account signed in to Ollama, and signing in or out in Quock does the same for the Ollama app. Use the ollama.com account you have on your iPhone or iPad and you get the same cloud models and limits. Chats do not sync: each device keeps its own.",
  },
  {
    question: "How much does Quock cost?",
    answer: `Quock is ${SITE.priceLabel.toLowerCase()} on the App Store and shows no ads. Local models are free to download and use. Your Ollama Cloud plan and its limits are managed by Ollama on ollama.com.`,
  },
  {
    question: "Which models can I use?",
    answer:
      "On an iPhone or iPad: small models from Qwen, Gemma, LFM, Nemotron and Bonsai, plus Apple Intelligence where the device supports it. The larger sizes need more memory, and the picker says which ones yours can run. On a Mac: the chat models already in Ollama, any other you download through it, and Apple Intelligence where the Mac has it. On Ollama Cloud: every model in the catalogue, including families such as Gemma, GPT-OSS, DeepSeek, Kimi, GLM, Mistral and MiniMax.",
  },
  {
    question: "Can I use Quock offline, without an account?",
    isPrivacy: true,
    answer:
      "Yes. Choose Use On-Device Only at the start (Use This Mac Only on a Mac with Ollama or Apple Intelligence), download a model once, and chat with no connection. The conversation is not sent anywhere while it stays on a local model. Web search and cloud models need a connection and an ollama.com account. On a Mac, a local model can search the web too: that is off until you turn it on, and then the words of the search go to Ollama's servers.",
  },
  {
    question: "Where are my conversations stored?",
    isPrivacy: true,
    answer:
      "On your device, in a local database. There is no Quock server. With a local model, nothing you write is sent, unless you turn on web search on a Mac. When you send a message to a cloud model, it goes to Ollama Cloud over HTTPS with the earlier turns of that chat and, while memory is on, the few facts Quock remembers about you. On a Mac with Ollama, it gets there through the Ollama on that Mac.",
  },
  {
    question: "Does Quock track me?",
    isPrivacy: true,
    answer:
      "No. There are no analytics, no advertising identifiers, no crash reporters and no profiling for ads or analytics. This website does not use cookies or trackers either.",
  },
  {
    question: "How does sign-in work?",
    isPrivacy: true,
    answer:
      "Sign-in is only for cloud models. Quock creates a cryptographic key pair on your device and you approve it once on ollama.com. Every request is signed with that key, so there is no password stored in the app, and the secret never leaves the Keychain. On a Mac with Ollama, you sign in to Ollama instead, and Quock uses that account.",
  },
  {
    question: "Can I ask about a PDF or a photo?",
    answer:
      "Yes. Attach a photo, a screenshot or a PDF. Quock reads a document's text layer, or runs text recognition on your device when there is none, and keeps the pages in view as the conversation continues. Images need a vision-capable model.",
  },
  {
    question: "What does memory do?",
    isPrivacy: true,
    answer:
      "Quock can remember a few lasting facts you share, such as your name or how you like answers, so new chats start warm. You choose whether it is on when you start. The facts are stored on your device and travel to Ollama Cloud with your messages to cloud models while memory is on. In Settings you can see, edit or forget each fact, or turn memory off. Delete All Data removes every one.",
  },
  {
    question: "What happens if I leave the app mid-answer?",
    answer:
      "A cloud answer keeps streaming for a while in the background, and Quock can notify you when it is ready. A local one pauses when you leave. On a Mac, both carry on while Quock is open. If an answer is cut short, you can continue the same answer instead of asking again.",
  },
  {
    question: "Is there an Android version?",
    answer:
      "Quock is built for both platforms and the Android version is coming to Google Play. Today it is available on iPhone, iPad and Mac.",
  },
  {
    question: "Is Quock open source?",
    answer:
      "Yes. The full source is on GitHub under the MIT licence. Bug reports, ideas and pull requests are welcome there.",
  },
];

export const FAQ_MORE = {
  title: "Have more questions?",
  body: "Ask on GitHub, where bug reports and ideas are welcome.",
  linkLabel: "Open an issue",
} as const;
