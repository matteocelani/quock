// Logic of the About page: the community actions, the legal and support links (toast on failure) and the version label.

import * as Application from "expo-application";
import * as WebBrowser from "expo-web-browser";
import { useCallback } from "react";
import { Linking, Share } from "react-native";
import { LEGAL_URLS } from "@/lib/api/config";
import { useToast } from "@/lib/hooks/useToast";
import { linkFailedToast } from "@/lib/hooks/systemToasts";
import { QUOCK_LINKS } from "@/modules/settings/constants";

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
      WebBrowser.openBrowserAsync(url).catch((err: unknown) => {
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
    Share.share({ message: QUOCK_LINKS.appStore }).catch((err: unknown) => {
      console.warn("useAbout: share failed", err);
    });
  }, []);
  const versionLabel = `${Application.nativeApplicationVersion ?? "?"} (${Application.nativeBuildVersion ?? "?"})`;
  return { openPrivacy, openTerms, openSupport, openRepo, rate, share, versionLabel };
}
