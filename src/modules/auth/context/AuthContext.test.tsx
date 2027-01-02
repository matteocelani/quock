import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import React from "react";
import { User } from "@/gotypes";
import { ApiClient } from "@/lib/api/client";
import { KEYPAIR_SEED_STORE_KEY } from "@/lib/constants/magic-numbers";
import { loadOrCreateKeypair } from "@/lib/crypto/keypair";
import { bytesToBase64 } from "@/lib/encoding/base64";
import { sessionExpiredToast } from "@/lib/hooks/toastCatalog";
import * as preferences from "@/lib/stores/mmkv-storage";
import {
  AuthProvider,
  useAuthContext,
} from "@/modules/auth/context/AuthContext";
import { readKnownAccount, writeKnownAccount } from "@/modules/auth/lib/knownAccount";

let mockClient: ApiClient;
let mockOnAuthExpired: (() => void) | null = null;
const mockApi = {
  get client(): ApiClient {
    return mockClient;
  },
  setOnAuthExpired: (handler: () => void): (() => void) => {
    mockOnAuthExpired = handler;
    return () => undefined;
  },
  resetKeypairCache: (): void => undefined,
};
jest.mock("@/lib/contexts/ApiContext", () => ({
  useApi: (): object => mockApi,
}));
const mockForgetRequests = jest.fn();
jest.mock("@/lib/native/systemCache", () => ({ forgetRequests: (): void => mockForgetRequests() }));
const mockToast = jest.fn();
jest.mock("@/lib/hooks/useToast", () => ({
  useToast: (): jest.Mock => mockToast,
}));

