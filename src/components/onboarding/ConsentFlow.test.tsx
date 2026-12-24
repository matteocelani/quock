import { act, render } from "@testing-library/react-native";
import React from "react";
import { ConsentFlow } from "@/components/onboarding/ConsentFlow";
import type { ConsentScreenProps } from "@/components/onboarding/ConsentScreen";
import type { OnDeviceSupport } from "@/modules/models/hooks/useOnDeviceSupport";

const mockReplace = jest.fn<void, [unknown]>();
let mockSupport: OnDeviceSupport;
let mockInstalled: readonly object[] = [];
let mockScreen: ConsentScreenProps | undefined;

jest.mock("expo-router", () => ({
  useRouter: (): object => ({ replace: mockReplace }),
}));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn() }));
jest.mock("@/components/onboarding/ConsentScreen", () => ({
  ConsentScreen: (props: ConsentScreenProps): null => {
    mockScreen = props;
    return null;
  },
}));
jest.mock("@/lib/hooks/useToast", () => ({
  useToast: (): (() => void) => jest.fn(),
}));
jest.mock("@/modules/auth/context/AuthContext", () => ({
  useAuthContext: (): object => ({ status: "unauthenticated" }),
}));
jest.mock("@/modules/auth/hooks/useConsentSignIn", () => ({
  useConsentSignIn: (): object => ({
    phase: "idle",
    errorMessage: null,
    start: jest.fn(),
  }),
}));
jest.mock("@/modules/models/hooks/useOnDeviceModels", () => ({
  useListInstalledOnDeviceModels: (): object => ({ data: mockInstalled }),
}));
jest.mock("@/modules/models/hooks/useOnDeviceSupport", () => ({
  useOnDeviceSupport: (): OnDeviceSupport => mockSupport,
}));

const PICKER = { pathname: "/c", params: { picker: "local" } };
const APPLE_ONLY = { canDownload: false, hasLocalModels: true } as const;
const ENGINE = {
  canDownload: true,
  hasLocalModels: true,
  canUseLocalModel: true,
} as const;

function chooseOnDeviceOnly(
  support: OnDeviceSupport,
  installed: readonly object[] = [],
): void {
  mockSupport = support;
  mockInstalled = installed;
  render(<ConsentFlow />);
  act(() => mockScreen?.onUseOnDevice());
}

describe("Use On-Device Only", () => {
  beforeEach(() => jest.clearAllMocks());

  it("goes straight to the chat when Apple Intelligence is the one model and it is ready", () => {
    chooseOnDeviceOnly({
      ...APPLE_ONLY,
      appleState: "available",
      canUseLocalModel: true,
    });
    expect(mockScreen?.canUseOnDevice).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith("/c");
  });

  it("opens the picker while Apple Intelligence is still off, where it can be turned on", () => {
    chooseOnDeviceOnly({
      ...APPLE_ONLY,
      appleState: "off",
      canUseLocalModel: false,
    });
    expect(mockScreen?.canUseOnDevice).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith(PICKER);
  });

  it("with the download engine, opens the picker until a model is installed", () => {
    chooseOnDeviceOnly({ ...ENGINE, appleState: "available" });
    expect(mockReplace).toHaveBeenLastCalledWith(PICKER);
    chooseOnDeviceOnly({ ...ENGINE, appleState: "available" }, [{}]);
    expect(mockReplace).toHaveBeenLastCalledWith("/c");
  });
});
