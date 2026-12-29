import { render, screen } from "@testing-library/react-native";
import React from "react";
import { AttachPanel } from "@/components/chat/AttachSheet";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { asChatId } from "@/lib/types/ids";
import type { CloudModel } from "@/modules/models/api/models";

const mockToast = jest.fn<void, [ToastOptions]>();
let mockModel: CloudModel | null = null;

jest.mock("lucide-react-native/icons/brain", () => "Brain");
jest.mock("lucide-react-native/icons/camera", () => "Camera");
jest.mock("lucide-react-native/icons/folder", () => "Folder");
jest.mock("lucide-react-native/icons/image", () => "Image");
jest.mock("lucide-react-native/icons/info", () => "Info");
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("@/components/ui/GlassOrb", () => ({ GlassOrb: "GlassOrb" }));
jest.mock("@/components/chat/AttachSheetRows", () => ({ AttachTile: "AttachTile", ThinkingRow: "ThinkingRow" }));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): object => ({ regions: { sheet: { height: 800 } } }),
}));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): ((options: ToastOptions) => void) => mockToast }));
jest.mock("@/modules/models/hooks/useChatModel", () => ({ useChatModel: (): object => ({ model: mockModel }) }));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({ useHasThinkingCapability: (): boolean => false }));
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => ({
  useChatComposerModes: (): object => ({ thinkEnabled: false, setThinkEnabled: jest.fn() }),
}));

function open(): void {
  render(<AttachPanel isOpen onClose={jest.fn()} onAttach={jest.fn()} currentCount={0} chatId={asChatId("chat")} />);
}

describe("AttachPanel", () => {
  beforeEach(() => {
    mockToast.mockClear();
    mockModel = null;
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("names Apple Intelligence as people know it beside Thinking", () => {
    mockModel = { name: "apple-intelligence", isOnDevice: true };
    open();
    expect(screen.UNSAFE_getByProps({ subtitle: "Not available with Apple Intelligence" })).toBeTruthy();
  });
});