describe("AuthProvider and the cloud client", () => {
  const paths: string[] = [];
  let meStatus = 200;

  beforeEach(() => {
    paths.length = 0;
    meStatus = 200;
    writeKnownAccount(null);
    jest.spyOn(console, "info").mockImplementation(() => undefined);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    globalThis.fetch = jest.fn(async (url: string): Promise<Response> => {
      const path = new URL(url).pathname;
      paths.push(path);
      if (path === "/api/me")
        return new Response(JSON.stringify({ id: "u1", name: "Ada" }), {
          status: meStatus,
        });
      return new Response(
        JSON.stringify({ message: { content: "Hi" }, done: true }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    mockClient = new ApiClient({
      baseUrl: "https://example.com",
      getKeypair: () => null,
      onAuthExpired: () => mockOnAuthExpired?.(),
    });
  });
  afterEach(() => jest.restoreAllMocks());

  function launch(): { current: ReturnType<typeof useAuthContext> } {
    const queryClient = new QueryClient();
    const wrapper = ({
      children,
    }: {
      children: React.ReactNode;
    }): React.ReactElement => (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    );
    return renderHook(() => useAuthContext(), { wrapper }).result;
  }
  async function signedIn(): Promise<{
    current: ReturnType<typeof useAuthContext>;
  }> {
    const result = launch();
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    return result;
  }

  const post = (path: string): Promise<Response> =>
    mockClient.fetch(path, { method: "POST", body: "private" });

  // What a reply that began before the sign-out still tries: another round, a web search, the title.
  async function sendLate(): Promise<void> {
    paths.length = 0;
    await expect(post("/api/chat")).rejects.toThrow("Authentication required");
    await expect(post("/api/web_search")).rejects.toThrow(
      "Authentication required",
    );
    expect(paths).toEqual([]);
  }

  it("sends nothing after a sign-out, and sends again after a sign-in", async () => {
    const auth = await signedIn();
    await act(() => auth.current.signOut());
    await sendLate();
    await act(async () => void (await auth.current.refresh()));
    await post("/api/chat");
    expect(paths).toEqual(["/api/me", "/api/chat"]);
  });

  it("sends nothing after the session expired", async () => {
    await signedIn();
    act(() => mockOnAuthExpired?.());
    await sendLate();
  });

  it("sends nothing when the account check says there is no account", async () => {
    const auth = await signedIn();
    meStatus = 401;
    await act(async () => void (await auth.current.refresh()));
    await sendLate();
  });

  it("keeps a known account when the check cannot answer", async () => {
    const auth = await signedIn();
    meStatus = 500;
    await act(async () => void (await auth.current.refresh()));
    expect(auth.current.status).toBe("authenticated");
    await post("/api/chat");
    expect(paths).toContain("/api/chat");
  });

  it("sends nothing when the check cannot answer and no account is known", async () => {
    meStatus = 500;
    const auth = launch();
    await waitFor(() => expect(auth.current.status).toBe("unauthenticated"));
    await sendLate();
  });

  it("opens straight into the known account, and signs out when the server says no", async () => {
    writeKnownAccount(new User({ id: "u1", name: "Ada" }));
    meStatus = 401;
    const auth = launch();
    expect(auth.current.status).toBe("authenticated");
    expect(auth.current.user?.name).toBe("Ada");
    await waitFor(() => expect(auth.current.status).toBe("unauthenticated"));
    expect(readKnownAccount()).toBeNull();
    await sendLate();
  });

  it("stays signed out when the launch check answers during or after the sign-out", async () => {
    const answer = globalThis.fetch;
    for (const isDuring of [true, false]) {
      writeKnownAccount(new User({ id: "u1", name: "Ada" }));
      const releases: (() => void)[] = [];
      const hold = new Promise<void>((resolve) => releases.push(resolve));
      globalThis.fetch = (async (url: string): Promise<Response> => {
        const response = await answer(url);
        if (new URL(url).pathname === "/api/me") await hold;
        else if (isDuring) await act(async () => releases[0]());
        return response;
      }) as unknown as typeof fetch;
      const auth = launch();
      await act(() => auth.current.signOut());
      await act(async () => releases[0]());
      expect(auth.current.status).toBe("unauthenticated");
      expect(readKnownAccount()).toBeNull();
      await sendLate();
    }
  });

  it("keeps a sign-in whose check overlaps an older refusal", async () => {
    meStatus = 401;
    const auth = launch();
    await waitFor(() => expect(auth.current.status).toBe("unauthenticated"));
    meStatus = 200;
    const answer = globalThis.fetch;
    globalThis.fetch = (async (url: string): Promise<Response> => {
      act(() => mockOnAuthExpired?.());
      return answer(url);
    }) as unknown as typeof fetch;
    await act(async () => void (await auth.current.refresh()));
    expect(auth.current.status).toBe("authenticated");
  });

  it("says a session expired only when an account was signed in", async () => {
    const auth = await signedIn();
    mockToast.mockClear();
    act(() => mockOnAuthExpired?.());
    expect(mockToast.mock.calls).toEqual([[sessionExpiredToast()]]);
    await act(async () => void (await auth.current.refresh()));
    expect(auth.current.status).toBe("authenticated");
    mockToast.mockClear();
    await act(() => auth.current.signOut());
    act(() => mockOnAuthExpired?.());
    expect(mockToast).not.toHaveBeenCalled();
  });

  it("writes only what the app shows of an account", () => {
    writeKnownAccount(new User({ id: "u1", name: "Ada", bio: "private", lastname: "L" }));
    expect(readKnownAccount()).toEqual(new User({ id: "u1", name: "Ada" }));
  });

  describe("with a key on the device", () => {
    const SEED = bytesToBase64(new Uint8Array(32).fill(7));
    const answer = (): Promise<string | null> => SecureStore.getItemAsync(KEYPAIR_SEED_STORE_KEY);

    beforeEach(async () => {
      await SecureStore.setItemAsync(KEYPAIR_SEED_STORE_KEY, SEED);
      mockClient = new ApiClient({ baseUrl: "https://example.com", getKeypair: loadOrCreateKeypair });
    });
    afterEach(() => SecureStore.deleteItemAsync(KEYPAIR_SEED_STORE_KEY));

    it("has nothing left to sign in with while the server is told, and gives it a few seconds at most", async () => {
      const auth = await signedIn();
      const scrub = jest.spyOn(preferences, "scrubRemovedPreferences");
      mockForgetRequests.mockClear();
      const online = globalThis.fetch;
      let authorization: string | null = null;
      // Takes the request and never answers it.
      globalThis.fetch = ((url: string, init: RequestInit): Promise<Response> => {
        if (new URL(url).pathname !== "/api/signout") return online(url, init);
        authorization = new Headers(init.headers).get("Authorization");
        return new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        });
      }) as typeof fetch;
      jest.useFakeTimers();
      try {
        let isOver = false;
        act(() => void auth.current.signOut().then(() => { isOver = true; }));
        await act(() => jest.advanceTimersByTimeAsync(100));
        expect(authorization).not.toBeNull();
        expect(await answer()).toBeNull();
        expect(readKnownAccount()).toBeNull();
        expect(scrub).toHaveBeenCalled();
        expect(mockForgetRequests).toHaveBeenCalled();
        expect(isOver).toBe(false);
        await act(() => jest.advanceTimersByTimeAsync(5000));
        expect(isOver).toBe(true);
      } finally {
        jest.useRealTimers();
      }
      expect(auth.current.status).toBe("unauthenticated");
      expect(await answer()).toBeNull();
    });

    it.each([
      ["throws", (): Promise<void> => Promise.reject(new Error("keychain"))],
      // What iOS does: expo-secure-store drops the keychain's answer.
      ["keeps it and says nothing", (): Promise<void> => Promise.resolve()],
    ])("fails and keeps the account when the keychain %s, so that it can be tried again", async (_name, erase) => {
      const auth = await signedIn();
      paths.length = 0;
      jest.spyOn(SecureStore, "deleteItemAsync").mockImplementationOnce(erase);
      await act(() => expect(auth.current.signOut()).rejects.toThrow("the device key could not be erased"));
      expect(auth.current.status).toBe("authenticated");
      expect(readKnownAccount()?.id).toBe("u1");
      expect(paths).toEqual([]);
      await post("/api/chat");
      await act(() => auth.current.signOut());
      expect(auth.current.status).toBe("unauthenticated");
      expect(await answer()).toBeNull();
    });
  });

  it("signs out also when the system's cache cannot be emptied", async () => {
    const auth = await signedIn();
    mockForgetRequests.mockClear();
    mockForgetRequests.mockImplementationOnce(() => {
      throw new Error("no cache");
    });
    await act(() => auth.current.signOut());
    expect(mockForgetRequests).toHaveBeenCalledTimes(1);
    expect(auth.current.status).toBe("unauthenticated");
  });

  it("remembers the account for the next launch and forgets it at sign-out", async () => {
    const auth = await signedIn();
    expect(readKnownAccount()?.id).toBe("u1");
    await act(() => auth.current.signOut());
    expect(readKnownAccount()).toBeNull();
  });
});
