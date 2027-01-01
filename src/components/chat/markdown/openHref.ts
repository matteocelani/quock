import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";
import { linkFailedToast } from "@/lib/hooks/systemToasts";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import type { ToastOptions } from "@/lib/stores/toast.store";

// A tap on a link opens the page in the in-app browser, as the design says; on the Mac it goes to the person's own
// browser, and anything else to the system.
export function openHref(href: string, toast: (options: ToastOptions) => void): void {
  const isInApp = !IS_MAC_BUILD && /^https?:\/\//i.test(href);
  const opened = isInApp ? WebBrowser.openBrowserAsync(href) : Linking.openURL(href);
  Promise.resolve(opened).catch((error: unknown) => {
    console.warn("openHref: failed to open link", href, error);
    toast(linkFailedToast(href));
  });
}
