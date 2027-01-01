import { act, renderHook } from "@testing-library/react-native";
import { attachLimitToast, partialAttachToast } from "@/lib/hooks/toastCatalog";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import { type AttachFiles, type IncomingFile, useAttachFiles } from "@/modules/chat/hooks/useAttachFiles";
import { type AttachmentDraft, useAttachmentDraft } from "@/modules/chat/hooks/useAttachmentDraft";
import { disk } from "@/modules/chat/lib/testFileSystem";

const mockToast = jest.fn();
jest.mock("@/lib/contexts/DbContext", () => ({
  useDb: (): object => ({ attachments: { listFiles: (): Promise<never[]> => Promise.resolve([]) } }),
}));
jest.mock("expo-document-picker", () => ({}));
jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
jest.mock("@/modules/chat/lib/imageUpload", () => ({
  readUriAsBytes: (): Promise<Uint8Array> => Promise.resolve(new Uint8Array([104, 105])),
}));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): jest.Mock => mockToast }));

function useDraftWithFiles(): { draft: AttachmentDraft; files: AttachFiles } {
  const draft = useAttachmentDraft();
  return { draft, files: useAttachFiles({ onAttach: draft.add, currentCount: draft.attachments.length }) };
}

function notes(count: number, prefix: string): IncomingFile[] {
  return Array.from({ length: count }, (_, index) => ({ uri: `file:///${prefix}${index}.txt`, name: `${prefix}${index}.txt`, mimeType: "text/plain" }));
}

beforeEach(() => mockToast.mockClear());

it("keeps the cap over two drops read at the same time, and says what stayed out", async () => {
  const { result } = renderHook(useDraftWithFiles);
  // Both from the same render, as when the second drop lands before the first is read.
  const { attachFiles } = result.current.files;
  await act(async () => {
    await Promise.all([attachFiles(notes(5, "a")), attachFiles(notes(5, "b"))]);
  });
  expect(result.current.draft.attachments).toHaveLength(ATTACHMENT_SELECTION_LIMIT);
  const shortfall = [3, 4].map((attached) => partialAttachToast(attached, 5, true, ATTACHMENT_SELECTION_LIMIT));
  expect(mockToast).toHaveBeenCalled();
  for (const [shown] of mockToast.mock.calls) expect(shortfall).toContainEqual(shown);
});

it("says the message is full when a drop finds no place at all", async () => {
  const { result } = renderHook(useDraftWithFiles);
  const { attachFiles } = result.current.files;
  await act(async () => {
    await attachFiles(notes(ATTACHMENT_SELECTION_LIMIT, "a"));
    await attachFiles(notes(2, "b"));
  });
  expect(result.current.draft.attachments).toHaveLength(ATTACHMENT_SELECTION_LIMIT);
  expect(mockToast.mock.calls).toEqual([[attachLimitToast("files", ATTACHMENT_SELECTION_LIMIT)]]);
});

it("frees the place of a file that was removed", async () => {
  const { result } = renderHook(useDraftWithFiles);
  await act(async () => result.current.files.attachFiles(notes(ATTACHMENT_SELECTION_LIMIT, "a")));
  act(() => result.current.draft.remove(result.current.draft.attachments[0]?.id ?? ""));
  await act(async () => result.current.files.attachFiles(notes(1, "b")));
  expect(result.current.draft.attachments.at(-1)?.filename).toBe("b0.txt");
  expect(mockToast).not.toHaveBeenCalled();
});

it("leaves no copy behind of a file refused or removed", async () => {
  const picked = notes(ATTACHMENT_SELECTION_LIMIT + 2, "a").map(({ name, mimeType }) => ({
    uri: `file:///app/Library/Caches/DocumentPicker/${name}`, name, mimeType,
  }));
  disk.clear();
  picked.forEach(({ uri }) => disk.set(uri, new Uint8Array([104])));
  const { result } = renderHook(useDraftWithFiles);
  await act(async () => result.current.files.attachFiles(picked));
  expect(disk.size).toBe(ATTACHMENT_SELECTION_LIMIT);
  await act(async () => result.current.draft.remove(result.current.draft.attachments[0]?.id ?? ""));
  expect([...disk.keys()]).toEqual(picked.slice(1, ATTACHMENT_SELECTION_LIMIT).map(({ uri }) => uri));
});
