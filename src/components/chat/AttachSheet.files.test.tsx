import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { AttachPanel } from "@/components/chat/AttachSheet";
import { asChatId } from "@/lib/types/ids";

const mockKeep = jest.fn<void, [Promise<unknown>]>();
jest.mock("@/modules/chat/lib/attachmentFiles", () => ({
  keepFilesWhile: (work: Promise<unknown>): Promise<unknown> => {
    mockKeep(work);
    return work;
  },
}));
let mockPicked = (): void => undefined;
jest.mock("expo-image-picker", () => ({
  UIImagePickerPreferredAssetRepresentationMode: {},
  launchImageLibraryAsync: (): Promise<object> =>
    new Promise((resolve) => {
      mockPicked = (): void => resolve({ canceled: false, assets: [{ uri: "file:///a.jpg", width: 1, height: 1 }] });
    }),
}));
jest.mock("expo-document-picker", () => ({}));
jest.mock("@/modules/chat/lib/imageUpload", () => ({}));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): (() => void) => jest.fn() }));
jest.mock("@/lib/device/DeviceProvider", () => ({ useDevice: (): object => ({ regions: { sheet: { height: 600 } } }) }));
jest.mock("@/lib/device/textScale", () => ({ useTextScale: (): object => ({ isLarge: false }) }));
jest.mock("@/modules/models/hooks/useChatModel", () => ({ useChatModel: (): object => ({ model: null }) }));
jest.mock("@/modules/models/hooks/useModelCapabilities", () => ({ useHasThinkingCapability: (): boolean => false }));
jest.mock("@/modules/chat/hooks/useChatComposerModes", () => ({ useChatComposerModes: (): object => ({}) }));
// Stand-ins: these import icons as ES modules, which Jest does not transform, or read the window.
jest.mock("lucide-react-native/icons/brain", () => "Brain");
jest.mock("lucide-react-native/icons/camera", () => "Camera");
jest.mock("lucide-react-native/icons/folder", () => "Folder");
jest.mock("lucide-react-native/icons/image", () => "Image");
jest.mock("lucide-react-native/icons/info", () => "Info");
jest.mock("@/components/ui/GlassOrb", () => ({ GlassOrb: "GlassOrb" }));
jest.mock("@/components/ui/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/ui/Text", () => ({ Text: "Text" }));
jest.mock("@/components/chat/AttachSheetRows", () => ({ AttachTile: "AttachTile", ThinkingRow: "ThinkingRow" }));

it("holds every file against a sweep until the picked photo is in the composer", async () => {
  const onAttach = jest.fn();
  render(<AttachPanel isOpen onClose={jest.fn()} onAttach={onAttach} currentCount={0} chatId={asChatId("chat")} isDisabled={false} />);
  const tile = screen.UNSAFE_getAllByType("AttachTile" as never).find((node) => /photo/i.test(String(node.props.label)));
  if (tile === undefined) throw new Error("no Photos tile");
  fireEvent.press(tile);
  const work = mockKeep.mock.calls[0]?.[0];
  let isOver = false;
  void work?.then(() => {
    isOver = true;
  });
  await act(async () => undefined);
  expect(isOver).toBe(false);
  await act(async () => mockPicked());
  expect(isOver).toBe(true);
  expect(onAttach).toHaveBeenCalledTimes(1);
});
