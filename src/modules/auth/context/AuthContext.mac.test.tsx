import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import { Linking } from "react-native";
import * as SecureStore from "expo-secure-store";
import { User } from "@/gotypes";
import { ApiClient } from "@/lib/api/client";
import { KEYPAIR_SEED_STORE_KEY } from "@/lib/constants/magic-numbers";
import { pretendMac } from "@/lib/device/testMac";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { AuthProvider, useAuthContext } from "@/modules/auth/context/AuthContext";
import { readKnownAccount, writeKnownAccount } from "@/modules/auth/lib/knownAccount";
import {
  acceptOllamaAccount,
  cancelOllamaSignIn,
  chooseOllama,
  refreshOllamaAccount,
  signInToOllama,
  chooseDirectCloud,
  signInToCloud,
  signOutOfOllama,
} from "@/modules/auth/lib/ollamaAccount";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

let mockClient: ApiClient;
jest.mock("@/lib/contexts/ApiContext", () => ({
  useApi: (): object => ({ client: mockClient, setOnAuthExpired, resetKeypairCache: jest.fn() }),
}));
const setOnAuthExpired = (): (() => void) => () => undefined;
const mockReturns = new Set<() => void>();
jest.mock("@/lib/device/appFront", () => ({
  onAppReturn: (listener: () => void): (() => void) => {
    mockReturns.add(listener);
    return () => mockReturns.delete(listener);
  },
}));
const mockForgetRequests = jest.fn();
jest.mock("@/lib/native/systemCache", () => ({ forgetRequests: (): void => mockForgetRequests() }));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): jest.Mock => jest.fn() }));

const LOCAL = "http://127.0.0.1:11434";
const SIGN_IN = "https://ollama.com/connect?name=mac&key=k";

