import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import { ApiClient } from "@/lib/api/client";
import {
  AuthProvider,
  useAuthContext,
} from "@/modules/auth/context/AuthContext";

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

  async function signedIn(): Promise<{
    current: ReturnType<typeof useAuthContext>;
  }> {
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
    const { result } = renderHook(() => useAuthContext(), { wrapper });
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

  it("sends nothing when the account check could not answer", async () => {
    const auth = await signedIn();
    meStatus = 500;
    await act(async () => void (await auth.current.refresh()));
    await sendLate();
  });
});
