import "react-native-gesture-handler/jestSetup";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import { Alert, View } from "react-native";
import mockSafeArea from "react-native-safe-area-context/jest/mock";
import type { ApiClient } from "@/lib/api/client";
import { pretendMac } from "@/lib/device/testMac";
import type { DbMemoryFact } from "@/lib/db/types";

const mockShell = {
  setSettingsPanes: jest.fn(),
  setSettingsHeight: jest.fn(),
  openSettings: jest.fn(),
  closeSettings: jest.fn(),
  openMain: jest.fn(),
  alert: (): null => null,
  accentColors: (): Promise<null> => Promise.resolve(null),
};
let mockPickPane: (body: { id: string }) => void = () => undefined;
jest.mock("@/lib/mac/macShell", () => ({
  macShell: mockShell,
  onMacShell: (event: string, listener: (body: { id: string }) => void): (() => void) => {
    if (event === "onPane") mockPickPane = listener;
    return () => undefined;
  },
}));
jest.mock("lucide-react-native/icons/arrow-up-right", () => (): null => null);
jest.mock("lucide-react-native/icons/chevrons-up-down", () => (): null => null);
jest.mock("lucide-react-native/icons/circle-alert", () => (): null => null);
jest.mock("lucide-react-native/icons/circle-check", () => (): null => null);
jest.mock("lucide-react-native/icons/circle-x", () => (): null => null);
jest.mock("lucide-react-native/icons/info", () => (): null => null);
jest.mock("lucide-react-native/icons/minus", () => (): null => null);
jest.mock("lucide-react-native/icons/plus", () => (): null => null);
jest.mock("lucide-react-native/icons/triangle-alert", () => (): null => null);
jest.mock("@/components/system/StorageErrorScreen", () => ({ StorageErrorScreen: (): null => null }));
jest.mock("react-native-safe-area-context", () => mockSafeArea);
jest.mock("expo-image", () => ({ Image: Object.assign((): null => null, { clearDiskCache: async (): Promise<boolean> => true }) }));
// Jest loads no Tailwind config, without which NativeWind refuses to change the colour scheme.
jest.mock("nativewind", () => ({
  ...jest.requireActual<typeof import("nativewind")>("nativewind"),
  useColorScheme: (): object => ({ setColorScheme: (): void => undefined }),
}));
// The providers run what a launch runs on the database (interrupted replies, unfinished branches) once per opening.
let mockOpenings = 0;
jest.mock("@/lib/db/client", () => ({
  openDb: (): Promise<unknown> => {
    mockOpenings += 1;
    return jest.requireActual<typeof import("@/lib/db/testSqlite")>("@/lib/db/testSqlite").openTestDb();
  },
}));

const LOCAL = "http://127.0.0.1:11434";

// The idiom is read once at load, so everything that reads it is loaded as the Mac app would.
const restore = pretendMac();
/* eslint-disable @typescript-eslint/no-require-imports */
const { MacSettingsWindow } =
  require("@/components/mac/settings/MacSettingsWindow") as typeof import("@/components/mac/settings/MacSettingsWindow");
const { AppProviders } =
  require("@/modules/auth/context/AppProviders") as typeof import("@/modules/auth/context/AppProviders");
const { useAuthContext } =
  require("@/modules/auth/context/AuthContext") as typeof import("@/modules/auth/context/AuthContext");
const { useApi } = require("@/lib/contexts/ApiContext") as typeof import("@/lib/contexts/ApiContext");
const { useListMemoryFacts } =
  require("@/modules/settings/hooks/useListMemoryFacts") as typeof import("@/modules/settings/hooks/useListMemoryFacts");
const { useMacPrefsStore } = require("@/lib/stores/macPrefs.store") as typeof import("@/lib/stores/macPrefs.store");
const { useSettingsStore } = require("@/lib/stores/settings.store") as typeof import("@/lib/stores/settings.store");
/* eslint-enable @typescript-eslint/no-require-imports */

interface Seen {
  client: ApiClient;
  accountId: string | undefined;
  facts: DbMemoryFact[] | undefined;
}

let main: Seen;

function MainWindow(): React.ReactElement {
  main = {
    client: useApi().client,
    accountId: useAuthContext().accountId,
    facts: useListMemoryFacts().data,
  };
  return <View testID="main" />;
}

function App({ hasSettings }: { hasSettings: boolean }): React.ReactElement {
  return (
    <>
      <AppProviders fallback={null} errorFallback={(): null => null}>
        <MainWindow />
      </AppProviders>
      {hasSettings ? <MacSettingsWindow /> : null}
    </>
  );
}

