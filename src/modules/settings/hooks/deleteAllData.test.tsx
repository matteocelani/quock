import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import { AttachmentRepository } from "@/lib/db/attachmentRepository";
import { ChatRepository } from "@/lib/db/chatRepository";
import { MemoryRepository } from "@/lib/db/memoryRepository";
import { openTestDb } from "@/lib/db/testSqlite";
import * as preferences from "@/lib/stores/mmkv-storage";
import { useSettingsStore } from "@/lib/stores/settings.store";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { disk, phone } from "@/modules/chat/lib/testFileSystem";
import { useRevokeAiConsent } from "@/modules/settings/hooks/useRevokeAiConsent";

const mockNative = { forgetRequests: jest.fn(), forgetAnswers: jest.fn((): Promise<void> => Promise.resolve()) };
// Called through, because the modules are read before the line above runs.
function mockBridge(): object {
  return { forgetRequests: (): void => mockNative.forgetRequests(), forgetAnswers: (): Promise<void> => mockNative.forgetAnswers() };
}
jest.mock("expo", () => ({ requireOptionalNativeModule: (): object => mockBridge() }));
const mockClearPictures = jest.fn(() => Promise.resolve(true));
jest.mock("expo-image", () => ({ Image: { clearDiskCache: (): Promise<boolean> => mockClearPictures() } }));
jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
const mockToast = jest.fn<void, [ToastOptions]>();
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): typeof mockToast => mockToast }));
const mockSignOut = jest.fn(() => Promise.resolve());
jest.mock("@/modules/auth/hooks/useAuth", () => ({ useSignOut: (): object => ({ signOut: mockSignOut }) }));
jest.mock("@/modules/auth/context/AuthContext", () => ({ useAuthContext: (): object => ({}) }));
let mockDb: { chats: ChatRepository; memory: MemoryRepository; attachments: AttachmentRepository };
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));

const DRAFT = "file:///APP/Library/Caches/ImagePicker/draft.jpg";

function Wrapper({ children }: React.PropsWithChildren): React.ReactElement {
  const [client] = React.useState(() => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("Delete All Data", () => {
  // What the preferences held when their file was last scrubbed after the sign-out.
  let kept = "";

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    kept = "";
    mockSignOut.mockImplementation(async () => {
      kept = "";
    });
    jest.spyOn(preferences, "scrubRemovedPreferences").mockImplementation(() => {
      kept = String(preferences.mmkvStorage.getItem("quock.settings"));
    });
    const db = await openTestDb();
    mockDb = { chats: new ChatRepository(db, () => ""), memory: new MemoryRepository(db, () => ""), attachments: new AttachmentRepository(db) };
    await mockDb.chats.create("Three days in Kyoto");
    phone.container = "file:///APP";
    disk.clear();
    disk.set(DRAFT, new Uint8Array(1));
    useSettingsStore.getState().acceptAiConsent();
    useSettingsStore.getState().setDeepDiveInstruction("Talk like a pirate");
  });
  afterEach(() => jest.restoreAllMocks());

  async function deleteAll(): Promise<void> {
    const { result } = renderHook(() => useRevokeAiConsent(), { wrapper: Wrapper });
    act(() => result.current.confirmRevoke());
    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledTimes(1);
      expect(kept).toContain("deepDiveInstruction");
    });
    expect(kept).not.toContain("pirate");
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  }

  it("takes the chats, every file, the system's copies and the written instructions, then the consent", async () => {
    await deleteAll();
    expect(await mockDb.chats.list()).toEqual([]);
    expect(disk.size).toBe(0);
    expect(mockNative.forgetRequests).toHaveBeenCalled();
    expect(mockNative.forgetAnswers).toHaveBeenCalled();
    expect(mockClearPictures).toHaveBeenCalled();
    expect(useSettingsStore.getState()).toMatchObject({ deepDiveInstruction: null, aiConsentAcceptedAt: null });
    expect(mockToast).not.toHaveBeenCalled();
  });

  it("leaves only the account to go while the sign-out waits for the network", async () => {
    let answer = (): void => undefined;
    mockSignOut.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
    const { result } = renderHook(() => useRevokeAiConsent(), { wrapper: Wrapper });
    act(() => result.current.confirmRevoke());
    await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
    expect(await mockDb.chats.list()).toEqual([]);
    expect(disk.size).toBe(0);
    expect(mockClearPictures).toHaveBeenCalled();
    expect(kept).toContain("deepDiveInstruction");
    expect(kept).not.toContain("pirate");
    await act(async () => answer());
    await waitFor(() => expect(useSettingsStore.getState().aiConsentAcceptedAt).toBeNull());
  });

  async function deleteAllWithFailure(): Promise<void> {
    const { result } = renderHook(() => useRevokeAiConsent(), { wrapper: Wrapper });
    act(() => result.current.confirmRevoke());
    await waitFor(() => expect(mockToast).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast.mock.calls[0]?.[0]).toMatchObject({ title: "Couldn't delete all data.", description: "Some of it may still be on this iPhone.", action: { label: "Try Again" } });
    expect(useSettingsStore.getState().aiConsentAcceptedAt).not.toBeNull();
  }

  it.each([
    ["the chats", (): unknown => jest.spyOn(mockDb.chats, "clearAllDevice").mockRejectedValue(new Error("disk full"))],
    ["the system's cache", (): unknown => mockNative.forgetRequests.mockImplementationOnce(() => { throw new Error("no cache"); })],
    ["the pictures", (): unknown => mockClearPictures.mockResolvedValueOnce(false)],
  ])("goes on when %s cannot be deleted, then stops before the sign-out and says that not all is gone", async (_name, fail) => {
    fail();
    await deleteAllWithFailure();
    expect(disk.size).toBe(0);
    expect(mockNative.forgetAnswers).toHaveBeenCalled();
    expect(useSettingsStore.getState().deepDiveInstruction).toBeNull();
    expect(kept).not.toContain("pirate");
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("finishes at the second try, and only then signs out", async () => {
    mockClearPictures.mockResolvedValueOnce(false);
    await deleteAllWithFailure();
    await act(async () => mockToast.mock.calls[0]?.[0].action?.onPress());
    await waitFor(() => expect(useSettingsStore.getState().aiConsentAcceptedAt).toBeNull());
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledTimes(1);
  });

  it("keeps the consent when the sign-out fails", async () => {
    mockSignOut.mockRejectedValueOnce(new Error("keychain"));
    await deleteAllWithFailure();
  });

  it("takes what a reply still running saved meanwhile", async () => {
    mockSignOut.mockImplementation(async () => void (await mockDb.memory.add("Lives in Turin", 50)));
    const { result } = renderHook(() => useRevokeAiConsent(), { wrapper: Wrapper });
    act(() => result.current.confirmRevoke());
    await waitFor(() => expect(useSettingsStore.getState().aiConsentAcceptedAt).toBeNull());
    expect(await mockDb.memory.list()).toEqual([]);
    expect(mockClearPictures).toHaveBeenCalledTimes(2);
  });
});
