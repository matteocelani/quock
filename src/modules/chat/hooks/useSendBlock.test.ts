import { renderHook } from "@testing-library/react-native";
import { asChatId } from "@/lib/types/ids";
import { useCanSearchWeb, useSendBlock } from "@/modules/chat/hooks/useSendBlock";

let mockIsMac = true;
let mockHasTools = true;
let mockBlock: string | null = null;
let mockIsOllamaBackend = true;
let mockIsAuthenticated = true;
let mockIsListingAny = false;
let mockIsListingInstalled = false;
let mockModelName: string | null = null;

jest.mock("@/lib/device/idiom", () => ({ isMac: (): boolean => mockIsMac }));
jest.mock("@/lib/ollama/cloudAccess", () => ({ useCloudBlock: (): string | null => mockBlock }));
jest.mock("@/lib/ollama/resolveClient", () => ({ useIsOllamaBackend: (): boolean => mockIsOllamaBackend }));
jest.mock("@/lib/ollama/useOllamaConnection", () => ({ useOllamaConnection: (): object => ({ status: "running" }) }));
jest.mock("@/modules/auth/hooks/useAuth", () => ({ useAuth: (): object => ({ isAuthenticated: mockIsAuthenticated }) }));
jest.mock("@/modules/auth/hooks/useCloudHold", () => ({ useCloudHold: (): null => null }));
jest.mock("@/modules/models/hooks/useAvailableModels", () => ({ useAvailableModels: (): object => ({ isLoading: mockIsListingAny }) }));
jest.mock("@/modules/models/hooks/useOnDeviceModels", () => ({
  useListInstalledOnDeviceModels: (): object => ({ isLoading: mockIsListingInstalled }),
}));
jest.mock("@/modules/models/hooks/useChatModel", () => ({
  useChatModel: (): object => ({ model: null, pinnedName: mockModelName, removedName: null }),
}));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({ useHasToolsCapability: (): boolean => mockHasTools }));

const canSearch = async (): Promise<boolean> => (await renderHook(() => useCanSearchWeb("third:1b"))).result.current;

beforeEach(() => {
  mockIsMac = true;
  mockHasTools = true;
  mockBlock = null;
  mockIsOllamaBackend = true;
  mockIsAuthenticated = true;
  mockIsListingAny = false;
  mockIsListingInstalled = false;
  mockModelName = null;
});

describe("useSendBlock", () => {
  const reason = async (): Promise<string | undefined> =>
    (await renderHook(() => useSendBlock(asChatId("c1")))).result.current?.reason;

  it("says nothing of a missing model while a list that may name one is on its way", async () => {
    mockIsListingAny = true;
    expect(await reason()).toBe("checking");
    mockIsListingAny = false;
    mockIsListingInstalled = true;
    expect(await reason()).toBe("checking");
    mockIsListingInstalled = false;
    expect(await reason()).toBe("noModel");
  });

  it("lets a chat with a model send", async () => {
    mockModelName = "glm-5.3";
    expect(await reason()).toBeUndefined();
  });
});

describe("useCanSearchWeb", () => {
  it("offers the web to a model with tools and an account to search with", async () => {
    expect(await canSearch()).toBe(true);
    mockHasTools = false;
    expect(await canSearch()).toBe(false);
  });

  it("offers nothing while Search is closed on the Mac", async () => {
    mockBlock = "noConsent";
    expect(await canSearch()).toBe(false);
    mockBlock = null;
    mockIsOllamaBackend = false;
    mockIsAuthenticated = false;
    expect(await canSearch()).toBe(false);
  });

  it("is the model's own answer off the Mac", async () => {
    mockIsMac = false;
    mockBlock = "noConsent";
    expect(await canSearch()).toBe(true);
  });
});
