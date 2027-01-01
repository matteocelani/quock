// What the window asks about accounts, mounted once over the chats: the consent asked again, a sign-in that goes on in
// the browser, whether to use an Ollama that appeared later, and whether to follow Ollama to another account.

import React from "react";
import { MacConsentSheet } from "@/components/mac/onboarding/MacConsentSheet";
import { MacSignInSheet } from "@/components/mac/onboarding/MacSignInSheet";
import { macAlert } from "@/lib/mac/macAlert";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaAccount, useOllamaOffer } from "@/modules/auth/hooks/useOllamaAccount";
import { acceptOllamaAccount } from "@/modules/auth/lib/ollamaAccount";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

// Also for the notice of a chat that waits for this answer, after a "Not Now".
export function askAboutOtherAccount(): void {
  const { otherUser } = useOllamaStore.getState();
  if (otherUser === null) return;
  macAlert(
    `Use ${otherUser.email || otherUser.name || "another account"} in Quock?`,
    "Ollama on this Mac is signed in to a different account. The list will show that account's chats. The ones you see now stay on this Mac.",
    [
      { text: "Not Now", style: "cancel" },
      { text: "Switch Account", isPreferred: true, onPress: acceptOllamaAccount },
    ],
  );
}

// An alert with no window to sit in is never seen, so the question waits for one.
const useHasWindow = (): boolean => useMacWindowStore((s) => s.openWindows.length > 0);

// design: 60-ollama.mac.html#Mac · Ollama · alerts
function useOfferQuestion(): void {
  const { isOffered, accept, decline } = useOllamaOffer();
  // An Ollama that stops and returns while the alert is up must not open a second one.
  const hasAskedRef = React.useRef<boolean>(false);
  const hasWindow = useHasWindow();
  React.useEffect(() => {
    if (!isOffered || !hasWindow || hasAskedRef.current) return;
    hasAskedRef.current = true;
    macAlert("Use the Ollama on this Mac?", "You'll get its models, and cloud models will use its account.", [
      { text: "Not Now", style: "cancel", onPress: decline },
      { text: "Use Ollama", isPreferred: true, onPress: accept },
    ]);
  }, [isOffered, hasWindow, accept, decline]);
}

// Once for each account Ollama turns up with, and again when the person wants to sign in: nothing changes until they say so.
export function useOtherAccountQuestion(): void {
  const { status, otherUser } = useOllamaAccount();
  const otherId = status === "differs" ? (otherUser?.id ?? null) : null;
  const askedRef = React.useRef<string | null>(null);
  const wanted = useOllamaSignInStore((s) => s.accountQuestions);
  const hasWindow = useHasWindow();
  React.useEffect(() => {
    const question = `${otherId} ${wanted}`;
    if (otherId === null || !hasWindow || askedRef.current === question) return;
    askedRef.current = question;
    askAboutOtherAccount();
  }, [otherId, wanted, hasWindow]);
}

export function MacAccountQuestions(): React.ReactElement {
  useOfferQuestion();
  useOtherAccountQuestion();
  return (
    <>
      <MacConsentSheet />
      <MacSignInSheet />
    </>
  );
}