describe("the account on the Mac", () => {
  let restore: () => void;
  let account: string | null | "broken";
  let isRunning: boolean;
  let asked: string[];

  beforeEach(() => {
    restore = pretendMac();
    account = "u1";
    isRunning = true;
    asked = [];
    writeKnownAccount(null);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "info").mockImplementation(() => undefined);
    jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    useOllamaStore.getState().reset();
    useOllamaPrefsStore.setState({ cloudBackend: null, lastAccountId: null, hasSeenOllama: false, hasOfferedOllama: false });
    mockClient = new ApiClient({ baseUrl: "https://ollama.com", getKeypair: () => null });
    globalThis.fetch = jest.fn(async (url: string): Promise<Response> => {
      asked.push(url);
      if (url.startsWith(LOCAL) && !isRunning) throw new TypeError("refused");
      if (url.endsWith("/api/version")) return Response.json({ version: "0.40.25" });
      if (url.endsWith("/api/status")) return Response.json({ cloud: { disabled: false } });
      if (!url.endsWith("/api/me")) return Response.json({});
      if (account === "broken") return Response.json({ error: "account unavailable" }, { status: 503 });
      if (account === null) return Response.json({ error: "unauthorized", signin_url: SIGN_IN }, { status: 401 });
      return Response.json({ id: account, name: "Ada", email: "" });
    }) as unknown as typeof fetch;
  });
  afterEach(() => {
    cancelOllamaSignIn();
    restore();
    jest.restoreAllMocks();
  });

  function launch(): { current: ReturnType<typeof useAuthContext> } {
    const queryClient = new QueryClient();
    return renderHook(() => useAuthContext(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          <AuthProvider>{children}</AuthProvider>
        </QueryClientProvider>
      ),
    }).result;
  }

  async function ask(): Promise<void> {
    await act(async () => useOllamaStore.getState().requestAccountCheck());
  }

  it("is Ollama's, and nothing goes out through Quock's own sign-in", async () => {
    const auth = launch();
    await waitFor(() => expect(auth.current).toMatchObject({ status: "authenticated", accountId: "u1" }));
    expect(asked.every((url) => url.startsWith(LOCAL))).toBe(true);
    await expect(mockClient.fetch("/api/chat", { method: "POST" })).rejects.toThrow("Authentication required");
  });

  it("is Quock's own where Ollama is absent, and stays so when Ollama appears", async () => {
    isRunning = false;
    const auth = launch();
    await waitFor(() => expect(auth.current.status).toBe("authenticated"));
    expect(useOllamaPrefsStore.getState().cloudBackend).toBe("direct");
    expect(asked).toContain("https://ollama.com/api/me");
  });

  it("is Ollama's again once Quock's own sign-in ends beside an Ollama that answers", async () => {
    isRunning = false;
    const auth = launch();
    await waitFor(() => expect(auth.current.status).toBe("authenticated"));
    await act(async () => auth.current.signOut());
    expect(useOllamaPrefsStore.getState().cloudBackend).toBeNull();
    useOllamaPrefsStore.getState().setCloudBackend("direct");
    act(() => useOllamaStore.getState().applyProbe({ phase: "running", version: "0.40.25" }));
    await act(async () => auth.current.signOut());
    expect(useOllamaPrefsStore.getState().cloudBackend).toBe("ollama");
  });

  it("erases the sign-in Quock kept from before Ollama was chosen, and leaves Ollama's own", async () => {
    useOllamaPrefsStore.setState({ cloudBackend: "ollama" });
    writeKnownAccount(new User({ id: "own", name: "Ada" }));
    await SecureStore.setItemAsync(KEYPAIR_SEED_STORE_KEY, "seed");
    const auth = launch();
    await waitFor(() => expect(auth.current.status).toBe("authenticated"));
    await act(async () => auth.current.eraseOwnSignIn());
    expect(asked.filter((url) => url.endsWith("/api/signout"))).toEqual(["https://ollama.com/api/signout"]);
    expect(await SecureStore.getItemAsync(KEYPAIR_SEED_STORE_KEY)).toBeNull();
    expect(readKnownAccount()).toBeNull();
    expect(auth.current).toMatchObject({ status: "authenticated", accountId: "u1" });
    expect(useOllamaPrefsStore.getState().cloudBackend).toBe("ollama");
    // With nothing of its own left, Quock has nothing to ask of ollama.com.
    asked = [];
    await act(async () => auth.current.eraseOwnSignIn());
    expect(asked).toEqual([]);
  });

  it("erases Quock's own sign-in without a word to ollama.com while cloud is off in Ollama", async () => {
    for (const cloudBackend of ["ollama", "direct"] as const) {
      useOllamaPrefsStore.setState({ cloudBackend });
      writeKnownAccount(new User({ id: "own", name: "Ada" }));
      await SecureStore.setItemAsync(KEYPAIR_SEED_STORE_KEY, "seed");
      const auth = launch();
      await waitFor(() => expect(auth.current.status).toBe("authenticated"));
      useOllamaPrefsStore.setState({ isCloudOff: true });
      asked = [];
      await act(async () => (cloudBackend === "ollama" ? auth.current.eraseOwnSignIn() : auth.current.signOut()));
      expect(asked.filter((url) => url.startsWith("https://ollama.com"))).toEqual([]);
      expect(await SecureStore.getItemAsync(KEYPAIR_SEED_STORE_KEY)).toBeNull();
      expect(readKnownAccount()).toBeNull();
    }
  });

  it("keeps the chats on screen when Ollama is signed out, stopped or cannot say", async () => {
    const auth = launch();
    await waitFor(() => expect(auth.current.status).toBe("authenticated"));
    account = "broken";
    await ask();
    await waitFor(() => expect(useOllamaStore.getState().accountStatus).toBe("unavailable"));
    expect(auth.current).toMatchObject({ status: "authenticated", accountId: "u1" });
    account = null;
    await ask();
    await waitFor(() => expect(auth.current.status).toBe("unauthenticated"));
    expect(auth.current.accountId).toBe("u1");
  });

  it("never waits for an Ollama that is not running", async () => {
    useOllamaPrefsStore.setState({ cloudBackend: "ollama", lastAccountId: "u1" });
    isRunning = false;
    const auth = launch();
    await waitFor(() => expect(auth.current.status).toBe("unauthenticated"));
    expect(auth.current.accountId).toBe("u1");
    expect(asked.some((url) => url.startsWith("https://ollama.com"))).toBe(false);
  });

  it("asks before another account's chats take the place of these", async () => {
    const auth = launch();
    await waitFor(() => expect(auth.current.accountId).toBe("u1"));
    account = "u2";
    await ask();
    await waitFor(() => expect(useOllamaStore.getState().accountStatus).toBe("differs"));
    expect(auth.current).toMatchObject({ user: null, accountId: "u1" });
    await act(async () => acceptOllamaAccount());
    expect(auth.current).toMatchObject({ status: "authenticated", accountId: "u2" });
  });

  it("sees an account changed in another app when the person comes back", async () => {
    const auth = launch();
    await waitFor(() => expect(auth.current.accountId).toBe("u1"));
    account = "u2";
    await act(async () => mockReturns.forEach((comeBack) => comeBack()));
    await waitFor(() => expect(useOllamaStore.getState().accountStatus).toBe("differs"));
    // Offline says nothing about who is signed in, so the question stays open and the cloud closed.
    account = "broken";
    await ask();
    await waitFor(() => expect(useOllamaStore.getState().needsAccountCheck).toBe(false));
    expect(useOllamaStore.getState()).toMatchObject({ accountStatus: "differs", otherUser: { id: "u2" } });
  });

  it("empties the system's request cache at Ollama's sign-out, and signs out also when it cannot", async () => {
    const auth = launch();
    await waitFor(() => expect(auth.current.status).toBe("authenticated"));
    mockForgetRequests.mockClear();
    mockForgetRequests.mockImplementationOnce(() => {
      throw new Error("no cache");
    });
    await act(async () => signOutOfOllama());
    expect(mockForgetRequests).toHaveBeenCalledTimes(1);
    expect(auth.current.status).toBe("unauthenticated");
  });

  it("is not signed back in by an answer the sign-out overtook", async () => {
    const auth = launch();
    await waitFor(() => expect(auth.current.status).toBe("authenticated"));
    const answer = globalThis.fetch;
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    globalThis.fetch = (async (url: string): Promise<Response> => {
      if (url.endsWith("/api/me")) await gate;
      return answer(url);
    }) as typeof fetch;
    await ask();
    await act(async () => signOutOfOllama());
    await act(async () => release());
    expect(auth.current.status).toBe("unauthenticated");
  });

  it("keeps the choice of Ollama over a check of Quock's own account still on its way", async () => {
    useOllamaPrefsStore.setState({ cloudBackend: "direct" });
    const answer = globalThis.fetch;
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let isOnItsWay = false;
    globalThis.fetch = (async (url: string): Promise<Response> => {
      if (url.startsWith("https://ollama.com")) {
        isOnItsWay = true;
        await gate;
      }
      return answer(url);
    }) as typeof fetch;
    const auth = launch();
    await waitFor(() => expect(isOnItsWay).toBe(true));
    await act(async () => chooseOllama());
    await waitFor(() => expect(auth.current.status).toBe("authenticated"));
    await act(async () => release());
    expect(useOllamaPrefsStore.getState().cloudBackend).toBe("ollama");
  });

  it("waits for the browser, and takes the account the person signed in with", async () => {
    jest.useFakeTimers();
    useOllamaPrefsStore.setState({ cloudBackend: "ollama", lastAccountId: "u1" });
    account = null;
    const done = signInToOllama();
    await jest.advanceTimersByTimeAsync(0);
    expect(Linking.openURL).toHaveBeenCalledWith(SIGN_IN);
    expect(useOllamaSignInStore.getState()).toMatchObject({ phase: "waiting", signinUrl: SIGN_IN });
    account = "u2";
    await jest.advanceTimersByTimeAsync(2000);
    await expect(done).resolves.toBe(true);
    expect(useOllamaStore.getState()).toMatchObject({ accountStatus: "signedIn", user: { id: "u2" } });
    jest.useRealTimers();
  });

  it("asks before it takes another account Ollama already held, and opens no page", async () => {
    useOllamaPrefsStore.setState({ cloudBackend: "ollama", lastAccountId: "u1" });
    account = "u2";
    (Linking.openURL as jest.Mock).mockClear();
    const { accountQuestions } = useOllamaSignInStore.getState();
    await expect(signInToOllama()).resolves.toBe(false);
    expect(useOllamaStore.getState()).toMatchObject({ accountStatus: "differs", user: null, otherUser: { id: "u2" } });
    expect(useOllamaPrefsStore.getState().lastAccountId).toBe("u1");
    expect(useOllamaSignInStore.getState().accountQuestions).toBe(accountQuestions + 1);
    expect(Linking.openURL).not.toHaveBeenCalled();
    // Not even a later look may take it.
    await refreshOllamaAccount();
    expect(useOllamaStore.getState().accountStatus).toBe("differs");
  });

  it("waits the same way for Quock's own sign-in to the cloud", async () => {
    jest.useFakeTimers();
    let isBound = false;
    const done = signInToCloud(SIGN_IN, async () => isBound);
    await jest.advanceTimersByTimeAsync(2000);
    expect(useOllamaSignInStore.getState()).toMatchObject({ phase: "waiting", signinUrl: SIGN_IN });
    isBound = true;
    await jest.advanceTimersByTimeAsync(2000);
    await expect(done).resolves.toBe(true);
    isBound = false;
    const given = signInToCloud(SIGN_IN, async () => isBound);
    await jest.advanceTimersByTimeAsync(0);
    cancelOllamaSignIn();
    isBound = true;
    await jest.advanceTimersByTimeAsync(2000);
    await expect(given).resolves.toBe(false);
    jest.useRealTimers();
  });

  it("is over at a cancel, whatever answer is still on its way", async () => {
    jest.useFakeTimers();
    const done = signInToCloud(SIGN_IN, () => new Promise<boolean>(() => undefined));
    await jest.advanceTimersByTimeAsync(2000);
    cancelOllamaSignIn();
    await expect(done).resolves.toBe(false);
    jest.useRealTimers();
  });

  it("gives up when cancelled, and opens no link to another site", async () => {
    jest.useFakeTimers();
    account = null;
    const done = signInToOllama();
    await jest.advanceTimersByTimeAsync(0);
    cancelOllamaSignIn();
    await jest.advanceTimersByTimeAsync(2000);
    await expect(done).resolves.toBe(false);
    jest.useRealTimers();
    (globalThis.fetch as jest.Mock).mockResolvedValue(
      Response.json({ error: "unauthorized", signin_url: "https://ollama.com.evil.com/connect" }, { status: 401 }),
    );
    (Linking.openURL as jest.Mock).mockClear();
    await expect(signInToOllama()).rejects.toMatchObject({ reason: "accountUnavailable" });
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(useOllamaSignInStore.getState().phase).toBe("failed");
  });

  it("lets go of the switch of an Ollama that is gone only when the person said so", () => {
    const isOff = (): boolean => useOllamaPrefsStore.getState().isCloudOff;
    useOllamaPrefsStore.setState({ cloudBackend: null, isCloudOff: true });
    useOllamaStore.setState({ phase: "stopped", isAppInstalled: false });
    chooseDirectCloud();
    expect(useOllamaPrefsStore.getState()).toMatchObject({ cloudBackend: "direct", isCloudOff: true });
    useOllamaSignInStore.setState({ isTurningCloudOn: true });
    // One that came back while the browser was open answers for itself, and so does an app that can be opened.
    useOllamaStore.setState({ phase: "running" });
    chooseDirectCloud();
    expect(isOff()).toBe(true);
    useOllamaStore.setState({ phase: "stopped", isAppInstalled: true });
    chooseDirectCloud();
    expect(isOff()).toBe(true);
    useOllamaStore.setState({ isAppInstalled: false });
    chooseDirectCloud();
    expect(isOff()).toBe(false);
    useOllamaSignInStore.setState({ isTurningCloudOn: false });
  });
});
