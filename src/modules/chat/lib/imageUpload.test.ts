import { ImageManipulator, manipulateAsync } from "expo-image-manipulator";
import { buildAttachment } from "@/modules/chat/lib/attachmentDraft";
import { materializeImageAttachment, resizeOpsFor } from "@/modules/chat/lib/imageUpload";
import { disk } from "@/modules/chat/lib/testFileSystem";
import { IMAGE_MAX_UPLOAD_DIMENSION } from "@/modules/chat/constants";
import type { UiAttachment } from "@/modules/chat/types";

jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg", PNG: "png" },
  manipulateAsync: jest.fn(),
  ImageManipulator: { manipulate: jest.fn() },
}));

const CAP = IMAGE_MAX_UPLOAD_DIMENSION;

describe("resizeOpsFor", () => {
  it("returns no op for an image already within the cap", () => {
    expect(resizeOpsFor(CAP, CAP - 1)).toEqual([]);
  });

  it("constrains the width of a landscape image", () => {
    expect(resizeOpsFor(CAP * 2, CAP)).toEqual([{ resize: { width: CAP } }]);
  });

  it("constrains the height of a portrait image", () => {
    expect(resizeOpsFor(CAP, CAP * 2)).toEqual([{ resize: { height: CAP } }]);
  });

  // A square over the cap has no long edge; pinning width keeps the aspect ratio either way.
  it("constrains the width of an oversized square", () => {
    expect(resizeOpsFor(CAP + 1, CAP + 1)).toEqual([
      { resize: { width: CAP } },
    ]);
  });
});

describe("materializeImageAttachment", () => {
  const PICKED = "file:///cache/DocumentPicker/picked";
  const SAVED = "file:///cache/ImageManipulator/saved";
  const ENCODED = Uint8Array.of(9, 9, 9);
  const ascii = (text: string): number[] => [...text].map((char) => char.charCodeAt(0));
  const FILES = {
    jpeg: [0xff, 0xd8, 0xff, 0xe0],
    png: [0x89, ...ascii("PNG")],
    wholePng: [0x89, ...ascii("PNG\r\n\x1a\n"), 0, 0, 0, 13, ...ascii("IHDR"), 1, 2, 3, 0, 0, 0, 0, ...ascii("IEND"), 4, 5, 6, 7],
    cutPng: [0x89, ...ascii("PNG\r\n\x1a\n"), 0, 0, 0, 13, ...ascii("IHDR"), 1, 2, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    heic: [0, 0, 0, 24, ...ascii("ftypheic")],
    avif: [0, 0, 0, 24, ...ascii("ftypavif")],
    tiff: [...ascii("II*"), 0],
    gif: ascii("GIF89a"),
    lossyWebp: [...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBPVP8 ")],
    clearWebp: [...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBPVP8X")],
  };
  const renderAsync = jest.fn();

  function pick(kind: keyof typeof FILES, mimeType: string, size: { originalWidth?: number; originalHeight?: number } = {}): UiAttachment {
    disk.set(PICKED, Uint8Array.from(FILES[kind]));
    return buildAttachment({ filename: "picked", uri: PICKED, mimeType, ...size }, 1);
  }

  beforeEach(() => {
    disk.clear();
    disk.set(SAVED, ENCODED);
    jest.mocked(manipulateAsync).mockReset().mockResolvedValue({ uri: SAVED, width: 1, height: 1 });
    renderAsync.mockReset().mockResolvedValue({ width: 4032, height: 3024, release: jest.fn() });
    jest.mocked(ImageManipulator.manipulate).mockReset().mockReturnValue({ renderAsync, release: jest.fn() } as never);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ["heic", "image/heic", "jpeg"],
    ["avif", "image/avif", "jpeg"],
    ["tiff", "image/tiff", "jpeg"],
    ["lossyWebp", "image/webp", "jpeg"],
    ["clearWebp", "image/webp", "png"],
    ["gif", "image/gif", "png"],
  ] as const)("re-encodes a small %s, which the gateway may not read", async (kind, mimeType, format) => {
    renderAsync.mockResolvedValue({ width: 800, height: 600, release: jest.fn() });
    const ready = await materializeImageAttachment(pick(kind, mimeType));
    expect(manipulateAsync).toHaveBeenCalledWith(PICKED, [], expect.objectContaining({ format }));
    expect(ready).toMatchObject({ uri: SAVED, data: ENCODED, sizeBytes: 3, mimeType: `image/${format}` });
  });

  it.each([
    ["jpeg", "jpeg"],
    ["png", "jpeg"],
    ["gif", "png"],
  ] as const)("shrinks a large %s of unknown size, a PNG to the much smaller JPEG", async (kind, format) => {
    const ready = await materializeImageAttachment(pick(kind, "image/png"));
    expect(manipulateAsync).toHaveBeenCalledWith(PICKED, [{ resize: { width: CAP } }], expect.objectContaining({ format }));
    expect(ready).toMatchObject({ uri: SAVED, mimeType: `image/${format}` });
  });

  it.each([["jpeg", "image/jpeg"], ["png", "image/png"]] as const)("leaves a small %s of unknown size as it is", async (kind, mimeType) => {
    renderAsync.mockResolvedValue({ width: CAP, height: 10, release: jest.fn() });
    const ready = await materializeImageAttachment(pick(kind, mimeType));
    expect(manipulateAsync).not.toHaveBeenCalled();
    expect(ready).toMatchObject({ uri: PICKED, data: Uint8Array.from(FILES[kind]), mimeType });
  });

  it("does not decode a photo only to measure it when the picker gave its size", async () => {
    await materializeImageAttachment(pick("jpeg", "image/jpeg", { originalWidth: 800, originalHeight: 600 }));
    await materializeImageAttachment(pick("jpeg", "image/jpeg", { originalWidth: 3024, originalHeight: 4032 }));
    expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
    expect(manipulateAsync).toHaveBeenCalledTimes(1);
    expect(manipulateAsync).toHaveBeenCalledWith(PICKED, [{ resize: { height: CAP } }], expect.anything());
  });

  it("sends a JPEG this phone cannot draw as it is, and refuses a HEIC or a damaged PNG", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    renderAsync.mockRejectedValue(new Error("no context"));
    await expect(materializeImageAttachment(pick("jpeg", "image/jpeg"))).resolves.toMatchObject({ uri: PICKED, mimeType: "image/jpeg" });
    await expect(materializeImageAttachment(pick("heic", "image/heic"))).rejects.toThrow("no context");
    await expect(materializeImageAttachment(pick("png", "image/png"))).rejects.toThrow("no context");
    await expect(materializeImageAttachment(pick("cutPng", "image/png"))).rejects.toThrow("no context");
  });

  it("sends a sound PNG it cannot redraw as it is, a gray one of 16 bits or one too large", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    renderAsync.mockRejectedValue(new Error("no context"));
    const whole = { uri: PICKED, mimeType: "image/png", data: Uint8Array.from(FILES.wholePng) };
    await expect(materializeImageAttachment(pick("wholePng", "image/png"))).resolves.toMatchObject(whole);
    jest.mocked(manipulateAsync).mockRejectedValue(new Error("no context"));
    await expect(materializeImageAttachment(pick("wholePng", "image/png", { originalWidth: 30_000, originalHeight: 9 }))).resolves.toMatchObject(whole);
  });
});