describe("the Settings window beside the main one", () => {
  let accountReads: number;
  let isSignedIn: boolean;

  beforeEach(() => {
    accountReads = 0;
    isSignedIn = true;
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    globalThis.fetch = jest.fn(async (url: string): Promise<Response> => {
      if (!url.startsWith(LOCAL)) return Response.json({}, { status: 404 });
      if (url.endsWith("/api/version")) return Response.json({ version: "0.40.25" });
      if (url.endsWith("/api/status")) return Response.json({ cloud: { disabled: false } });
      if (url.endsWith("/api/signout")) {
        isSignedIn = false;
        return Response.json({});
      }
      if (url.endsWith("/api/me")) {
        accountReads += 1;
        if (!isSignedIn) return Response.json({ error: "unauthorized" }, { status: 401 });
        return Response.json({ id: "u1", name: "Ada", email: "ada@example.com", plan: "free" });
      }
      return Response.json({ models: [] });
    }) as unknown as typeof fetch;
    act(() => useMacPrefsStore.getState().setSettingsPane("ollama"));
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => restore());

  it("shares one client, one database and one account with it", async () => {
    render(<App hasSettings={false} />);
    await screen.findByTestId("main");
    await waitFor(() => expect(main.accountId).toBe("u1"));
    const before = { client: main.client, accountReads };
    screen.rerender(<App hasSettings />);
    expect(await screen.findByText("ada@example.com")).toBeTruthy();
    expect(screen.getByText("Running")).toBeTruthy();
    expect(screen.getByText("0.40.25")).toBeTruthy();
    expect(main.client).toBe(before.client);
    expect(accountReads).toBe(before.accountReads);
    expect(mockOpenings).toBe(1);
  });

  it("draws every pane outside the router, under the toolbar's own pick", async () => {
    render(<App hasSettings />);
    await screen.findByTestId("settings-ollama-pane");
    for (const id of ["general", "memory", "textActions", "privacy"]) {
      act(() => mockPickPane({ id }));
      expect(await screen.findByTestId(`settings-${id}-pane`)).toBeTruthy();
      expect(mockShell.setSettingsPanes).toHaveBeenLastCalledWith(expect.any(Array), id);
    }
    act(() => mockPickPane({ id: "nonsense" }));
    expect(screen.getByTestId("settings-privacy-pane")).toBeTruthy();
  });

  it("adds a fact the other window sees at once", async () => {
    act(() => useMacPrefsStore.getState().setSettingsPane("memory"));
    render(<App hasSettings />);
    expect(await screen.findByText("Nothing remembered yet")).toBeTruthy();
    fireEvent.press(screen.getByTestId("settings-fact-add"));
    fireEvent.changeText(screen.getByTestId("settings-fact-field"), "Likes tea");
    fireEvent(screen.getByTestId("settings-fact-field"), "submitEditing", { nativeEvent: { text: "Likes tea" } });
    // Return takes the focus away too, and the fact must not be saved twice.
    fireEvent(screen.getByTestId("settings-fact-field"), "blur");
    await waitFor(() => expect(main.facts?.map((fact) => fact.content)).toEqual(["Likes tea"]));
    await waitFor(() => expect(screen.queryByTestId("settings-fact-field")).toBeNull());
    expect(screen.getByText("1 of 50")).toBeTruthy();
  });

  it("keeps an instruction still being typed when the pane goes away", async () => {
    act(() => useMacPrefsStore.getState().setSettingsPane("textActions"));
    render(<App hasSettings />);
    fireEvent.changeText(await screen.findByTestId("settings-deepDive"), "Explain it to me:");
    act(() => mockPickPane({ id: "general" }));
    expect(useSettingsStore.getState().deepDiveInstruction).toBe("Explain it to me:");
  });

  it("keeps the account when the main window closes", async () => {
    const app = (hasMain: boolean): React.ReactElement => (
      <>
        {hasMain ? (
          <AppProviders fallback={null} errorFallback={(): null => null}>
            <MainWindow />
          </AppProviders>
        ) : null}
        <MacSettingsWindow />
      </>
    );
    render(app(true));
    expect(await screen.findByText("ada@example.com")).toBeTruthy();
    screen.rerender(app(false));
    await act(async () => undefined);
    expect(screen.getByText("ada@example.com")).toBeTruthy();
  });

  it("erases what Quock keeps and leaves Ollama signed in", async () => {
    act(() => useMacPrefsStore.getState().setSettingsPane("privacy"));
    act(() => useSettingsStore.getState().acceptAiConsent());
    const ask = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    render(<App hasSettings />);
    expect(await screen.findByText(/^On since /)).toBeTruthy();
    fireEvent.press(screen.getByTestId("settings-delete-all"));
    const confirm = ask.mock.calls[0]?.[2]?.find((button) => button.text === "Delete All Data");
    act(() => confirm?.onPress?.());
    expect(await screen.findByText("Off")).toBeTruthy();
    expect(isSignedIn).toBe(true);
  });

  it("stops sharing at once, under a label that promises no question", async () => {
    act(() => useMacPrefsStore.getState().setSettingsPane("privacy"));
    act(() => useSettingsStore.getState().acceptAiConsent());
    const ask = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    render(<App hasSettings />);
    fireEvent.press(await screen.findByText("Stop Sharing"));
    expect(await screen.findByText("Off")).toBeTruthy();
    expect(ask).not.toHaveBeenCalled();
    expect(isSignedIn).toBe(true);
  });

  it("signs out in both windows, and keeps whose chats are on screen", async () => {
    const ask = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    render(<App hasSettings />);
    fireEvent.press(await screen.findByTestId("settings-sign-out"));
    const confirm = ask.mock.calls[0]?.[2]?.find((button) => button.text === "Sign Out");
    await act(async () => confirm?.onPress?.());
    expect(await screen.findByText("Sign In…")).toBeTruthy();
    expect(main.accountId).toBe("u1");
  });
});
