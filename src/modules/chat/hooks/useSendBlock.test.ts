import { renderHook } from "@testing-library/react-native";
import { useCanSearchWeb } from "@/modules/chat/hooks/useSendBlock";

let mockIsMac = true;
let mockHasTools = true;
let mockBlock: string | null = null;
let mockIsOllamaBackend = true;
let mockIsAuthenticated = true;

jest.mock("@/lib/device/idiom", () => ({ isMac: (): boolean => mockIsMac }));
jest.mock("@/lib/ollama/cloudAccess", () => ({ useCloudBlock: (): string | null => mockBlock }));
jest.mock("@/lib/ollama/resolveClient", () => ({ useIsOllamaBackend: (): boolean => mockIsOllamaBackend }));
jest.mock("@/lib/ollama/useOllamaConnection", () => ({ useOllamaConnection: jest.fn() }));
jest.mock("@/modules/auth/hooks/useAuth", () => ({ useAuth: (): object => ({ isAuthenticated: mockIsAuthenticated }) }));
jest.mock("@/modules/auth/hooks/useCloudHold", () => ({ useCloudHold: jest.fn() }));
jest.mock("@/modules/models/hooks/useChatModel", () => ({ useChatModel: jest.fn() }));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({ useHasToolsCapability: (): boolean => mockHasTools }));

const canSearch = async (): Promise<boolean> => (await renderHook(() => useCanSearchWeb("third:1b"))).result.current;

beforeEach(() => {
  mockIsMac = true;
  mockHasTools = true;
  mockBlock = null;
  mockIsOllamaBackend = true;
  mockIsAuthenticated = true;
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
