import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import { Alert, type AlertButton } from "react-native";
import { ApiClient } from "@/lib/api/client";
import { pretendMac } from "@/lib/device/testMac";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { AuthProvider, useAuthContext } from "@/modules/auth/context/AuthContext";
import { useCloudHold } from "@/modules/auth/hooks/useCloudHold";
import { turnCloudOn } from "@/modules/auth/lib/cloudSwitch";
import { writeKnownAccount } from "@/modules/auth/lib/knownAccount";
import { useCloudModels } from "@/modules/models/hooks/useCloudModels";

let mockClient: ApiClient;
jest.mock("@/lib/contexts/ApiContext", () => ({
  useApi: (): object => ({ client: mockClient, setOnAuthExpired: () => (): void => undefined, resetKeypairCache: jest.fn() }),
}));
jest.mock("@/lib/device/appFront", () => ({ onAppReturn: () => (): void => undefined }));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): jest.Mock => jest.fn() }));

const CLOUD = "https://ollama.com";

describe("the switch of an Ollama that was removed", () => {
  let restore: () => void;
  let asked: string[];

  beforeEach(() => {
    restore = pretendMac();
    asked = [];
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "info").mockImplementation(() => undefined);
    writeKnownAccount(null);
    useSettingsStore.getState().acceptAiConsent();
    useOllamaStore.getState().reset();
    useOllamaStore.setState({ phase: "stopped", isAppInstalled: false });
    useOllamaPrefsStore.setState({ cloudBackend: "direct", isCloudOff: true });
    mockClient = new ApiClient({ baseUrl: CLOUD, getKeypair: () => null });
    globalThis.fetch = jest.fn(async (url: string): Promise<Response> => {
      if (!url.startsWith(CLOUD)) throw new TypeError("refused");
      asked.push(new URL(url).pathname);
      if (url.endsWith("/api/me")) return Response.json({ id: "u1", name: "Ada", email: "" });
      return Response.json({ models: [], recommendations: [] });
    }) as unknown as typeof fetch;
  });
  afterEach(() => {
    useOllamaPrefsStore.setState({ cloudBackend: null, isCloudOff: false });
    restore();
    jest.restoreAllMocks();
  });

  it("lets nothing but the account check reach ollama.com before the yes", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const { result } = renderHook(
      () => {
        useCloudModels();
        return { hold: useCloudHold(), status: useAuthContext().status };
      },
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <QueryClientProvider client={queryClient}>
            <AuthProvider>{children}</AuthProvider>
          </QueryClientProvider>
        ),
      },
    );
    const answer = async (text: string): Promise<void> => {
      await act(async () => {
        const done = turnCloudOn();
        (alert.mock.calls.at(-1)?.[2] as AlertButton[]).find((button) => button.text === text)?.onPress?.();
        await done;
      });
    };
    await waitFor(() => expect(result.current).toEqual({ hold: "switchUnanswered", status: "authenticated" }));
    await answer("Cancel");
    expect(result.current.hold).toBe("switchUnanswered");
    expect(new Set(asked)).toEqual(new Set(["/api/me"]));
    await answer("Turn On Cloud");
    await waitFor(() => expect(asked).toContain("/api/tags"));
    expect(result.current.hold).toBeNull();
  });
});
