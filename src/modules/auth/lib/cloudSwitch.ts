// The cloud switch of an Ollama that was removed, or that came from a command line and is not running. Nobody is locked
// out by it, and nothing goes around it in silence: the person is asked, in the same words wherever the cloud is wanted.

import { macAlert } from "@/lib/mac/macAlert";
import { isSwitchUnanswered } from "@/lib/ollama/cloudAccess";
import { type AppWindow, useMacWindowStore } from "@/lib/stores/macWindow.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

// `window` may have been asked for only now.
function askToTurnCloudOn(window?: AppWindow): Promise<boolean> {
  return new Promise((resolve) => {
    macAlert(
      "Turn Cloud On in Quock?",
      "Cloud was turned off in Ollama on this Mac. Ollama isn't answering, so Quock can't ask it again.",
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: "Turn On Cloud", isPreferred: true, onPress: () => resolve(true) },
      ],
      // Closing the window is not a yes.
      () => resolve(false),
      window === undefined ? undefined : { window, isOpening: true },
    );
  });
}

// For someone signed in already: only the switch is let go. It is read again once an Ollama answers.
export async function turnCloudOn(window?: AppWindow): Promise<void> {
  // Asked again after the answer, as Ollama may have come back while the alert was open.
  if ((await askToTurnCloudOn(window)) && isSwitchUnanswered()) useOllamaPrefsStore.getState().setCloudOff(false);
}

// Quock's own sign-in, asked about first where that switch is in its way. The switch goes only once it has an account.
export async function signInPastSwitch(signIn: () => Promise<boolean>): Promise<boolean> {
  const { isDirect, setTurningCloudOn } = useOllamaSignInStore.getState();
  const isAroundOllama = isDirect || useOllamaPrefsStore.getState().cloudBackend !== "ollama";
  if (!isAroundOllama || !isSwitchUnanswered()) return signIn();
  // In the window whose sheets go on with it.
  if (!(await askToTurnCloudOn(useMacWindowStore.getState().askedIn))) return false;
  setTurningCloudOn(true);
  try {
    return await signIn();
  } finally {
    setTurningCloudOn(false);
  }
}
