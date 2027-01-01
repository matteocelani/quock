// Store facts come from the App Store lookup API, the minimum iOS from app.json, the minimum macOS from the Mac
// target, the minimum Ollama from the app's src/lib/ollama/constants.ts. The version and its date live in
// modules/changelog, whose newest entry is the current release.
const PRODUCTION_URL = "https://www.quock.app";
const GITHUB = "https://github.com/matteocelani/quock";
// Policy changes land on develop before a release reaches main, so the legal docs are read from there.
const DOCS = `${GITHUB}/blob/develop/docs`;
// Said in full once per page; after that the copy says "your device".
const DEVICES = "iPhone, iPhone Duo, iPad and Mac";
const MINIMUM_IOS = "17";
const MINIMUM_MACOS = "15";
const MINIMUM_OLLAMA = "0.34.3";

export const SITE = {
  name: "Quock",
  // "Independent" and "for" say Quock is an app for the service, never the service itself.
  title: "Quock — Private local AI, and an app for Ollama Cloud",
  description: `An independent, open-source app for local AI and Ollama Cloud on ${DEVICES}. Chat offline with no account, or pick any cloud model. Free.`,
  devices: DEVICES,
  // The systems in a sentence; the caption under the download button has its own short form.
  requirements: `iOS or iPadOS ${MINIMUM_IOS} or later, or macOS ${MINIMUM_MACOS} or later`,
  // Fixed, not Vercel's production host, which can be the vercel.app alias. Previews and local builds stay noindex.
  url:
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_ENV === "production" ? PRODUCTION_URL : "http://localhost:3000"),
  appStoreUrl: "https://apps.apple.com/app/quock/id6785608333",
  appStoreId: "6785608333",
  githubUrl: GITHUB,
  releasesUrl: `${GITHUB}/releases`,
  licenseUrl: `${GITHUB}/blob/develop/LICENSE`,
  issuesUrl: `${GITHUB}/issues`,
  privacyUrl: `${DOCS}/PRIVACY.md`,
  termsUrl: `${DOCS}/TERMS.md`,
  ollamaPrivacyUrl: "https://ollama.com/privacy",
  author: "Matteo Celani",
  authorUrl: "https://github.com/matteocelani",
  authorXUrl: "https://x.com/0xMashu",
  releaseDate: "2026-07-23",
  price: 0,
  priceLabel: "Free",
  priceCurrency: "USD",
  category: "Productivity",
  minimumIos: MINIMUM_IOS,
  minimumMacos: MINIMUM_MACOS,
  minimumOllama: MINIMUM_OLLAMA,
  ageRating: "12+",
  disclaimer: "Quock is not affiliated with, endorsed by, or sponsored by Ollama, Inc.",
} as const;

// Every internal path, with the trailing slash the static export serves.
export const PATHS = {
  home: "/",
  guide: "/ollama-cloud-on-iphone/",
  faq: "/faq/",
  changelog: "/changelog/",
  privacy: "/privacy/",
} as const;

// The short name of each page for lists that name pages: nav, footer, llms.txt, and the inner pages' titles
// (the guide keeps its longer GUIDE_TITLE and GUIDE_HEADLINE).
export const PAGE_LABELS = {
  home: "Home",
  guide: "Guide",
  faq: "FAQs",
  changelog: "Changelog",
  privacy: "Privacy",
} as const;

// Links that leave the site, labelled the same in the footer and llms.txt.
export const LINK_LABELS = { terms: "Terms", source: "Source code", policy: "Privacy policy" } as const;

// Browser-chrome colours mirror the --background tokens in globals.css; next.config.ts checks they match.
export const THEME_COLOR = { light: "#f7fbff", dark: "#1d1d1f" } as const;

// A build without a real domain must never be indexed, or its localhost canonicals would stick.
export const IS_INDEXABLE = !SITE.url.startsWith("http://localhost");
