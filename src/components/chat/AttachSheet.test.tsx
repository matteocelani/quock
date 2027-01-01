import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import React from "react";
import { ScrollView } from "react-native";
import { AttachPanel } from "@/components/chat/AttachSheet";
import { AttachPanelRoomProvider } from "@/components/chat/attachPanelRoom";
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
jest.mock("@/components/ui/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/ui/Text", () => ({ Text: "Text" }));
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

  it.each([
    ["Photos", "Couldn't open your photos.", (): jest.SpyInstance => jest.spyOn(ImagePicker, "launchImageLibraryAsync")],
    ["Files", "Couldn't open your files.", (): jest.SpyInstance => jest.spyOn(DocumentPicker, "getDocumentAsync")],
  ])("%s that will not open says so, and Try Again opens it once more", async (label, title, spyOn) => {
    const picker = spyOn();
    picker.mockRejectedValueOnce(new Error("no picker")).mockResolvedValue({ canceled: true, assets: null });
    open();
    await act(async () => {
      fireEvent.press(screen.UNSAFE_getByProps({ label }));
    });
    expect(mockToast).toHaveBeenCalledTimes(1);
    const shown = mockToast.mock.calls[0]?.[0];
    expect(shown).toMatchObject({ title, tone: "error", action: { label: "Try Again" } });
    await act(async () => shown?.action?.onPress());
    expect(picker).toHaveBeenCalledTimes(2);
    expect(mockToast).toHaveBeenCalledTimes(1);
  });

  it("keeps within the room a tall composer leaves it, and scrolls there", () => {
    render(
      <AttachPanelRoomProvider value={120}>
        <AttachPanel isOpen onClose={jest.fn()} onAttach={jest.fn()} currentCount={8} chatId={asChatId("chat")} />
      </AttachPanelRoomProvider>,
    );
    const list = screen.UNSAFE_getByType(ScrollView);
    expect(list.props.style).toEqual({ maxHeight: 120 });
    expect(list.props.scrollEnabled).not.toBe(false);
  });

  it("names Apple Intelligence as people know it beside Thinking", () => {
    mockModel = { name: "apple-intelligence", isOnDevice: true };
    open();
    expect(screen.UNSAFE_getByProps({ subtitle: "Not available with Apple Intelligence" })).toBeTruthy();
  });
});
