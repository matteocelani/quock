// The account of the Mac's Ollama: who it is, signing in through the browser, signing out. Quock never changes account
// by itself: one it did not expect is kept aside until the person accepts it.

import { Linking } from "react-native";
import type { User } from "@/gotypes";
import { OLLAMA_ROUTES } from "@/lib/api/config";
import { AuthRequiredError, OllamaError } from "@/lib/api/errors";
import { forgetRequests } from "@/lib/native/systemCache";
import { ollamaClient } from "@/lib/ollama/client";
import { checkOllama } from "@/lib/ollama/connection";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { parseCurrentUser } from "@/modules/auth/api/auth";
import { OLLAMA_SIGN_IN_POLL_MS } from "@/modules/auth/constants";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

export type OllamaAccountAnswer =
  | { kind: "signedIn"; user: User }
  | { kind: "signedOut"; signinUrl: string | null }
  | { kind: "unavailable" };

// Ollama's own app opens the link only on this site, and so does Quock: the answer comes from a local port.
const SIGN_IN_PAGE = /^https:\/\/ollama\.com\//;

export async function askOllamaAccount(): Promise<OllamaAccountAnswer> {
  try {
    const user = parseCurrentUser(await ollamaClient().json(OLLAMA_ROUTES.me, { method: "POST" }));
    return user === null ? { kind: "signedOut", signinUrl: null } : { kind: "signedIn", user };
  } catch (err) {
    if (!(err instanceof AuthRequiredError)) return { kind: "unavailable" };
    const url = err.signinUrl;
    return { kind: "signedOut", signinUrl: url !== undefined && SIGN_IN_PAGE.test(url) ? url : null };
  }
}

// True once the person asked for the next account themselves, by signing in from Quock or by choosing Ollama.
let isNextAccountExpected = false;
// Moves at every question and every answer taken, so an answer that was overtaken changes nothing.
let lastAsked = 0;

function applyAnswer(answer: OllamaAccountAnswer): void {
  lastAsked += 1;
  const store = useOllamaStore.getState();
  const prefs = useOllamaPrefsStore.getState();
  if (answer.kind === "unavailable") {
    // Another account still waits for the person's answer: no news must not open the cloud to it.
    const isUndecided = store.accountStatus === "differs";
    store.setAccount(isUndecided ? "differs" : "unavailable", store.user, store.otherUser);
  } else if (answer.kind === "signedOut") store.setAccount("signedOut");
  else if (isNextAccountExpected || prefs.lastAccountId === null || prefs.lastAccountId === answer.user.id) {
    isNextAccountExpected = false;
    prefs.setLastAccountId(answer.user.id);
    store.setAccount("signedIn", answer.user);
  } else store.setAccount("differs", null, answer.user);
}

export async function refreshOllamaAccount(): Promise<OllamaAccountAnswer> {
  const { address } = useOllamaPrefsStore.getState();
  const mine = ++lastAsked;
  const answer = await askOllamaAccount();
  // An answer from an address left behind says nothing about the new one.
  if (mine === lastAsked && useOllamaPrefsStore.getState().address === address) applyAnswer(answer);
  return answer;
}

// The chats on screen become those of the account Ollama now holds.
export function acceptOllamaAccount(): void {
  const { otherUser, setAccount } = useOllamaStore.getState();
  if (otherUser === null) return;
  useOllamaPrefsStore.getState().setLastAccountId(otherUser.id);
  setAccount("signedIn", otherUser);
}

// The answer to "Use the Ollama on this Mac?", and the same choice in Settings. Its account comes with it.
export function chooseOllama(): void {
  isNextAccountExpected = true;
  const prefs = useOllamaPrefsStore.getState();
  prefs.setHasOfferedOllama();
  prefs.setCloudBackend("ollama");
  useOllamaStore.getState().requestAccountCheck();
}

// Quock's own sign-in to Ollama Cloud, once it is made. Models on this Mac stay with Ollama.
export function chooseDirectCloud(): void {
  cancelOllamaSignIn();
  const prefs = useOllamaPrefsStore.getState();
  const { phase, isAppInstalled } = useOllamaStore.getState();
  const isOllamaGone = phase !== "running" && isAppInstalled === false;
  // Its switch is let go only when the person said so, and is read again if an Ollama answers.
  if (isOllamaGone && useOllamaSignInStore.getState().isTurningCloudOn) prefs.setCloudOff(false);
  prefs.setCloudBackend("direct");
}

