// Auth state slice: the device's Ed25519 keypair is the durable identity (kept in SecureStore by `@/lib/crypto/keypair`), so this provider only tracks the resolved `User` and a checking/authenticated/unauthenticated status machine. The connect-URL handshake lives in `useSignIn` to keep this provider passive.

import { useQueryClient } from "@tanstack/react-query";
import React from "react";
import { User } from "@/gotypes";
import { fetchCurrentUser, prepareSignOut } from "@/modules/auth/api/auth";
import { isSameAccount, readKnownAccount, writeKnownAccount } from "@/modules/auth/lib/knownAccount";
import { eraseKeypairSeed } from "@/lib/crypto/keypair";
import { dropChatQueries } from "@/lib/hooks/dropChatQueries";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { forgetRequests } from "@/lib/native/systemCache";
import { useToast } from "@/lib/hooks/useToast";
import { sessionExpiredToast } from "@/lib/hooks/toastCatalog";
import { useApi } from "@/lib/contexts/ApiContext";
import { scrubRemovedPreferences } from "@/lib/stores/mmkv-storage";

export type AuthStatus = "checking" | "authenticated" | "unauthenticated";
export interface ProbeResult {
  isSignedIn: boolean;
  // Set when the probe could not answer at all (offline, a server error); a plain "not signed in" is not a failure.
  failure: Error | null;
}
export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  // Re-runs the `/api/me` probe; useful after the connect-URL browser closes.
  refresh: () => Promise<ProbeResult>;
  signOut: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(
  undefined,
);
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
  // Moves at every sign-out, so a check that was already on its way cannot sign the account back in.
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
  // Bootstrap on mount — the keypair already exists (or will be created on first signed request), and `/api/me` tells us whether the server has bound it to a user yet.
  React.useEffect(() => {
    let isCancelled = false;
    (async () => {
      await probeUser();
      if (isCancelled) {
        // Guard against the cleanup race; we just don't double-update state.
      }
    })();
    return () => {
      isCancelled = true;
    };
  }, [probeUser]);
  // Drop the in-memory keypair cache on sign-out; without it the ApiClient keeps signing with the wiped key and the next sign-in re-auths the same account (only a full restart cleared it).
  const signOut = React.useCallback(async (): Promise<void> => {
    signOutsRef.current += 1;
    client.setSignedOut(true);
    const tellServer = await prepareSignOut(client).catch((err: unknown) => {
      console.warn("AuthContext signOut: the request could not be signed:", err);
      return null;
    });
    try {
      await eraseKeypairSeed();
    } catch (err) {
      // Still signed in, here and at the next launch, so the person has to hear it and can try again.
      client.setSignedOut(userRef.current === null);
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
    queryClient.removeQueries({ queryKey: queryKeys.user() });
  }, [client, queryClient, resetKeypairCache, setUser]);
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
  // Clear the chat caches on every account boundary — sign-out, 401 expiry, OR a switch to a different account.
  // The DB is already user-scoped; this drops React Query's chat entries so the next account never sees the previous one's. Skips the first resolve (nothing to clear yet).
  const prevUserIdRef = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    const currentId = user?.id;
    if (prevUserIdRef.current === currentId) return;
    if (prevUserIdRef.current !== undefined) {
      dropChatQueries(queryClient);
    }
    prevUserIdRef.current = currentId;
  }, [user?.id, queryClient]);
  const value = React.useMemo<AuthContextValue>(
    () => ({ user, status, refresh: probeUser, signOut }),
    [user, status, probeUser, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (ctx === undefined) {
    throw new Error("useAuthContext must be used within an <AuthProvider>");
  }
  return ctx;
}
