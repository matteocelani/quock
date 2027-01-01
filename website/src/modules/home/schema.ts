import { LATEST_RELEASE } from "@/modules/changelog/content";
import { APP_FEATURES } from "@/modules/home/content";
import { SEO_KEYWORDS } from "@/modules/site/content";
import { screenSrc, type ScreenName } from "@/modules/home/screens";
import { AUTHOR_JSON_LD, SHARE_IMAGE } from "@/lib/metadata";
import { PATHS, SITE } from "@/lib/site";
import { absoluteUrl } from "@/lib/utils";

const SCHEMA_SCREENS: readonly ScreenName[] = ["chat", "local", "cloud", "search", "files", "chats"];

// The facts search engines and assistants quote about the app. No aggregateRating until the App Store lookup API
// shows real ratings, so Google gives no app rich result yet; the facts still reach search and assistants.
export const APP_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE.name,
  description: SITE.description,
  operatingSystem: `iOS ${SITE.minimumIos} or later, iPadOS ${SITE.minimumIos} or later, macOS ${SITE.minimumMacos} or later`,
  availableOnDevice: SITE.devices,
  // Google's app types have no Productivity; Utilities is the closest it accepts.
  applicationCategory: "UtilitiesApplication",
  softwareVersion: LATEST_RELEASE.version,
  datePublished: SITE.releaseDate,
  dateModified: LATEST_RELEASE.date,
  contentRating: SITE.ageRating,
  inLanguage: "en",
  url: absoluteUrl(PATHS.home),
  downloadUrl: SITE.appStoreUrl,
  installUrl: SITE.appStoreUrl,
  image: absoluteUrl(SHARE_IMAGE.url),
  screenshot: SCHEMA_SCREENS.map((screen) => absoluteUrl(screenSrc(screen))),
  offers: { "@type": "Offer", price: String(SITE.price), priceCurrency: SITE.priceCurrency },
  author: AUTHOR_JSON_LD,
  license: SITE.licenseUrl,
  isAccessibleForFree: SITE.price === 0,
  sameAs: [SITE.appStoreUrl, SITE.githubUrl],
  keywords: SEO_KEYWORDS.join(", "),
  featureList: APP_FEATURES,
};
