import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import React from "react";
import { ScrollView } from "react-native";
import { AttachPanel } from "@/components/chat/AttachSheet";
import { attachLimitToast } from "@/lib/hooks/toastCatalog";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { asChatId } from "@/lib/types/ids";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import { disk } from "@/modules/chat/lib/testFileSystem";
import type { CloudModel } from "@/modules/models/api/models";

const mockToast = jest.fn<void, [ToastOptions]>();
let mockModel: CloudModel | null = null;

jest.mock("lucide-react-native/icons/brain", () => "Brain");
jest.mock("lucide-react-native/icons/camera", () => "Camera");
jest.mock("lucide-react-native/icons/folder", () => "Folder");
jest.mock("lucide-react-native/icons/image", () => "Image");
jest.mock("lucide-react-native/icons/info", () => "Info");
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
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

  it.each([
    ["Camera", "launchCameraAsync", 1, [false], 0],
    ["Photos", "launchImageLibraryAsync", 3, [true, false, false], 1],
  ] as const)("%s says so when the message has no place for a picture, and keeps no copy of it", async (label, picker, count, answers, kept) => {
    jest.spyOn(ImagePicker, "requestCameraPermissionsAsync").mockResolvedValue({ granted: true } as never);
    const uris = Array.from({ length: count }, (_, n) => `file:///APP/Library/Caches/ImagePicker/${n}.jpg`);
    uris.forEach((uri) => disk.set(uri, new Uint8Array([1])));
    jest.spyOn(ImagePicker, picker).mockResolvedValue({ canceled: false, assets: uris.map((uri) => ({ uri, width: 1, height: 1 })) } as never);
    const onAttach = jest.fn();
    answers.forEach((answer) => onAttach.mockReturnValueOnce(answer));
    render(<AttachPanel isOpen onClose={jest.fn()} onAttach={onAttach} currentCount={0} chatId={asChatId("chat")} />);
    await act(async () => {
      fireEvent.press(screen.UNSAFE_getByProps({ label }));
    });
    expect(mockToast.mock.calls).toEqual([[attachLimitToast("images", ATTACHMENT_SELECTION_LIMIT)]]);
    expect([...disk.keys()]).toEqual(uris.slice(0, kept));
  });

  it("keeps within the room a tall composer leaves it, and scrolls there", () => {
    render(
      <AttachPanel isOpen onClose={jest.fn()} onAttach={jest.fn()} currentCount={8} chatId={asChatId("chat")} room={120} />,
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
