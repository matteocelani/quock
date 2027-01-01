// Logic of the About page: the community actions, the legal and support links (toast on failure) and the version label.

import * as Application from "expo-application";
import * as WebBrowser from "expo-web-browser";
import { useCallback } from "react";
import { Linking } from "react-native";
import { LEGAL_URLS, QUOCK_REPO_URL } from "@/lib/api/config";
import { isMac } from "@/lib/device/idiom";
import { useToast } from "@/lib/hooks/useToast";
import { linkFailedToast, linkShareFailedToast } from "@/lib/hooks/systemToasts";
import { shareItems } from "@/lib/mac/shareItems";

// Quock's own public surfaces for the About page: the store listing (share and review) and the source repository.
const QUOCK_LINKS = {
  appStore: "https://apps.apple.com/app/quock/id6785608333",
  appStoreReview: "itms-apps://apps.apple.com/app/id6785608333?action=write-review",
  repo: QUOCK_REPO_URL,
} as const;

export interface UseAboutResult {
  openPrivacy: () => void;
  openTerms: () => void;
  openSupport: () => void;
  openRepo: () => void;
  rate: () => void;
  share: () => void;
  versionLabel: string;
}

export function useAbout(): UseAboutResult {
  const toast = useToast();
  const openExternal = useCallback(
    (url: string, label: string): void => {
      // On the Mac a page opens in the person's own browser, which needs no window of ours.
      const opened: Promise<unknown> = isMac() ? Linking.openURL(url) : WebBrowser.openBrowserAsync(url);
      opened.catch((err: unknown) => {
        console.warn(`useAbout: failed to open ${label}`, err);
        toast(linkFailedToast(url));
      });
    },
    [toast],
  );
  const openPrivacy = useCallback((): void => {
    openExternal(LEGAL_URLS.privacy, "privacy");
  }, [openExternal]);
  const openTerms = useCallback((): void => {
    openExternal(LEGAL_URLS.terms, "terms");
  }, [openExternal]);
  const openSupport = useCallback((): void => {
    openExternal(LEGAL_URLS.support, "support");
  }, [openExternal]);
  const openRepo = useCallback((): void => {
    openExternal(QUOCK_LINKS.repo, "repository");
  }, [openExternal]);
  // The store's own review page, so the rating lands on the listing without an in-app prompt quota.
  const rate = useCallback((): void => {
    Linking.openURL(QUOCK_LINKS.appStoreReview).catch((err: unknown) => {
      console.warn("useAbout: failed to open the review page", err);
      toast(linkFailedToast(QUOCK_LINKS.appStoreReview));
    });
  }, [toast]);
  const share = useCallback((): void => {
    const run = (): void => {
      shareItems({ message: QUOCK_LINKS.appStore }).catch((err: unknown) => {
        console.warn("useAbout: share failed", err);
        toast(linkShareFailedToast(run));
      });
    };
    run();
  }, [toast]);
  const versionLabel = `${Application.nativeApplicationVersion ?? "?"} (${Application.nativeBuildVersion ?? "?"})`;
  return { openPrivacy, openTerms, openSupport, openRepo, rate, share, versionLabel };
}
