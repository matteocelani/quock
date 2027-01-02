// Auth state slice: the device's Ed25519 keypair is the durable identity (kept in SecureStore by `@/lib/crypto/keypair`), so this provider only tracks the resolved `User` and a checking/authenticated/unauthenticated status machine. The connect-URL handshake lives in `useSignIn` to keep this provider passive.

import { useQueryClient } from "@tanstack/react-query";
import * as SecureStore from "expo-secure-store";
import React from "react";
import { User } from "@/gotypes";
import { fetchCurrentUser, prepareSignOut } from "@/modules/auth/api/auth";
import { isSameAccount, readKnownAccount, writeKnownAccount } from "@/modules/auth/lib/knownAccount";
import { OllamaError } from "@/lib/api/errors";
import { KEYPAIR_SEED_STORE_KEY } from "@/lib/constants/magic-numbers";
import { eraseKeypairSeed } from "@/lib/crypto/keypair";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { forgetRequests } from "@/lib/native/systemCache";
import { useToast } from "@/lib/hooks/useToast";
import { sessionExpiredToast } from "@/lib/hooks/toastCatalog";
import { useApi } from "@/lib/contexts/ApiContext";
import { isMac } from "@/lib/device/idiom";
import { checkOllama } from "@/lib/ollama/connection";
import { scrubRemovedPreferences } from "@/lib/stores/mmkv-storage";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useOllamaSession } from "@/modules/auth/hooks/useOllamaSession";
import { refreshOllamaAccount, signOutOfOllama } from "@/modules/auth/lib/ollamaAccount";

export type AuthStatus = "checking" | "authenticated" | "unauthenticated";
export interface ProbeResult {
  isSignedIn: boolean;
  // Set when the probe could not answer at all (offline, a server error); a plain "not signed in" is not a failure.
  failure: Error | null;
}
export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  // Whose chats are on screen. On the Mac the last account stays when nobody is signed in, so no chat disappears.
  accountId: string | undefined;
  // Re-runs the `/api/me` probe; useful after the connect-URL browser closes.
  refresh: () => Promise<ProbeResult>;
  signOut: () => Promise<void>;
  // Ends and erases the sign-in Quock itself holds, whoever the account on screen belongs to.
  eraseOwnSignIn: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(
  undefined,
);
async function probeOllama(): Promise<ProbeResult> {
  const answer = await refreshOllamaAccount();
  const failure = answer.kind === "unavailable" ? new OllamaError("accountUnavailable") : null;
  return { isSignedIn: answer.kind === "signedIn", failure };
}

export interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({
  children,
}: AuthProviderProps): React.ReactElement {
  const { client, setOnAuthExpired, resetKeypairCache } = useApi();
  const showToast = useToast();
  const queryClient = useQueryClient();
  // The last account opens the app at once; the probe below confirms it, and only the server's no signs it out.
  const [user, setUserState] = React.useState<User | null>(readKnownAccount);
  const [status, setStatus] = React.useState<AuthStatus>(user === null ? "checking" : "authenticated");
  const userRef = React.useRef<User | null>(user);
  // Moves at every sign-out and at a change to the Mac's Ollama, so a check already on its way cannot bring the account back.
  const signOutsRef = React.useRef<number>(0);
  const setUser = React.useCallback((next: User | null): void => {
    // The same answer keeps the same object, so confirming the account at launch redraws nothing.
    if (isSameAccount(next, userRef.current)) return;
    userRef.current = next;
    writeKnownAccount(next);
    setUserState(next);
  }, []);
  // The signed `/api/me` probe has the last word on auth state; the stored account only opens the app before it answers.
  const probeUser = React.useCallback(async (): Promise<ProbeResult> => {
    if (userRef.current === null) setStatus("checking");
    const signOuts = signOutsRef.current;
    try {
      const fetched = await fetchCurrentUser(client);
      if (signOuts !== signOutsRef.current) return { isSignedIn: false, failure: null };
      if (fetched !== null) {
        // Info, not warn: the happy path at every launch must not raise LogBox over the composer.
        if (__DEV__)
          console.info(
            `[AUTH] probeUser: /api/me returned user id=${fetched.id} → authenticated`,
          );
        client.setSignedOut(false);
        setUser(fetched);
        setStatus("authenticated");
        // Asked or not, an account of Quock's own is in use from now on, and an Ollama found later must not replace it.
        if (isMac()) useOllamaPrefsStore.getState().setCloudBackend("direct");
        return { isSignedIn: true, failure: null };
      }
      if (__DEV__)
        console.warn(
          "[AUTH] probeUser: /api/me returned null (401) → unauthenticated",
        );
      client.setSignedOut(true);
      setUser(null);
      setStatus("unauthenticated");
      return { isSignedIn: false, failure: null };
    } catch (err) {
      if (__DEV__)
        console.warn(
          `[AUTH] probeUser: threw ${err instanceof Error ? err.constructor.name : "Unknown"}: ${err instanceof Error ? err.message : String(err)}`,
        );
      console.warn("AuthContext probeUser failed:", err);
      if (signOuts !== signOutsRef.current) return { isSignedIn: false, failure: null };
      const failure = err instanceof Error ? err : new Error(String(err), { cause: err });
      // No answer is not a no: offline or a server fault leaves a known account signed in.
      if (userRef.current !== null) return { isSignedIn: true, failure };
      client.setSignedOut(true);
      setStatus("unauthenticated");
      return { isSignedIn: false, failure };
    }
  }, [client, setUser]);
  // Read at the call: a sign-in may have just changed who holds the account.
  const refresh = React.useCallback(
    (): Promise<ProbeResult> =>
      isMac() && useOllamaPrefsStore.getState().cloudBackend === "ollama" ? probeOllama() : probeUser(),
    [probeUser],
  );
  const session = useOllamaSession();
  const isOllama = session !== null;
  // Bootstrap on mount — the keypair already exists (or will be created on first signed request), and `/api/me` tells us whether the server has bound it to a user yet.
  React.useEffect(() => {
    let isCancelled = false;
    (async () => {
      // On the Mac an Ollama that answers signs the requests itself, so Quock's own key is asked only without one.
      if (isMac()) await checkOllama();
      if (isOllama || (isMac() && useOllamaPrefsStore.getState().cloudBackend === "ollama")) return;
      await probeUser();
      if (isCancelled) {
        // Guard against the cleanup race; we just don't double-update state.
      }
    })();
    return () => {
      isCancelled = true;
    };
  }, [isOllama, probeUser]);
  // While Ollama answers, nothing may leave through Quock's own sign-in, not even a request begun before the change.
  React.useEffect(() => {
    if (!isOllama) return;
    // A check of Quock's own account still on its way would otherwise take the choice of Ollama back.
    signOutsRef.current += 1;
    client.setSignedOut(true);
  }, [client, isOllama]);
  // True while the keychain holds Quock's own key. One that cannot be read may still be there.
  const hasOwnKey = React.useCallback(async (): Promise<boolean> => {
    try {
      return (await SecureStore.getItemAsync(KEYPAIR_SEED_STORE_KEY)) !== null;
    } catch (err) {
      console.warn("AuthContext: could not look for the stored key", err);
      return true;
    }
  }, []);
  // Drop the in-memory keypair cache on sign-out; without it the ApiClient keeps signing with the wiped key and the next sign-in re-auths the same account (only a full restart cleared it).
  const eraseOwnSignIn = React.useCallback(async (): Promise<void> => {
    signOutsRef.current += 1;
    client.setSignedOut(true);
    const wasSignedIn = readKnownAccount() !== null;
    // With neither an account nor a key there is no session to end, and asking would make a new key. With cloud off in
    // Ollama nothing may reach ollama.com, this included: without its key the session is of no use to anyone.
    const isClosed = isMac() && useOllamaPrefsStore.getState().isCloudOff;
    const hasSession = !isClosed && (wasSignedIn || (await hasOwnKey()));
    const tellServer = !hasSession ? null : await prepareSignOut(client).catch((err: unknown) => {
      console.warn("AuthContext signOut: the request could not be signed:", err);
      return null;
    });
    try {
      await eraseKeypairSeed();
    } catch (err) {
      // Still signed in, here and at the next launch, so the person has to hear it and can try again.
      client.setSignedOut(isOllama || userRef.current === null);
      throw new Error("AuthContext signOut: the device key could not be erased", { cause: err });
    }
    // Before the network: an app closed while it waits must not open as this account on the stored record alone.
    writeKnownAccount(null);
    try {
      // The name and the mail address stay in the preferences file until this.
      scrubRemovedPreferences();
    } catch (err) {
      console.warn("AuthContext signOut: the preferences file could not be scrubbed:", err);
    }
    try {
      // Builds that let the system store answers left the account in its cache.
      forgetRequests();
    } catch (err) {
      console.warn("AuthContext signOut: the system's cache could not be emptied:", err);
    }
    resetKeypairCache();
    try {
      await tellServer?.();
    } catch (err) {
      // Server call is best-effort so an offline user still lands on the login screen.
      console.warn("AuthContext signOut: server signout failed:", err);
    }
    setUser(null);
    setStatus("unauthenticated");
  }, [client, hasOwnKey, isOllama, resetKeypairCache, setUser]);
  const signOut = React.useCallback(async (): Promise<void> => {
    await eraseOwnSignIn();
    // An Ollama that answers is who signs in from here on. Without one the choice is open again.
    const isOllamaHere = useOllamaStore.getState().phase === "running";
    if (isMac()) useOllamaPrefsStore.getState().setCloudBackend(isOllamaHere ? "ollama" : null);
    queryClient.removeQueries({ queryKey: queryKeys.user() });
  }, [eraseOwnSignIn, queryClient]);
  // Local-only sign-out for the 401 bridge: the server already rejected the device key, so no revoke call.
  const clearLocalAuth = React.useCallback((): void => {
    client.setSignedOut(true);
    setUser(null);
    setStatus("unauthenticated");
    queryClient.removeQueries({ queryKey: queryKeys.user() });
  }, [client, queryClient, setUser]);
  // Bridge ApiClient's 401 callback into local sign-out plus a user-facing toast.
  React.useEffect(() => {
    const handler = (_signinUrl?: string): void => {
      // A sign-out drops the record first, so an answer it overtook is not an expired session.
      const isExpired = readKnownAccount() !== null;
      clearLocalAuth();
      if (isExpired) showToast(sessionExpiredToast());
    };
    return setOnAuthExpired(handler);
  }, [setOnAuthExpired, clearLocalAuth, showToast]);
  const shownUser = session === null ? user : session.user;
  const lastAccountId = useOllamaPrefsStore((s) => s.lastAccountId);
  const accountId = shownUser?.id ?? (isMac() ? (lastAccountId ?? undefined) : undefined);
  React.useEffect(() => {
    if (isMac() && shownUser !== null) useOllamaPrefsStore.getState().setLastAccountId(shownUser.id);
  }, [shownUser]);
  const value = React.useMemo<AuthContextValue>(
    () =>
      session === null
        ? { user, status, accountId, refresh, signOut, eraseOwnSignIn }
        : { ...session, accountId, refresh, signOut: signOutOfOllama, eraseOwnSignIn },
    [session, user, status, accountId, refresh, signOut, eraseOwnSignIn],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

interface SharedAuthProviderProps {
  value: AuthContextValue;
  children: React.ReactNode;
}

// Hands a window the account another window's AuthProvider holds (the Mac's Settings window).
export function SharedAuthProvider({ value, children }: SharedAuthProviderProps): React.ReactElement {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (ctx === undefined) {
    throw new Error("useAuthContext must be used within an <AuthProvider>");
  }
  return ctx;
}
