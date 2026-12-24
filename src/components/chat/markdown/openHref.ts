import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";
import { linkFailedToast } from "@/lib/hooks/systemToasts";
import type { ToastOptions } from "@/lib/stores/toast.store";

// A tap on a link opens the page in the in-app browser, as the design says; anything else goes to the system.
export function openHref(href: string, toast: (options: ToastOptions) => void): void {
  const isWeb = /^https?:\/\//i.test(href);
  const opened = isWeb ? WebBrowser.openBrowserAsync(href) : Linking.openURL(href);
  Promise.resolve(opened).catch((error: unknown) => {
    console.warn("openHref: failed to open link", href, error);
    toast(linkFailedToast(href));
  });
}