export async function signOutOfOllama(): Promise<void> {
  cancelOllamaSignIn();
  await ollamaClient().fetch(OLLAMA_ROUTES.signout, { method: "POST" });
  try {
    // Builds that let the system store answers left the account in its cache.
    forgetRequests();
  } catch (err) {
    console.warn("signOutOfOllama: the system's cache could not be emptied:", err);
  }
  applyAnswer({ kind: "signedOut", signinUrl: null });
}

// Moves at every start and cancel, so a wait that was given up cannot report.
let attempt = 0;
// Ends the pause between two looks, or the look itself, so a cancel is answered at once.
let endPause: (() => void) | null = null;

function openSignInPage(url: string): Promise<void> {
  return Linking.openURL(url).then(() => undefined);
}

// `ask` gives what to do with the account once there is one, null until then.
async function waitForAccount(mine: number, ask: () => Promise<(() => void) | null>): Promise<boolean> {
  while (mine === attempt) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, OLLAMA_SIGN_IN_POLL_MS);
      endPause = (): void => {
        clearTimeout(timer);
        resolve();
      };
    });
    if (mine !== attempt) return false;
    // A slow answer is not waited for either: until it came, a new sign-in would have been taken for this one.
    const gaveUp = new Promise<null>((resolve) => {
      endPause = (): void => resolve(null);
    });
    const take = await Promise.race([ask(), gaveUp]);
    if (mine !== attempt) return false;
    if (take === null) continue;
    take();
    useOllamaSignInStore.getState().setPhase("idle");
    return true;
  }
  return false;
}

// Quock's own sign-in to Ollama Cloud, with the same page in the browser and the same wait. False when cancelled.
export async function signInToCloud(url: string, isSignedIn: () => Promise<boolean>): Promise<boolean> {
  const mine = ++attempt;
  const { setPhase } = useOllamaSignInStore.getState();
  setPhase("opening");
  try {
    await openSignInPage(url);
  } catch (err) {
    if (mine === attempt) setPhase("failed");
    throw err;
  }
  if (mine !== attempt) return false;
  setPhase("waiting", url);
  return waitForAccount(mine, async () => ((await isSignedIn()) ? (): void => undefined : null));
}

// Opens ollama.com in the browser and waits, with no time limit, until Ollama holds an account. False when cancelled.
export async function signInToOllama(): Promise<boolean> {
  const mine = ++attempt;
  const { setPhase, askAboutAccount } = useOllamaSignInStore.getState();
  setPhase("opening");
  const answer = await askOllamaAccount();
  if (mine !== attempt) return false;
  if (answer.kind === "signedIn") {
    applyAnswer(answer);
    setPhase("idle");
    if (useOllamaStore.getState().accountStatus === "signedIn") return true;
    // An account Ollama already held is not one the person just signed in with.
    askAboutAccount();
    return false;
  }
  isNextAccountExpected = true;
  try {
    if (answer.kind === "unavailable" || answer.signinUrl === null) throw new OllamaError("accountUnavailable");
    await openSignInPage(answer.signinUrl);
  } catch (err) {
    isNextAccountExpected = false;
    if (mine === attempt) setPhase("failed");
    void checkOllama();
    throw err;
  }
  if (mine !== attempt) return false;
  setPhase("waiting", answer.signinUrl);
  return waitForAccount(mine, async () => {
    const next = await askOllamaAccount();
    return next.kind === "signedIn" ? (): void => applyAnswer(next) : null;
  });
}

export async function reopenOllamaSignIn(): Promise<void> {
  const { signinUrl } = useOllamaSignInStore.getState();
  if (signinUrl !== null) await openSignInPage(signinUrl);
}

export function cancelOllamaSignIn(): void {
  attempt += 1;
  endPause?.();
  isNextAccountExpected = false;
  useOllamaSignInStore.getState().setPhase("idle");
}
