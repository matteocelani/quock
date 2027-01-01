import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { AttachPanel } from "@/components/chat/AttachSheet";
import { asChatId } from "@/lib/types/ids";
import type { UiAttachment } from "@/modules/chat/types";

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
const mockGetDocument = jest.fn();
jest.mock("expo-document-picker", () => ({ getDocumentAsync: (): unknown => mockGetDocument() }));
const mockRead = jest.fn((_uri: string): Promise<Uint8Array> => Promise.resolve(new Uint8Array(3)));
jest.mock("@/modules/chat/lib/imageUpload", () => ({ readUriAsBytes: (uri: string): Promise<Uint8Array> => mockRead(uri) }));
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
  const onAttach = jest.fn((_file: UiAttachment) => true);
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

it("attaches an image from Files unread, to be prepared like a photo, and a document with its bytes", async () => {
  mockGetDocument.mockResolvedValue({
    canceled: false,
    assets: [
      { name: "IMG_1.HEIC", uri: "file:///a.heic", mimeType: "image/heic", size: 1200 },
      { name: "report.pdf", uri: "file:///b.pdf", mimeType: "application/pdf", size: 3 },
    ],
  });
  const onAttach = jest.fn((_file: UiAttachment) => true);
  render(<AttachPanel isOpen onClose={jest.fn()} onAttach={onAttach} currentCount={0} chatId={asChatId("chat")} />);
  await act(async () => {
    fireEvent.press(screen.UNSAFE_getByProps({ label: "Files" }));
  });
  const [image, document] = onAttach.mock.calls.map(([file]) => file);
  expect(image).toMatchObject({ filename: "IMG_1.HEIC", status: "preparing", sizeBytes: 1200 });
  expect(image?.data).toBeUndefined();
  expect(document).toMatchObject({ filename: "report.pdf", status: "ready", sizeBytes: 3, data: new Uint8Array(3) });
  expect(mockRead.mock.calls).toEqual([["file:///b.pdf"]]);
});
